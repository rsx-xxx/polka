import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword } from "@/lib/password";
import { hasPasswordlessMethod } from "@/lib/recovery";
import {
  createSession,
  setSessionCookie,
  clearSessionCookie,
  getCurrentUser,
  toPublicUser,
} from "@/lib/auth";

const RESERVED_USERNAMES = new Set([
  "login",
  "join",
  "recover",
  "api",
  "night",
  "games",
  "u",
  "plays",
  "admin",
  "settings",
]);

export async function GET() {
  const user = await getCurrentUser();
  return NextResponse.json({ user });
}

const loginSchema = z.object({
  username: z.string().trim().min(2).max(32),
  password: z.string().min(6).max(128),
});

/** Legacy password sign-in, only for accounts that have no Telegram or passkey yet. */
export async function POST(req: Request) {
  try {
    const body = loginSchema.parse(await req.json());
    const user = db.select().from(users).where(eq(users.username, body.username.toLowerCase())).get();
    const valid = await verifyPassword(body.password, user?.passwordHash);
    if (!user || !valid) {
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }
    if (hasPasswordlessMethod(user.id)) {
      return NextResponse.json(
        { error: "Password sign-in is disabled. Use Passkey, Telegram, or a recovery code." },
        { status: 403 }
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

const patchAccountSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{1,23}$/, "Username must be 2–24 lowercase letters, digits, - or _")
    .optional(),
  displayName: z.string().trim().min(1).max(40).optional(),
  bioEn: z.string().trim().max(240).nullable().optional(),
  bioRu: z.string().trim().max(240).nullable().optional(),
  notifyTelegramComments: z.boolean().optional(),
  hideOtherComments: z.boolean().optional(),
  isPublic: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = patchAccountSchema.parse(await req.json());
    const fullUser = db.select().from(users).where(eq(users.id, user.id)).get();
    if (!fullUser) return NextResponse.json({ error: "Account not found" }, { status: 404 });

    const updates: Partial<typeof users.$inferInsert> = {};

    if (body.username && body.username !== fullUser.username) {
      if (RESERVED_USERNAMES.has(body.username)) {
        return NextResponse.json({ error: "This username is reserved" }, { status: 400 });
      }
      const conflict = db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.username, body.username), ne(users.id, user.id)))
        .get();
      if (conflict) {
        return NextResponse.json({ error: "Username is already taken" }, { status: 409 });
      }
      updates.username = body.username;
    }

    if (body.displayName !== undefined) updates.displayName = body.displayName;
    if (body.bioEn !== undefined) updates.bioEn = body.bioEn;
    if (body.bioRu !== undefined) updates.bioRu = body.bioRu;
    if (body.notifyTelegramComments !== undefined) {
      updates.notifyTelegramComments = body.notifyTelegramComments;
    }
    if (body.hideOtherComments !== undefined) {
      updates.hideOtherComments = body.hideOtherComments;
    }
    if (body.isPublic !== undefined) {
      updates.isPublic = body.isPublic;
    }

    if (Object.keys(updates).length > 0) {
      db.update(users).set(updates).where(eq(users.id, user.id)).run();
    }

    const refreshed = db.select().from(users).where(eq(users.id, user.id)).get()!;
    return NextResponse.json({ ok: true, user: toPublicUser(refreshed) });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Could not update account" }, { status: 500 });
  }
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
