import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { POST } from "@/app/api/telegram/webhook/route";
import { createSqliteDb } from "@/db";
import { eventRsvps, events, friendships, users } from "@/db/schema";
import {
  candidateSeat,
  getTables,
  listCandidates,
  namedSeat,
  replaceRoster,
  saveTelegramContact,
  seatPlayers,
  unseatPlayer,
} from "@/lib/night-players";

describe("game night players", () => {
  const calls: Array<{ method: string; body: Record<string, unknown> }> = [];
  let host: number, stranger: number;

  const night = () => globalThis.__polkaDb!.select().from(events).get()!;
  const names = () => getTables([night().id]).get(night().id)!.rsvps.map((r) => r.guestName);
  const send = (from: number, message: object) =>
    POST(
      new Request("http://localhost/api/telegram/webhook", {
        method: "POST",
        body: JSON.stringify({
          message: { message_id: 5, chat: { id: from, type: "private" }, from: { id: from }, ...message },
        }),
      })
    );

  beforeEach(() => {
    calls.length = 0;
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
      calls.push({ method: String(url).split("/").pop()!, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 9 } }));
    });
    const db = (globalThis.__polkaDb = createSqliteDb(":memory:"));
    const add = (username: string, telegramId: string) =>
      db.insert(users).values({ username, displayName: username, telegramId }).returning().get().id;
    host = add("ann", "1");
    stranger = add("eve", "2");
    db.insert(events)
      .values({ ownerId: host, slug: "friday", title: "Friday", scheduledAt: new Date("2027-01-01T18:00:00Z"), targetPlayers: 2 })
      .run();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    globalThis.__polkaDb = undefined;
  });

  it("seats each person once and grows the table", () => {
    expect(seatPlayers(night(), [namedSeat("Bob"), namedSeat("bob "), namedSeat("Kim"), namedSeat("Lee")])).toEqual([
      "Bob",
      "Kim",
      "Lee",
    ]);
    expect(seatPlayers(night(), [namedSeat("BOB")])).toEqual([]);
    expect(night().targetPlayers).toBe(3);
    const bob = globalThis.__polkaDb!.select().from(eventRsvps).where(eq(eventRsvps.guestName, "Bob")).get()!;
    expect(unseatPlayer(night(), bob.id)).toBe(true);
    expect(names()).toEqual(["Kim", "Lee"]);
    expect(night().invitedPlayers).toEqual(["Kim", "Lee"]);
  });

  it("keeps contacts private to the host who shared them", () => {
    saveTelegramContact(host, { telegramId: "77", name: "Zoe", username: null });
    const [zoe] = listCandidates(host);
    expect(zoe.name).toBe("Zoe");
    expect(listCandidates(stranger)).toEqual([]);
    expect(candidateSeat(stranger, zoe.key)).toBeNull();
    expect(candidateSeat(host, `user:${stranger}`)).toBeNull();
    expect(candidateSeat(host, zoe.key)?.name).toBe("Zoe");
  });

  it("offers friends", () => {
    globalThis.__polkaDb!.insert(friendships)
      .values({ requesterId: stranger, addresseeId: host, status: "accepted" })
      .run();
    expect(listCandidates(host).map((c) => c.name)).toEqual(["@eve"]);
  });

  it("keeps people added from contacts when the host edits the names", () => {
    seatPlayers(night(), [{ name: "Zoe", token: "tg-user-77" }, namedSeat("Bob")]);
    replaceRoster(night().id, ["Zoe", "Bob"], ["Zoe", "Kim"]);
    expect(names()).toEqual(["Zoe", "Kim"]);
  });

  it("opens the contact picker for the host only and seats the chosen people", async () => {
    await send(2, { text: "/start seat-friday" });
    expect(JSON.stringify(calls)).not.toContain("request_users");
    await send(1, { text: "/start seat-friday" });
    expect(JSON.stringify(calls)).toContain("request_users");

    const shared = { request_id: night().id, users: [{ user_id: 77, first_name: "Zoe" }, { user_id: 2, username: "eve" }] };
    await send(2, { users_shared: shared });
    expect(names()).toEqual([]);
    await send(1, { users_shared: shared });
    expect(names()).toEqual(["Zoe", "@eve"]);
    await send(1, { users_shared: shared });
    expect(names()).toEqual(["Zoe", "@eve"]);
    expect(JSON.stringify(getTables([night().id]).get(night().id))).not.toContain("77");
  });
});
