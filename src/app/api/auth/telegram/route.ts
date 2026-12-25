import { NextResponse } from "next/server";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { friendships, invites, users } from "@/db/schema";
import { createSession, getCurrentUser, setSessionCookie, toPublicUser } from "@/lib/auth";
import {
  getTelegramBotToken,
  getTelegramBotUsername,
  isSafeTelegramPhotoUrl,
  sanitizeTelegramUsername,
  verifyTelegramLoginHash,
  type TelegramAuthPayload,
} from "@/lib/telegram";
import { needsWebRelink, RELINK_ERROR } from "@/lib/telegram-accounts";
import { isTelegramOidcConfigured } from "@/lib/telegram-oidc";
import { canRemoveAuthMethod } from "@/lib/recovery";

const AVATAR_COLORS = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA", "#2DD4BF"];

export async function GET() {
  return NextResponse.json(
    { botUsername: getTelegramBotUsername(), oidcEnabled: isTelegramOidcConfigured() },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const botToken = getTelegramBotToken();
  if (!botToken) {
    return NextResponse.json(
      { error: "Telegram login is not configured on this server" },
      { status: 503 }
    );
  }

  let payload: TelegramAuthPayload & { inviteCode?: string };
  try {
    payload = (await req.json()) as TelegramAuthPayload & { inviteCode?: string };
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const { inviteCode, ...tgPayload } = payload;
  if (!verifyTelegramLoginHash(tgPayload, botToken)) {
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
    const tgDisplayName = [payload.first_name, payload.last_name].filter(Boolean).join(" ").trim().slice(0, 40);

    const [updated] = db
      .update(users)
      .set({
        telegramId: tgId,
        username: nextUsername,
        displayName: tgDisplayName || nextUsername,
        ...(!current.avatarUrl && photoUrl ? { avatarUrl: photoUrl } : {}),
      })
      .where(eq(users.id, current.id))
      .returning()
      .all();

    return NextResponse.json({ user: toPublicUser(updated), linked: true });
  }

  // Unauthenticated sign-in: ONLY match by verified telegramId (never auto-link by username)
  let user = db.select().from(users).where(eq(users.telegramId, tgId)).get();

  if (!user) {
    if (needsWebRelink(desiredUsername)) return NextResponse.json(RELINK_ERROR, { status: 409 });
    const existingCount = db.select({ id: users.id }).from(users).limit(1).all().length;
    let matchedInviteId: number | null = null;
    let inviterId: number | null = null;
    const code = typeof inviteCode === "string" ? inviteCode.trim() : "";
    if (code) {
      const invite = db
        .select()
        .from(invites)
        .where(
          and(
            eq(invites.code, code),
            eq(invites.revoked, false),
            gt(invites.expiresAt, new Date())
          )
        )
        .get();
      if (!invite || invite.usesCount >= invite.maxUses) {
        return NextResponse.json(
          { error: "Invite link is invalid or has expired" },
          { status: 403 }
        );
      }
      matchedInviteId = invite.id;
      inviterId = invite.createdById;
    }

    let candidate = desiredUsername;
    let suffix = 2;
    while (db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).get()) {
      candidate = `${desiredUsername}_${suffix++}`;
    }
    const tgDisplayName = [payload.first_name, payload.last_name].filter(Boolean).join(" ").trim().slice(0, 40);
    const [created] = db
      .insert(users)
      .values({
        username: candidate,
        displayName: tgDisplayName || candidate,
        telegramId: tgId,
        avatarUrl: photoUrl,
        avatarColor: AVATAR_COLORS[Number(tgId.slice(-2)) % AVATAR_COLORS.length] || "#E5A94C",
        isAdmin: existingCount === 0,
      })
      .returning()
      .all();

    if (matchedInviteId !== null) {
      db.update(invites)
        .set({ usesCount: sql`${invites.usesCount} + 1` })
        .where(eq(invites.id, matchedInviteId))
        .run();
    }
    if (inviterId !== null) {
      db.insert(friendships)
        .values({ requesterId: inviterId, addresseeId: created.id, status: "accepted" })
        .onConflictDoNothing()
        .run();
    }
    user = created;
  } else if (!user.avatarUrl && photoUrl) {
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

export async function DELETE() {
  const current = await getCurrentUser();
  if (!current) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canRemoveAuthMethod(current.id, "telegram")) {
    return NextResponse.json(
      { error: "Add a passkey before unlinking Telegram so you don't lose access." },
      { status: 400 }
    );
  }
  db.update(users)
    .set({ telegramId: null })
    .where(eq(users.id, current.id))
    .run();
  return NextResponse.json({ ok: true });
}
