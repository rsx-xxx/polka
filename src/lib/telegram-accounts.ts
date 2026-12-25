import { eq, or } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { db } from "@/db";
import {
  comments,
  events,
  friendships,
  gameLikes,
  games,
  invites,
  passkeys,
  players,
  plays,
  telegramContacts,
  users,
  type User,
} from "@/db/schema";

/**
 * Web login used to store the OpenID `sub` claim as the Telegram ID. It is an opaque number of
 * about 19 digits, while real Telegram user IDs have at most 16.
 */
const isOidcSubject = (telegramId: string | null) => /^\d{17,}$/.test(telegramId ?? "");

export function findByTelegramId(telegramId: string): User | undefined {
  return db.select().from(users).where(eq(users.telegramId, telegramId)).get();
}

/** An account Telegram sign-in created that nobody has used or can sign in to another way. */
function isUnusedTelegramAccount(user: User): boolean {
  if (user.passwordHash || user.isAdmin || user.googleId || user.bggUsername) return false;
  const owned: Array<[SQLiteTable, SQLiteColumn]> = [
    [passkeys, passkeys.userId],
    [games, games.ownerId],
    [plays, plays.ownerId],
    [players, players.ownerId],
    [events, events.ownerId],
    [comments, comments.authorId],
    [gameLikes, gameLikes.userId],
    [invites, invites.createdById],
    [telegramContacts, telegramContacts.ownerId],
  ];
  if (owned.some(([table, column]) => db.select().from(table).where(eq(column, user.id)).get())) {
    return false;
  }
  return !db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterId, user.id), eq(friendships.addresseeId, user.id)))
    .get();
}

/**
 * Links a verified Telegram ID to an account, removing the unused duplicate that may hold it.
 * Returns false when the ID belongs to another account that is in use.
 */
export function claimTelegramId(userId: number, telegramId: string): boolean {
  return db.transaction((tx) => {
    const holder = findByTelegramId(telegramId);
    if (holder && holder.id !== userId) {
      if (!isUnusedTelegramAccount(holder)) return false;
      tx.delete(users).where(eq(users.id, holder.id)).run();
    }
    tx.update(users).set({ telegramId }).where(eq(users.id, userId)).run();
    return true;
  });
}

/** Account for a verified web login, moving it from the old `sub` value to the real Telegram ID. */
export function resolveOidcUser(claims: { id: string; sub: string }): User | undefined {
  const legacy = claims.sub === claims.id ? undefined : findByTelegramId(claims.sub);
  if (!legacy) return findByTelegramId(claims.id);
  claimTelegramId(legacy.id, claims.id);
  return db.select().from(users).where(eq(users.id, legacy.id)).get();
}

/**
 * True when this username belongs to an account still holding an OpenID `sub`. The Mini App cannot
 * prove it is the same person, so they must sign in on the web once instead of getting a second shelf.
 */
export function needsWebRelink(username: string): boolean {
  const user = db.select().from(users).where(eq(users.username, username)).get();
  return Boolean(user && isOidcSubject(user.telegramId));
}

export const RELINK_ERROR = {
  error:
    "Your shelf needs one Telegram sign-in on the Polka website before it can open here.",
  code: "relink_required",
};
