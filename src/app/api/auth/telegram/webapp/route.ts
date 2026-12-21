import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getCurrentUser, setSessionCookie, toPublicUser } from "@/lib/auth";
import {
  getTelegramBotToken,
  isSafeTelegramPhotoUrl,
  sanitizeTelegramUsername,
  verifyTelegramWebAppInitData,
} from "@/lib/telegram";

const AVATAR_COLORS = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA", "#2DD4BF"];

/**
 * Zero-click Telegram Mini App authentication.
 * Verifies cryptographic HMAC-SHA256 `initData` signed by Telegram and establishes
 * an HttpOnly session cookie (SameSite=None; Secure on HTTPS for WebView/iframe support).
 */
export async function POST(req: Request) {
  const botToken = getTelegramBotToken();
  if (!botToken) {
    return NextResponse.json(
      { error: "Telegram auth is not configured on this server" },
      { status: 503 }
    );
  }

  let initData = "";
  try {
    const body = (await req.json()) as { initData?: string };
    initData = typeof body.initData === "string" ? body.initData : "";
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const verified = verifyTelegramWebAppInitData(initData, botToken);
  if (!verified) {
    return NextResponse.json({ error: "Invalid Telegram WebApp signature" }, { status: 401 });
  }

  const tgUser = verified.user;
  const tgId = String(tgUser.id);
  const desiredUsername = sanitizeTelegramUsername(tgUser.username, tgId);
  const photoUrl = isSafeTelegramPhotoUrl(tgUser.photo_url);

  // If already signed in with the same Telegram account, return immediately
  const existingSession = await getCurrentUser();
  if (existingSession) {
    const full = db.select().from(users).where(eq(users.id, existingSession.id)).get();
    if (full && full.telegramId === tgId) {
      return NextResponse.json({ user: existingSession, startParam: verified.startParam || null });
    }
  }

  // Strictly match by verified telegramId only (never auto-link by username)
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
  await setSessionCookie(token, expiresAt, { crossSite: true });
  return NextResponse.json({
    user: toPublicUser(user),
    startParam: verified.startParam || null,
  });
}
