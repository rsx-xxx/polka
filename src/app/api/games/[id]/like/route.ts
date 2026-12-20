import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { gameLikes, games } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const gameId = Number(id);
  if (!Number.isInteger(gameId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const target = db.select({ id: games.id }).from(games).where(eq(games.id, gameId)).get();
  if (!target) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const existing = db
    .select({ id: gameLikes.id })
    .from(gameLikes)
    .where(and(eq(gameLikes.gameId, gameId), eq(gameLikes.userId, user.id)))
    .get();

  let liked = false;
  if (existing) {
    db.delete(gameLikes).where(eq(gameLikes.id, existing.id)).run();
    liked = false;
  } else {
    db.insert(gameLikes).values({ gameId, userId: user.id }).run();
    liked = true;
  }

  const likesCount = db
    .select({ id: gameLikes.id })
    .from(gameLikes)
    .where(eq(gameLikes.gameId, gameId))
    .all().length;

  return NextResponse.json({ liked, likesCount });
}
