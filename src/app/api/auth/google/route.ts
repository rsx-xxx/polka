import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getGoogleRedirectUri, isGoogleOAuthConfigured } from "@/lib/google-calendar";

export async function GET(req: Request) {
  if (!isGoogleOAuthConfigured()) {
    const url = new URL("/login?error=google_not_configured", req.url);
    return NextResponse.redirect(url);
  }

  const reqUrl = new URL(req.url);
  const nextPath = reqUrl.searchParams.get("next") || "/";
  const state = crypto.randomBytes(24).toString("base64url");

  const jar = await cookies();
  jar.set("polka_google_state", JSON.stringify({ state, next: nextPath }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: getGoogleRedirectUri(req),
    response_type: "code",
    scope: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/calendar.events",
    ].join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
