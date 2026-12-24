import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  buildTelegramOidcAuthUrl,
  generatePkcePair,
  getTelegramOidcConfig,
  OIDC_COOKIE_NAME,
} from "@/lib/telegram-oidc";

export async function GET(req: Request) {
  const cfg = getTelegramOidcConfig();
  if (!cfg) {
    return NextResponse.json({ error: "Telegram OIDC is not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") === "link" ? "link" : "login";
  const inviteCode = (searchParams.get("inviteCode") || "").trim().slice(0, 64);
  const mobile = searchParams.get("mobile") === "1";

  const state = crypto.randomBytes(24).toString("base64url");
  const { codeVerifier, codeChallenge } = generatePkcePair();

  const authUrl = buildTelegramOidcAuthUrl({
    clientId: cfg.clientId,
    state,
    codeChallenge,
  });

  const cookiePayload = Buffer.from(
    JSON.stringify({ state, codeVerifier, mode, inviteCode, mobile }),
    "utf8"
  ).toString("base64url");

  const res = NextResponse.redirect(authUrl, { status: 302 });
  res.cookies.set(OIDC_COOKIE_NAME, cookiePayload, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/auth/telegram/callback",
    maxAge: 600,
  });
  return res;
}
