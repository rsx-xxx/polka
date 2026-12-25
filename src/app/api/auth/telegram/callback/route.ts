import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { friendships, invites, users } from "@/db/schema";
import { createSession, getCurrentUser, setSessionCookie } from "@/lib/auth";
import {
  getAppBaseUrl,
  isSafeTelegramPhotoUrl,
  sanitizeTelegramUsername,
  timingSafeSecretEqual,
} from "@/lib/telegram";
import { claimTelegramId, findByTelegramId, resolveOidcUser } from "@/lib/telegram-accounts";
import {
  exchangeTelegramOidcCode,
  getTelegramOidcConfig,
  OIDC_COOKIE_NAME,
  verifyTelegramIdToken,
} from "@/lib/telegram-oidc";

const AVATAR_COLORS = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA", "#2DD4BF"];

interface OidcCookieState {
  state: string;
  codeVerifier: string;
  mode: "login" | "link";
  inviteCode?: string;
  mobile?: boolean;
}

function redirectWithClear(targetPath: string) {
  const res = NextResponse.redirect(`${getAppBaseUrl()}${targetPath}`, { status: 302 });
  res.cookies.set(OIDC_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/telegram/callback",
    maxAge: 0,
  });
  return res;
}

export async function GET(req: Request) {
  const cfg = getTelegramOidcConfig();
  if (!cfg) return redirectWithClear("/login?error=oidc_not_configured");

  const { searchParams } = new URL(req.url);
  const errorParam = searchParams.get("error");
  const code = searchParams.get("code") || "";
  const state = searchParams.get("state") || "";

  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(OIDC_COOKIE_NAME)?.value;
  let saved: OidcCookieState | null = null;
  if (rawCookie) {
    try {
      saved = JSON.parse(Buffer.from(rawCookie, "base64url").toString("utf8")) as OidcCookieState;
    } catch {
      saved = null;
    }
  }

  const fallbackDest = saved?.mode === "link" ? "/settings" : "/login";

  if (errorParam || !code || !state || !saved?.state || !saved.codeVerifier) {
    return redirectWithClear(`${fallbackDest}?tg_error=${encodeURIComponent(errorParam || "cancelled")}`);
  }
  if (!timingSafeSecretEqual(saved.state, state)) {
    return redirectWithClear(`${fallbackDest}?tg_error=invalid_state`);
  }

  const exchanged = await exchangeTelegramOidcCode({ code, codeVerifier: saved.codeVerifier });
  if ("error" in exchanged) {
    return redirectWithClear(`${fallbackDest}?tg_error=token_exchange`);
  }

  const claims = await verifyTelegramIdToken(exchanged.idToken, cfg.clientId);
  if (!claims) {
    return redirectWithClear(`${fallbackDest}?tg_error=invalid_token`);
  }

  const tgId = String(claims.id ?? "");
  if (!/^\d{1,16}$/.test(tgId)) {
    return redirectWithClear(`${fallbackDest}?tg_error=invalid_token`);
  }
  const desiredUsername = sanitizeTelegramUsername(claims.preferred_username || claims.name, tgId);
  const desiredDisplayName = (claims.name || claims.preferred_username || "").trim().slice(0, 40);
  const photoUrl = isSafeTelegramPhotoUrl(claims.picture);

  const current = await getCurrentUser();
  // Signing in opens the shelf this Telegram account already has, even from another session
  let user = saved.mode === "link" ? undefined : resolveOidcUser({ id: tgId, sub: claims.sub });

  if (saved.mode === "link" || (current && !user)) {
    if (!current) return redirectWithClear("/login?tg_error=unauthorized");
    const legacyOwner = findByTelegramId(claims.sub);
    if ((legacyOwner && legacyOwner.id !== current.id) || !claimTelegramId(current.id, tgId)) {
      return redirectWithClear("/settings?tg_error=already_linked");
    }
    const usernameOwner = db.select().from(users).where(eq(users.username, desiredUsername)).get();
    const nextUsername =
      !usernameOwner || usernameOwner.id === current.id ? desiredUsername : current.username;

    db.update(users)
      .set({
        username: nextUsername,
        displayName: desiredDisplayName || nextUsername,
        ...(!current.avatarUrl && photoUrl ? { avatarUrl: photoUrl } : {}),
      })
      .where(eq(users.id, current.id))
      .run();

    return redirectWithClear("/settings?tg=linked");
  }

  if (!user) {
    const existingCount = db.select({ id: users.id }).from(users).limit(1).all().length;
    let matchedInviteId: number | null = null;
    let inviterId: number | null = null;
    const inviteCode = (saved.inviteCode || "").trim();
    if (inviteCode) {
      const invite = db
        .select()
        .from(invites)
        .where(
          and(
            eq(invites.code, inviteCode),
            eq(invites.revoked, false),
            gt(invites.expiresAt, new Date())
          )
        )
        .get();
      if (!invite || invite.usesCount >= invite.maxUses) {
        return redirectWithClear(`/join/${encodeURIComponent(inviteCode)}?tg_error=invalid_invite`);
      }
      matchedInviteId = invite.id;
      inviterId = invite.createdById;
    }

    let candidate = desiredUsername;
    let suffix = 2;
    while (db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).get()) {
      candidate = `${desiredUsername}_${suffix++}`;
    }
    const [created] = db
      .insert(users)
      .values({
        username: candidate,
        displayName: desiredDisplayName || candidate,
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

  if (saved.mobile) {
    return redirectWithClear("/api/auth/mobile-callback");
  }
  return redirectWithClear(`/u/${user.username}`);
}
