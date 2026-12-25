import { NextResponse } from "next/server";
import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { passkeys, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { createRecoveryLink } from "@/lib/recovery";

const createLinkSchema = z.object({
  userId: z.number().int().positive(),
});

export async function GET() {
  const admin = await getCurrentUser();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!admin.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const allUsers = db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      telegramId: users.telegramId,
    })
    .from(users)
    .orderBy(asc(users.username))
    .all();

  const allPasskeys = db.select({ userId: passkeys.userId }).from(passkeys).all();
  const pkCounts = new Map<number, number>();
  for (const pk of allPasskeys) {
    pkCounts.set(pk.userId, (pkCounts.get(pk.userId) ?? 0) + 1);
  }

  return NextResponse.json({
    users: allUsers.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      telegramLinked: Boolean(u.telegramId),
      passkeyCount: pkCounts.get(u.id) ?? 0,
    })),
  });
}

export async function POST(req: Request) {
  const admin = await getCurrentUser();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!admin.isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  try {
    const body = createLinkSchema.parse(await req.json());
    const target = db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(eq(users.id, body.userId))
      .get();
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const { token, expiresAt } = createRecoveryLink(target.id, admin.id);
    return NextResponse.json({
      token,
      path: `/recover/${token}`,
      expiresAt: expiresAt.toISOString(),
      username: target.username,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
    }
    return NextResponse.json({ error: "Could not create recovery link" }, { status: 500 });
  }
}
