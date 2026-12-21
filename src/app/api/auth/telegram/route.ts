import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getCurrentUser, setSessionCookie, toPublicUser } from "@/lib/auth";
import {
  getTelegramBotToken,
  isSafeTelegramPhotoUrl,
  sanitizeTelegramUsername,
  verifyTelegramLoginHash,
  type TelegramAuthPayload,
} from "@/lib/telegram";

const AVATAR_COLORS = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA", "#2DD4BF"];

export async function POST(req: Request) {
  const botToken = getTelegramBotToken();
  if (!botToken) {
    return NextResponse.json(
      { error: "Telegram login is not configured on this server" },
      { status: 503 }
    );
  }

  let payload: TelegramAuthPayload;
  try {
    payload = (await req.json()) as TelegramAuthPayload;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (!verifyTelegramLoginHash(payload, botToken)) {
    return NextResponse.json({ error: "Invalid Telegram signature" }, { status: 401 });
  }

  const tgId = String(payload.id);
  const desiredUsername = sanitizeTelegramUsername(payload.username, tgId);
  const photoUrl = isSafeTelegramPhotoUrl(payload.photo_url);

  // If already signed in, explicitly link Telegram ID to the authenticated Polka profile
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

  // Unauthenticated sign-in: ONLY match by verified telegramId (never auto-link by username)
  let user = db.select().from(users).where(eq(users.telegramId, tgId)).get();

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
