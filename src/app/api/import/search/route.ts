import { NextResponse } from "next/server";
import { searchGamesCombined } from "@/lib/importers";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { gameLikes, games, users } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to import games" }, { status: 401 });

  const url = new URL(req.url);
  const q = url.searchParams.get("q") || "";
  if (q.trim().length < 2) {
    return NextResponse.json({ results: [] });
  }

  const results = await searchGamesCombined(q);
  const allGames = db
    .select({
      id: games.id,
      ownerId: games.ownerId,
      isOwned: games.isOwned,
      bggId: games.bggId,
      teseraAlias: games.teseraAlias,
      titleEn: games.titleEn,
    })
    .from(games)
    .all();

  const ownedBggIds = new Set(
    allGames.filter((g) => g.ownerId === user.id && g.isOwned && g.bggId).map((g) => g.bggId)
  );
  const ownedAliases = new Set(
    allGames
      .filter((g) => g.ownerId === user.id && g.isOwned && g.teseraAlias)
      .map((g) => g.teseraAlias)
  );

  const likesByGameId = new Map<number, Set<number>>();
  for (const l of db.select({ gameId: gameLikes.gameId, userId: gameLikes.userId }).from(gameLikes).all()) {
    const s = likesByGameId.get(l.gameId) ?? new Set<number>();
    s.add(l.userId);
    likesByGameId.set(l.gameId, s);
  }
  const usernameById = new Map(
    db.select({ id: users.id, username: users.username }).from(users).all().map((u) => [u.id, u.username])
  );

  const norm = (s: string) => s.trim().toLowerCase();

  return NextResponse.json({
    results: results.map((r) => {
      const rNormTitle = norm(r.titleEn || "");
      const likerIds = new Set<number>();
      for (const g of allGames) {
        const matches =
          (r.bggId && g.bggId === r.bggId) ||
          (r.teseraAlias && g.teseraAlias === r.teseraAlias) ||
          (rNormTitle && norm(g.titleEn) === rNormTitle);
        if (!matches) continue;
        const set = likesByGameId.get(g.id);
        if (set) for (const uid of set) likerIds.add(uid);
      }
      const likedByUsernames = Array.from(likerIds)
        .map((uid) => usernameById.get(uid))
        .filter((u): u is string => Boolean(u));

      return {
        ...r,
        alreadyOnShelf:
          (r.bggId && ownedBggIds.has(r.bggId)) ||
          (r.teseraAlias && ownedAliases.has(r.teseraAlias)) ||
          false,
        likesCount: likedByUsernames.length,
        likedByUsernames,
      };
    }),
  });
}
