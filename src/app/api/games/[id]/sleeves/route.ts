import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fetchBggCardSleeves, type SleeveSpec } from "@/lib/sleeves";

export const dynamic = "force-dynamic";

/**
 * GET /api/games/[id]/sleeves
 * Returns card sleeve specs for the base game and all its expansions.
 * Automatically fetches & caches from BGG's cardsetsbygame API for any item
 * that has a bggId and no cached sleeves yet (or when ?refresh=1 by owner).
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const gameId = Number(id);
  if (!Number.isInteger(gameId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const base = db.select().from(games).where(eq(games.id, gameId)).get();
  if (!base) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const forceRefresh = url.searchParams.get("refresh") === "1";
  let allowRefresh = false;
  if (forceRefresh) {
    const user = await getCurrentUser();
    allowRefresh = Boolean(user && (user.id === base.ownerId || user.isAdmin));
  }

  const expansions = db
    .select()
    .from(games)
    .where(eq(games.parentGameId, base.id))
    .all()
    .filter((e) => e.isOwned);

  const resolveForRow = async (row: typeof base): Promise<SleeveSpec[]> => {
    const existing = Array.isArray(row.sleeves) ? row.sleeves : [];
    if (existing.length > 0 && !allowRefresh) {
      return existing;
    }
    if (!row.bggId) {
      return existing;
    }
    const fetched = await fetchBggCardSleeves(row.bggId);
    if (fetched.length > 0) {
      db.update(games)
        .set({ sleeves: fetched })
        .where(eq(games.id, row.id))
        .run();
      return fetched;
    }
    return existing;
  };

  const [baseSleeves, expansionEntries] = await Promise.all([
    resolveForRow(base),
    Promise.all(
      expansions.map(async (exp) => ({
        id: exp.id,
        sleeves: await resolveForRow(exp),
      }))
    ),
  ]);

  const byGameId: Record<number, SleeveSpec[]> = {
    [base.id]: baseSleeves,
  };
  for (const entry of expansionEntries) {
    byGameId[entry.id] = entry.sleeves;
  }

  return NextResponse.json({
    gameId: base.id,
    sleeves: baseSleeves,
    byGameId,
  });
}
