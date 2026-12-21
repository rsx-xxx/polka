import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, getCurrentUser, setSessionCookie, toPublicUser } from "@/lib/auth";
import { consumeMobileConnectToken, createMobileConnectToken } from "@/lib/mobile-connect";

export const dynamic = "force-dynamic";

function resolveOrigin(req: Request): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function POST(req: Request) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const origin = resolveOrigin(req);
  const { token, expiresAt } = createMobileConnectToken(viewer.id);
  const url = `${origin}/app/connect/${token}`;
  const deepLink = `polka://connect?server=${encodeURIComponent(origin)}&token=${encodeURIComponent(token)}`;
  return NextResponse.json(
    {
      token,
      url,
      deepLink,
      expiresAt: expiresAt.toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  const rawToken = body.token?.trim();
  if (!rawToken) {
    return NextResponse.json({ error: "Token is required" }, { status: 400 });
  }

  const record = consumeMobileConnectToken(rawToken);
  if (!record) {
    return NextResponse.json(
      { error: "This connect link has expired or was already used" },
      { status: 410 }
    );
  }

  const user = db.select().from(users).where(eq(users.id, record.userId)).get();
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const { token: sessionToken, expiresAt } = createSession(user.id);
  await setSessionCookie(sessionToken, expiresAt);

  return NextResponse.json(
    {
      sessionToken,
      user: toPublicUser(user),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
