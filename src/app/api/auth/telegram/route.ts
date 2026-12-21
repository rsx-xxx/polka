import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getCurrentUser, setSessionCookie, toPublicUser } from "@/lib/auth";

interface TelegramAuthPayload {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number | string;
  hash: string;
}

const AVATAR_COLORS = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA", "#2DD4BF"];

function verifyTelegramHash(data: TelegramAuthPayload, botToken: string): boolean {
  const { hash, ...rest } = data;
  if (!hash) return false;
  const authDate = Number(data.auth_date);
  if (!Number.isFinite(authDate) || Math.abs(Date.now() / 1000 - authDate) > 86400) {
    return false;
  }
  const checkString = Object.entries(rest)
    .filter(([, v]) => v !== undefined && v !== null && String(v).length > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secretKey = crypto.createHash("sha256").update(botToken).digest();
  const computed = crypto.createHmac("sha256", secretKey).update(checkString).digest("hex");
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sanitizeUsername(raw: string | undefined, fallbackId: string): string {
  const clean = (raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 24);
  return clean.length >= 2 ? clean : `tg_${fallbackId}`;
}

export async function POST(req: Request) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN || process.env.TG_BOT_TOKEN;
  if (!botToken) {
    return NextResponse.json(
      { error: "Telegram login is not configured on this server (missing TELEGRAM_BOT_TOKEN)" },
      { status: 503 }
    );
  }

  const payload = (await req.json()) as TelegramAuthPayload;
  if (!verifyTelegramHash(payload, botToken)) {
    return NextResponse.json({ error: "Invalid Telegram signature" }, { status: 401 });
  }

  const tgId = String(payload.id);
  const desiredUsername = sanitizeUsername(payload.username, tgId);
  const photoUrl = payload.photo_url || null;

  // If already signed in, link Telegram ID + sync avatar & username
  const current = await getCurrentUser();
  if (current) {
    const existingByTg = db.select().from(users).where(eq(users.telegramId, tgId)).get();
    if (existingByTg && existingByTg.id !== current.id) {
      return NextResponse.json(
        { error: "This Telegram account is already linked to another Polka profile" },
        { status: 409 }
      );
    }

    const usernameOwner = db.select().from(users).where(eq(users.username, desiredUsername)).get();
    const nextUsername =
      !usernameOwner || usernameOwner.id === current.id ? desiredUsername : current.username;

    const [updated] = db
      .update(users)
      .set({
        telegramId: tgId,
        username: nextUsername,
        displayName: nextUsername,
        ...(photoUrl ? { avatarUrl: photoUrl } : {}),
      })
      .where(eq(users.id, current.id))
      .returning()
      .all();

    return NextResponse.json({ user: toPublicUser(updated), linked: true });
  }

  // Otherwise, sign in by telegramId, matching username, or create account
  let user = db.select().from(users).where(eq(users.telegramId, tgId)).get();
  if (!user && payload.username) {
    const byUsername = db.select().from(users).where(eq(users.username, desiredUsername)).get();
    if (byUsername && !byUsername.telegramId) {
      const [linked] = db
        .update(users)
        .set({
          telegramId: tgId,
          ...(photoUrl && !byUsername.avatarUrl ? { avatarUrl: photoUrl } : {}),
        })
        .where(eq(users.id, byUsername.id))
        .returning()
        .all();
      user = linked;
    }
  }

  if (!user) {
    let candidate = desiredUsername;
    let suffix = 2;
    while (db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).get()) {
      candidate = `${desiredUsername}_${suffix++}`;
    }
    const [created] = db
      .insert(users)
      .values({
        username: candidate,
        displayName: candidate,
        telegramId: tgId,
        avatarUrl: photoUrl,
        avatarColor: AVATAR_COLORS[Number(tgId.slice(-2)) % AVATAR_COLORS.length] || "#E5A94C",
      })
      .returning()
      .all();
    user = created;
  } else if (photoUrl && user.avatarUrl !== photoUrl) {
    const [refreshed] = db
      .update(users)
      .set({ avatarUrl: photoUrl })
      .where(eq(users.id, user.id))
      .returning()
      .all();
    user = refreshed;
  }

  const { token, expiresAt } = createSession(user.id);
  await setSessionCookie(token, expiresAt);
  return NextResponse.json({ user: toPublicUser(user) });
}
