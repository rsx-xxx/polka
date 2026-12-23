import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { eq, gt, and, lt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, authChallenges, type User, type GameNightEvent } from "@/db/schema";

export const SESSION_COOKIE = "polka_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_RENEW_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;

export type PublicUser = Pick<
  User,
  | "id"
  | "username"
  | "displayName"
  | "bioEn"
  | "bioRu"
  | "avatarColor"
  | "avatarUrl"
  | "bggUsername"
  | "notifyTelegramComments"
  | "hideOtherComments"
  | "isPublic"
  | "isAdmin"
> & {
  telegramLinked: boolean;
};

export type PublicEvent = Omit<
  GameNightEvent,
  | "telegramAnswers"
  | "telegramPollId"
  | "telegramChatId"
  | "telegramThreadId"
  | "telegramMessageId"
  | "telegramCardOnPoll"
  | "telegramAdminDmMessageId"
  | "telegramAdminPicks"
  | "telegramGamePollId"
  | "telegramGamePollGameIds"
  | "googleEventId"
> & {
  hasTelegramPoll: boolean;
};

export function toPublicEvent(ev: GameNightEvent): PublicEvent {
  const normalizedGameIds =
    Array.isArray(ev.gameIds) && ev.gameIds.length > 0
      ? ev.gameIds
      : ev.gameId
        ? [ev.gameId]
        : [];
  return {
    id: ev.id,
    ownerId: ev.ownerId,
    gameId: ev.gameId,
    gameIds: normalizedGameIds,
    slug: ev.slug,
    title: ev.title,
    scheduledAt: ev.scheduledAt,
    endsAt: ev.endsAt,
    location: ev.location,
    targetPlayers: ev.targetPlayers,
    invitedPlayers: ev.invitedPlayers,
    maxDurationMin: ev.maxDurationMin,
    notes: ev.notes,
    status: ev.status,
    telegramPollUrl: ev.telegramPollUrl,
    telegramPollOptions: ev.telegramPollOptions,
    createdAt: ev.createdAt,
    hasTelegramPoll: Boolean(ev.telegramPollId),
  };
}

export function toPublicUser(u: User): PublicUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    bioEn: u.bioEn,
    bioRu: u.bioRu,
    avatarColor: u.avatarColor,
    avatarUrl: u.avatarUrl,
    bggUsername: u.bggUsername ?? null,
    notifyTelegramComments: Boolean(u.notifyTelegramComments),
    hideOtherComments: Boolean(u.hideOtherComments),
    isPublic: Boolean(u.isPublic),
    telegramLinked: Boolean(u.telegramId),
    isAdmin: u.isAdmin,
  };
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createSession(userId: number): { token: string; expiresAt: Date } {
  const token = crypto.randomBytes(32).toString("base64url");
  const sessionId = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  db.insert(sessions)
    .values({
      id: sessionId,
      userId,
      expiresAt,
    })
    .run();

  return { token, expiresAt };
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date,
  options?: { crossSite?: boolean }
) {
  const jar = await cookies();
  const hdrs = await headers();
  const proto = hdrs.get("x-forwarded-proto") || "http";
  const isSecure = process.env.NODE_ENV === "production" && proto === "https";

  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: options?.crossSite && isSecure ? "none" : "lax",
    secure: isSecure,
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw) {
    const id = hashSessionToken(raw);
    db.delete(sessions).where(eq(sessions.id, id)).run();
  }
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw) return null;

  const sessionId = hashSessionToken(raw);
  const now = new Date();

  const row = db
    .select({
      session: sessions,
      user: users,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, now)))
    .get();

  if (!row) return null;

  if (row.session.expiresAt.getTime() - now.getTime() < SESSION_RENEW_THRESHOLD_MS) {
    const renewed = new Date(now.getTime() + SESSION_TTL_MS);
    db.update(sessions)
      .set({ expiresAt: renewed })
      .where(eq(sessions.id, sessionId))
      .run();
  }

  return toPublicUser(row.user);
}

const ANDROID_APK_SHA256_HEX =
  "07:31:47:DC:38:63:BC:82:15:C6:1C:52:5E:7B:89:B7:AC:4B:E7:5F:CA:F4:1B:58:AE:09:EA:82:4E:B6:A6:7B";
const ANDROID_APK_KEY_HASH_ORIGIN = `android:apk-key-hash:${Buffer.from(
  ANDROID_APK_SHA256_HEX.replace(/:/g, ""),
  "hex"
).toString("base64url")}`;

export async function getRelyingParty() {
  const hdrs = await headers();
  const rawHost =
    hdrs.get("x-forwarded-host") || hdrs.get("host") || "localhost:3000";
  const hostNoPort = rawHost.split(",")[0].trim().split(":")[0];
  const proto =
    hdrs.get("x-forwarded-proto")?.split(",")[0].trim() ||
    (hostNoPort === "localhost" || hostNoPort === "127.0.0.1" ? "http" : "https");

  const rpID = process.env.RP_ID || hostNoPort;
  const webOrigin =
    process.env.NEXT_PUBLIC_APP_URL || `${proto}://${rawHost.split(",")[0].trim()}`;

  return {
    rpName: "Polka Tabletop",
    rpID,
    expectedOrigin: [webOrigin, ANDROID_APK_KEY_HASH_ORIGIN],
  };
}

export function storeAuthChallenge(
  challenge: string,
  purpose: "register" | "authenticate",
  userId?: number
): string {
  // Prune expired challenges opportunistically
  db.delete(authChallenges).where(lt(authChallenges.expiresAt, new Date())).run();

  const id = crypto.randomBytes(16).toString("base64url");
  db.insert(authChallenges)
    .values({
      id,
      challenge,
      userId: userId ?? null,
      purpose,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    })
    .run();
  return id;
}

export function consumeAuthChallenge(
  id: string,
  purpose: "register" | "authenticate"
): { challenge: string; userId: number | null } | null {
  const row = db
    .select()
    .from(authChallenges)
    .where(and(eq(authChallenges.id, id), gt(authChallenges.expiresAt, new Date())))
    .get();

  if (!row || row.purpose !== purpose) return null;
  db.delete(authChallenges).where(eq(authChallenges.id, id)).run();
  return { challenge: row.challenge, userId: row.userId };
}
