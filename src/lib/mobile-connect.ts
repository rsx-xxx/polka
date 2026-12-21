import crypto from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { mobileConnectTokens, users } from "@/db/schema";

const TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function createMobileConnectToken(userId: number) {
  const token = crypto.randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  db.insert(mobileConnectTokens)
    .values({
      token,
      userId,
      expiresAt,
    })
    .run();
  return { token, expiresAt };
}

export function peekMobileConnectToken(token: string) {
  const now = new Date();
  const row = db
    .select({
      token: mobileConnectTokens.token,
      userId: mobileConnectTokens.userId,
      expiresAt: mobileConnectTokens.expiresAt,
      username: users.username,
      displayName: users.displayName,
    })
    .from(mobileConnectTokens)
    .innerJoin(users, eq(users.id, mobileConnectTokens.userId))
    .where(
      and(
        eq(mobileConnectTokens.token, token),
        isNull(mobileConnectTokens.usedAt),
        gt(mobileConnectTokens.expiresAt, now)
      )
    )
    .get();
  return row ?? null;
}

export function consumeMobileConnectToken(token: string) {
  const now = new Date();
  const row = db
    .select()
    .from(mobileConnectTokens)
    .where(
      and(
        eq(mobileConnectTokens.token, token),
        isNull(mobileConnectTokens.usedAt),
        gt(mobileConnectTokens.expiresAt, now)
      )
    )
    .get();
  if (!row) return null;

  db.update(mobileConnectTokens)
    .set({ usedAt: now })
    .where(eq(mobileConnectTokens.token, token))
    .run();

  return row;
}
