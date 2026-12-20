import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getCurrentUser, setSessionCookie } from "@/lib/auth";
import {
  getGoogleRedirectUri,
  getPublicOrigin,
  isGoogleOAuthConfigured,
} from "@/lib/google-calendar";

export async function GET(req: Request) {
  const origin = getPublicOrigin(req);
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=google_not_configured`);
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const stateParam = url.searchParams.get("state");

  const jar = await cookies();
  const rawState = jar.get("polka_google_state")?.value;
  jar.delete("polka_google_state");

  if (!code || !stateParam || !rawState) {
    return NextResponse.redirect(`${origin}/login?error=google_oauth_cancelled`);
  }

  let saved: { state: string; next: string };
  try {
    saved = JSON.parse(rawState);
  } catch {
    return NextResponse.redirect(`${origin}/login?error=google_state_invalid`);
  }

  if (saved.state !== stateParam) {
    return NextResponse.redirect(`${origin}/login?error=google_state_mismatch`);
  }

  // Exchange authorization code for tokens
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: getGoogleRedirectUri(req),
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    return NextResponse.redirect(`${origin}/login?error=google_token_failed`);
  }

  const tokens = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!tokens.access_token) {
    return NextResponse.redirect(`${origin}/login?error=google_token_missing`);
  }

  // Fetch Google user profile
  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileRes.ok) {
    return NextResponse.redirect(`${origin}/login?error=google_profile_failed`);
  }

  const profile = (await profileRes.json()) as {
    sub?: string;
    email?: string;
  };
  if (!profile.sub || !profile.email) {
    return NextResponse.redirect(`${origin}/login?error=google_profile_incomplete`);
  }

  const expiresAt = new Date(Date.now() + (tokens.expires_in || 3500) * 1000);
  const current = await getCurrentUser();

  if (current) {
    // Link Google account + Calendar tokens to the currently logged-in Polka user
    db.update(users)
      .set({
        googleId: profile.sub,
        googleEmail: profile.email,
        googleAccessToken: tokens.access_token,
        googleRefreshToken: tokens.refresh_token || undefined,
        googleTokenExpiresAt: expiresAt,
      })
      .where(eq(users.id, current.id))
      .run();

    const dest = saved.next.startsWith("/") ? saved.next : `/u/${current.username}`;
    return NextResponse.redirect(`${origin}${dest}`);
  }

  // Sign in existing user linked with this Google ID or email
  const matched =
    db.select().from(users).where(eq(users.googleId, profile.sub)).get() ||
    db.select().from(users).where(eq(users.googleEmail, profile.email)).get();

  if (!matched) {
    return NextResponse.redirect(`${origin}/login?error=google_account_not_linked`);
  }

  db.update(users)
    .set({
      googleId: profile.sub,
      googleEmail: profile.email,
      googleAccessToken: tokens.access_token,
      googleRefreshToken: tokens.refresh_token || matched.googleRefreshToken,
      googleTokenExpiresAt: expiresAt,
    })
    .where(eq(users.id, matched.id))
    .run();

  const session = createSession(matched.id);
  await setSessionCookie(session.token, session.expiresAt);
  return NextResponse.redirect(`${origin}/u/${matched.username}`);
}
