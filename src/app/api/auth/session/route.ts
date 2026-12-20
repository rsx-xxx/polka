import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword, hashPassword } from "@/lib/password";
import {
  createSession,
  setSessionCookie,
  clearSessionCookie,
  getCurrentUser,
  toPublicUser,
} from "@/lib/auth";

const loginSchema = z.object({
  username: z.string().trim().min(2).max(32),
  password: z.string().min(6).max(128),
});

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

export async function POST(req: Request) {
  try {
    const body = loginSchema.parse(await req.json());
    const normalized = body.username.toLowerCase();
    const user = db.select().from(users).where(eq(users.username, normalized)).get();

    const valid = await verifyPassword(body.password, user?.passwordHash);
    if (!user || !valid) {
      return NextResponse.json(
        { error: "Invalid username or passphrase" },
        { status: 401 }
      );
    }

    const { token, expiresAt } = createSession(user.id);
    await setSessionCookie(token, expiresAt);

    return NextResponse.json({ user: toPublicUser(user) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const schema = z.object({ newPassword: z.string().min(8).max(128) });
  const body = schema.parse(await req.json());
  const passwordHash = await hashPassword(body.newPassword);
  db.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
