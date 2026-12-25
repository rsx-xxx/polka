import crypto from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { passkeys, recoveryCodes, recoveryLinks, users, type User } from "@/db/schema";

const RECOVERY_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const DEFAULT_CODE_COUNT = 8;
const DEFAULT_LINK_TTL_MS = 30 * 60 * 1000;

export function normalizeRecoveryCode(input: string): string {
  return input.replace(/[\s-]+/g, "").toUpperCase();
}

export function hashRecoverySecret(secret: string): string {
  return crypto.createHash("sha256").update(secret).digest("hex");
}

function randomCodeSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return out;
}

/**
 * Replaces all unused recovery codes for a user with a fresh set of one-time codes.
 * Returns the plaintext codes once for display; only SHA-256 hashes are persisted.
 */
export function generateRecoveryCodes(userId: number, count = DEFAULT_CODE_COUNT): string[] {
  db.delete(recoveryCodes)
    .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)))
    .run();

  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const formatted = `${randomCodeSegment(4)}-${randomCodeSegment(4)}`;
    codes.push(formatted);
    db.insert(recoveryCodes)
      .values({
        userId,
        codeHash: hashRecoverySecret(normalizeRecoveryCode(formatted)),
      })
      .run();
  }
  return codes;
}

export function countUnusedRecoveryCodes(userId: number): number {
  return db
    .select({ id: recoveryCodes.id })
    .from(recoveryCodes)
    .where(and(eq(recoveryCodes.userId, userId), isNull(recoveryCodes.usedAt)))
    .all().length;
}

export function consumeRecoveryCode(username: string, rawCode: string): User | null {
  const normalizedUsername = username.trim().toLowerCase();
  const normalizedCode = normalizeRecoveryCode(rawCode);
  if (!normalizedUsername || normalizedCode.length < 6) return null;

  const user = db.select().from(users).where(eq(users.username, normalizedUsername)).get();
  if (!user) return null;

  const hash = hashRecoverySecret(normalizedCode);
  const row = db
    .select()
    .from(recoveryCodes)
    .where(
      and(
        eq(recoveryCodes.userId, user.id),
        eq(recoveryCodes.codeHash, hash),
        isNull(recoveryCodes.usedAt)
      )
    )
    .get();

  if (!row) return null;

  db.update(recoveryCodes)
    .set({ usedAt: new Date() })
    .where(eq(recoveryCodes.id, row.id))
    .run();

  return user;
}

export function createRecoveryLink(
  targetUserId: number,
  adminUserId: number,
  ttlMs = DEFAULT_LINK_TTL_MS
): { token: string; expiresAt: Date } {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlMs);

  db.insert(recoveryLinks)
    .values({
      token: hashRecoverySecret(token),
      userId: targetUserId,
      createdById: adminUserId,
      expiresAt,
    })
    .run();

  return { token, expiresAt };
}

export function consumeRecoveryLink(rawToken: string): User | null {
  const trimmed = rawToken.trim();
  if (!trimmed) return null;

  const hashed = hashRecoverySecret(trimmed);
  const row = db
    .select()
    .from(recoveryLinks)
    .where(
      and(
        eq(recoveryLinks.token, hashed),
        isNull(recoveryLinks.usedAt),
        gt(recoveryLinks.expiresAt, new Date())
      )
    )
    .get();

  if (!row) return null;

  db.update(recoveryLinks)
    .set({ usedAt: new Date() })
    .where(eq(recoveryLinks.token, hashed))
    .run();

  return db.select().from(users).where(eq(users.id, row.userId)).get() ?? null;
}

/**
 * Ensures the user retains at least one active sign-in method (Telegram or Passkey)
 * after removing the specified method.
 */
export function canRemoveAuthMethod(
  userId: number,
  removing: "telegram" | "passkey"
): boolean {
  const user = db
    .select({ telegramId: users.telegramId })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!user) return false;

  const passkeyCount = db
    .select({ id: passkeys.id })
    .from(passkeys)
    .where(eq(passkeys.userId, userId))
    .all().length;

  if (removing === "telegram") {
    return passkeyCount >= 1;
  }
  return Boolean(user.telegramId) || passkeyCount >= 2;
}

export function hasPasswordlessMethod(userId: number): boolean {
  const user = db.select({ telegramId: users.telegramId }).from(users).where(eq(users.id, userId)).get();
  if (user?.telegramId) return true;
  return Boolean(db.select({ id: passkeys.id }).from(passkeys).where(eq(passkeys.userId, userId)).get());
}
