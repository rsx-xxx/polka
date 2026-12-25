import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, setSessionCookie } from "@/lib/auth";
import { consumeRecoveryLink } from "@/lib/recovery";

const schema = z.object({ token: z.string().min(20).max(128) });

export async function POST(req: Request) {
  const body = schema.safeParse(await req.json().catch(() => null));
  const user = body.success ? consumeRecoveryLink(body.data.token) : null;
  if (!user) {
    return NextResponse.json({ error: "Recovery link is invalid or has expired" }, { status: 401 });
  }
  const { token, expiresAt } = createSession(user.id);
  await setSessionCookie(token, expiresAt);
  return NextResponse.json({ ok: true });
}
