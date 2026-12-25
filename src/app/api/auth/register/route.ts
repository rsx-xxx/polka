import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, and, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, invites, friendships } from "@/db/schema";
import { hashPassword } from "@/lib/password";
import { createSession, setSessionCookie, toPublicUser } from "@/lib/auth";

const PALETTE = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA"];

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{1,23}$/, "Username must be 2–24 lowercase letters, digits, - or _"),
  displayName: z.string().trim().min(1).max(40).optional(),
  // Sent only by released Android builds, which cannot add a passkey during signup
  password: z.string().min(8).max(128).optional(),
  inviteCode: z.string().trim().optional(),
});

export async function POST(req: Request) {
  try {
    const body = registerSchema.parse(await req.json());

    const reserved = new Set(["login", "join", "recover", "api", "night", "games", "u", "plays", "admin", "settings"]);
    if (reserved.has(body.username)) {
      return NextResponse.json({ error: "This username is reserved" }, { status: 400 });
    }

    const existingUsers = db.select({ id: users.id }).from(users).all();
    const isFirstUser = existingUsers.length === 0;

    let matchedInviteId: number | null = null;
    if (!isFirstUser) {
      if (!body.inviteCode) {
        return NextResponse.json(
          { error: "An invite code from a friend is required to create a shelf" },
          { status: 403 }
        );
      }
      const invite = db
        .select()
        .from(invites)
        .where(
          and(
            eq(invites.code, body.inviteCode),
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
    }

    const taken = db.select().from(users).where(eq(users.username, body.username)).get();
    if (taken) {
      return NextResponse.json({ error: "Username is already taken" }, { status: 409 });
    }

    const passwordHash = body.password ? await hashPassword(body.password) : null;
    const avatarColor = PALETTE[existingUsers.length % PALETTE.length];

    const [created] = db
      .insert(users)
      .values({
        username: body.username,
        displayName: body.displayName || body.username,
        passwordHash,
        bioEn: "сыс",
        bioRu: null,
        avatarColor,
        isAdmin: isFirstUser,
      })
      .returning()
      .all();

    if (matchedInviteId !== null) {
      db.update(invites)
        .set({ usesCount: sql`${invites.usesCount} + 1` })
        .where(eq(invites.id, matchedInviteId))
        .run();
      const inv = db
        .select({ createdById: invites.createdById })
        .from(invites)
        .where(eq(invites.id, matchedInviteId))
        .get();
      if (inv && inv.createdById !== created.id) {
        db.insert(friendships)
          .values({
            requesterId: inv.createdById,
            addresseeId: created.id,
            status: "accepted",
          })
          .onConflictDoNothing()
          .run();
      }
    }

    const { token, expiresAt } = createSession(created.id);
    await setSessionCookie(token, expiresAt);

    return NextResponse.json({ user: toPublicUser(created) }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message || "Invalid registration details" },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Could not create account" }, { status: 500 });
  }
}
