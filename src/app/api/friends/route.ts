import { NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { friendships, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterId, viewer.id), eq(friendships.addresseeId, viewer.id)))
    .all();

  const allUsers = db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      avatarColor: users.avatarColor,
      avatarUrl: users.avatarUrl,
      isPublic: users.isPublic,
    })
    .from(users)
    .all();
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  const friends: typeof allUsers = [];
  const incoming: typeof allUsers = [];
  const outgoing: typeof allUsers = [];

  for (const r of rows) {
    const otherId = r.requesterId === viewer.id ? r.addresseeId : r.requesterId;
    const other = userMap.get(otherId);
    if (!other) continue;
    if (r.status === "accepted") {
      friends.push(other);
    } else if (r.addresseeId === viewer.id) {
      incoming.push(other);
    } else {
      outgoing.push(other);
    }
  }

  return NextResponse.json({ friends, incoming, outgoing });
}

const addFriendSchema = z.object({
  username: z.string().trim().min(1).max(64),
});

export async function POST(req: Request) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = addFriendSchema.safeParse(await req.json().catch(() => ({})));
  if (!body.success) {
    return NextResponse.json({ error: "Username is required" }, { status: 400 });
  }

  const targetUsername = body.data.username.replace(/^@/, "").toLowerCase();
  const target = db
    .select({ id: users.id, username: users.username, displayName: users.displayName })
    .from(users)
    .where(eq(users.username, targetUsername))
    .get();

  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (target.id === viewer.id) {
    return NextResponse.json({ error: "Cannot add yourself" }, { status: 400 });
  }

  const existing = db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, viewer.id), eq(friendships.addresseeId, target.id)),
        and(eq(friendships.requesterId, target.id), eq(friendships.addresseeId, viewer.id))
      )
    )
    .get();

  if (existing) {
    if (existing.status === "accepted") {
      return NextResponse.json({ status: "friends" });
    }
    if (existing.addresseeId === viewer.id) {
      // Mutual request — auto-accept!
      db.update(friendships)
        .set({ status: "accepted" })
        .where(eq(friendships.id, existing.id))
        .run();
      return NextResponse.json({ status: "friends" });
    }
    return NextResponse.json({ status: "outgoing_pending" });
  }

  db.insert(friendships)
    .values({
      requesterId: viewer.id,
      addresseeId: target.id,
      status: "pending",
    })
    .run();

  return NextResponse.json({ status: "outgoing_pending" }, { status: 201 });
}

const respondSchema = z.object({
  userId: z.number().int().positive(),
  action: z.enum(["accept", "decline"]),
});

export async function PATCH(req: Request) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = respondSchema.safeParse(await req.json().catch(() => ({})));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const pending = db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.requesterId, body.data.userId),
        eq(friendships.addresseeId, viewer.id),
        eq(friendships.status, "pending")
      )
    )
    .get();

  if (!pending) {
    return NextResponse.json({ error: "Friend request not found" }, { status: 404 });
  }

  if (body.data.action === "accept") {
    db.update(friendships)
      .set({ status: "accepted" })
      .where(eq(friendships.id, pending.id))
      .run();
    return NextResponse.json({ status: "friends" });
  }

  db.delete(friendships).where(eq(friendships.id, pending.id)).run();
  return NextResponse.json({ status: "none" });
}

export async function DELETE(req: Request) {
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = Number(new URL(req.url).searchParams.get("userId"));
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  db.delete(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, viewer.id), eq(friendships.addresseeId, userId)),
        and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, viewer.id))
      )
    )
    .run();

  return NextResponse.json({ ok: true });
}
