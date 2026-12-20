import { NextResponse } from "next/server";
import { searchGamesCombined } from "@/lib/importers";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { games } from "@/db/schema";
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
  const ownedBggIds = new Set(
    db
      .select({ bggId: games.bggId })
      .from(games)
      .where(and(eq(games.ownerId, user.id), eq(games.isOwned, true)))
      .all()
      .map((g) => g.bggId)
      .filter(Boolean)
  );
  const ownedAliases = new Set(
    db
      .select({ teseraAlias: games.teseraAlias })
      .from(games)
      .where(and(eq(games.ownerId, user.id), eq(games.isOwned, true)))
      .all()
      .map((g) => g.teseraAlias)
      .filter(Boolean)
  );

  return NextResponse.json({
    results: results.map((r) => ({
      ...r,
      alreadyOnShelf:
        (r.bggId && ownedBggIds.has(r.bggId)) ||
        (r.teseraAlias && ownedAliases.has(r.teseraAlias)) ||
        false,
    })),
  });
}
