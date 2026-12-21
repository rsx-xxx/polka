import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { gameLikes, games, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
}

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

  const target = db
    .select({
      id: games.id,
      bggId: games.bggId,
      teseraAlias: games.teseraAlias,
      titleEn: games.titleEn,
    })
    .from(games)
    .where(eq(games.id, gameId))
    .get();
  if (!target) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  // Find all copies of this same game across all libraries so likes are shared globally
  const targetTitle = normKey(target.titleEn);
  const allGames = db
    .select({
      id: games.id,
      bggId: games.bggId,
      teseraAlias: games.teseraAlias,
      titleEn: games.titleEn,
    })
    .from(games)
    .all();

  const matchingGameIds = allGames
    .filter(
      (g) =>
        g.id === target.id ||
        (target.bggId && g.bggId === target.bggId) ||
        (target.teseraAlias && g.teseraAlias === target.teseraAlias) ||
        (targetTitle && normKey(g.titleEn) === targetTitle)
    )
    .map((g) => g.id);

  const myExistingLikes = db
    .select({ id: gameLikes.id })
    .from(gameLikes)
    .where(and(inArray(gameLikes.gameId, matchingGameIds), eq(gameLikes.userId, user.id)))
    .all();

  let liked = false;
  if (myExistingLikes.length > 0) {
    db.delete(gameLikes)
      .where(and(inArray(gameLikes.gameId, matchingGameIds), eq(gameLikes.userId, user.id)))
      .run();
    liked = false;
  } else {
    db.insert(gameLikes).values({ gameId, userId: user.id }).run();
    liked = true;
  }

  const sharedLikes = db
    .select({ userId: gameLikes.userId })
    .from(gameLikes)
    .where(inArray(gameLikes.gameId, matchingGameIds))
    .all();

  const uniqueUserIds = Array.from(new Set(sharedLikes.map((l) => l.userId)));
  const likedByUsernames =
    uniqueUserIds.length > 0
      ? db
          .select({ username: users.username })
          .from(users)
          .where(inArray(users.id, uniqueUserIds))
          .all()
          .map((u) => u.username)
      : [];

  return NextResponse.json({
    liked,
    likesCount: uniqueUserIds.length,
    likedByUsernames,
  });
}
