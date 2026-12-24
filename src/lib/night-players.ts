import crypto from "node:crypto";
import { and, asc, eq, inArray, like, or } from "drizzle-orm";
import { db } from "@/db";
import { eventRsvps, events, eventVotes, telegramContacts, users, type GameNightEvent } from "@/db/schema";
import { getFriendIds } from "@/lib/friends";
import { getTelegramBotUsername } from "@/lib/telegram";

export const MAX_SEATS = 16;
const SEAT_PREFIX = "seat-";

interface Seat {
  name: string;
  /** Identifies the person, so the same one never sits at the table twice */
  token: string;
}

const lower = (s: string) => s.trim().toLowerCase();

export function userSeat(user: { id: number; username: string }): Seat {
  return { name: `@${user.username}`, token: `user-${user.id}` };
}

export function telegramSeat(tg: { telegramId: string; username?: string | null; name: string }): Seat {
  const linked = db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(eq(users.telegramId, tg.telegramId))
    .get();
  if (linked) return userSeat(linked);
  return { name: tg.username ? `@${tg.username}` : tg.name, token: `tg-user-${tg.telegramId}` };
}

export function namedSeat(name: string): Seat {
  return { name: name.trim(), token: `host-player-${crypto.randomBytes(4).toString("hex")}` };
}

/** Adds people to the table and returns the names that were actually added. */
export function seatPlayers(event: GameNightEvent, seats: Seat[]): string[] {
  return db.transaction((tx) => {
    const rows = tx.select().from(eventRsvps).where(eq(eventRsvps.eventId, event.id)).all();
    const names = new Set(rows.map((r) => lower(r.guestName)));
    const tokens = new Set(rows.map((r) => r.guestToken));
    const added: string[] = [];
    for (const seat of seats) {
      if (names.size >= MAX_SEATS) break;
      if (!seat.name || names.has(lower(seat.name)) || tokens.has(seat.token)) continue;
      names.add(lower(seat.name));
      tokens.add(seat.token);
      tx.insert(eventRsvps)
        .values({ eventId: event.id, guestName: seat.name, guestToken: seat.token, status: "going" })
        .run();
      added.push(seat.name);
    }
    if (added.length > 0) {
      const invited = new Map([...event.invitedPlayers, ...added].map((p) => [lower(p), p]));
      tx.update(events)
        .set({
          invitedPlayers: Array.from(invited.values()),
          targetPlayers: Math.max(event.targetPlayers, names.size),
        })
        .where(eq(events.id, event.id))
        .run();
    }
    return added;
  });
}

export function unseatPlayer(event: GameNightEvent, rsvpId: number): boolean {
  const row = db
    .select()
    .from(eventRsvps)
    .where(and(eq(eventRsvps.id, rsvpId), eq(eventRsvps.eventId, event.id)))
    .get();
  if (!row) return false;
  db.delete(eventRsvps).where(eq(eventRsvps.id, row.id)).run();
  db.update(events)
    .set({ invitedPlayers: event.invitedPlayers.filter((p) => lower(p) !== lower(row.guestName)) })
    .where(eq(events.id, event.id))
    .run();
  return true;
}

/** Rewrites the table after the host edited the plain list of names. */
export function replaceRoster(eventId: number, previous: string[], next: string[]): void {
  const kept = new Set(next.map(lower));
  const removed = new Set(previous.map(lower).filter((p) => !kept.has(p)));
  const taken = new Set<string>();
  for (const row of db.select().from(eventRsvps).where(eq(eventRsvps.eventId, eventId)).all()) {
    if (row.guestToken.startsWith("host-player-") || removed.has(lower(row.guestName))) {
      db.delete(eventRsvps).where(eq(eventRsvps.id, row.id)).run();
    } else {
      taken.add(lower(row.guestName));
    }
  }
  for (const name of next) {
    if (taken.has(lower(name))) continue;
    const seat = namedSeat(name);
    db.insert(eventRsvps)
      .values({ eventId, guestName: seat.name, guestToken: seat.token, status: "going" })
      .run();
  }
}

/** People the host seated by hand; a Telegram poll answer must not drop or duplicate them. */
export function handSeatedNames(eventId: number): Set<string> {
  return new Set(
    db
      .select({ name: eventRsvps.guestName })
      .from(eventRsvps)
      .where(
        and(
          eq(eventRsvps.eventId, eventId),
          or(
            like(eventRsvps.guestToken, "host-player-%"),
            like(eventRsvps.guestToken, "tg-user-%"),
            like(eventRsvps.guestToken, "user-%")
          )
        )
      )
      .all()
      .map((r) => lower(r.name))
  );
}

/** Public view of who sits at the table; guest tokens and Telegram ids never leave the server. */
export function getTables(eventIds: number[]) {
  const tables = new Map(
    eventIds.map((id) => [
      id,
      {
        rsvps: [] as Array<{ id: number; guestName: string; status: string }>,
        votes: [] as Array<{ gameId: number; guestName: string }>,
      },
    ])
  );
  if (eventIds.length === 0) return tables;
  for (const r of db.select().from(eventRsvps).where(inArray(eventRsvps.eventId, eventIds)).orderBy(asc(eventRsvps.id)).all()) {
    tables.get(r.eventId)?.rsvps.push({ id: r.id, guestName: r.guestName, status: r.status });
  }
  for (const v of db.select().from(eventVotes).where(inArray(eventVotes.eventId, eventIds)).all()) {
    tables.get(v.eventId)?.votes.push({ gameId: v.gameId, guestName: v.guestName });
  }
  return tables;
}

export interface NightCandidate {
  key: string;
  name: string;
  detail: string | null;
}

/** Friends and saved Telegram contacts of the host. Only ever returned to the host. */
export function listCandidates(ownerId: number): NightCandidate[] {
  const friendIds = Array.from(getFriendIds(ownerId));
  const friends = friendIds.length
    ? db.select().from(users).where(inArray(users.id, friendIds)).orderBy(asc(users.username)).all()
    : [];
  const known = new Set(friends.map((f) => f.telegramId).filter(Boolean));
  const contacts = db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.ownerId, ownerId))
    .orderBy(asc(telegramContacts.name))
    .all();
  return [
    ...friends.map((f) => ({
      key: `user:${f.id}`,
      name: `@${f.username}`,
      detail: f.displayName !== f.username ? f.displayName : null,
    })),
    ...contacts
      .filter((c) => !known.has(c.telegramId))
      .map((c) => ({
        key: `contact:${c.id}`,
        name: telegramSeat(c).name,
        detail: c.username ? c.name : null,
      })),
  ];
}

/** Resolves a candidate key, accepting only the host's own friends and contacts. */
export function candidateSeat(ownerId: number, key: string): Seat | null {
  const [kind, rawId] = key.split(":");
  const id = Number(rawId);
  if (!Number.isInteger(id)) return null;
  if (kind === "user") {
    if (id !== ownerId && !getFriendIds(ownerId).has(id)) return null;
    const user = db.select().from(users).where(eq(users.id, id)).get();
    return user ? userSeat(user) : null;
  }
  if (kind === "contact") {
    const contact = db
      .select()
      .from(telegramContacts)
      .where(and(eq(telegramContacts.id, id), eq(telegramContacts.ownerId, ownerId)))
      .get();
    return contact ? telegramSeat(contact) : null;
  }
  return null;
}

export function saveTelegramContact(
  ownerId: number,
  contact: { telegramId: string; name: string; username: string | null }
): void {
  db.insert(telegramContacts)
    .values({ ownerId, ...contact })
    .onConflictDoUpdate({
      target: [telegramContacts.ownerId, telegramContacts.telegramId],
      set: { name: contact.name, username: contact.username },
    })
    .run();
}

/** Opens the bot, which shows Telegram's own contact picker for this game night. */
export function telegramPickerUrl(slug: string): string | null {
  const bot = getTelegramBotUsername();
  const param = `${SEAT_PREFIX}${slug}`;
  return bot && /^[A-Za-z0-9_-]{1,64}$/.test(param) ? `https://t.me/${bot}?start=${param}` : null;
}

export function slugFromStartParam(param: string | undefined): string | null {
  return param?.startsWith(SEAT_PREFIX) ? param.slice(SEAT_PREFIX.length) : null;
}
