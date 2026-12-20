import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { scanGameRules } from "@/lib/rules-scan";

const discoverSchema = z.object({
  gameId: z.number().int().positive(),
  includeOwnedExpansions: z.boolean().default(true),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = discoverSchema.parse(await req.json());
  const game = db
    .select()
    .from(games)
    .where(and(eq(games.id, body.gameId), eq(games.ownerId, user.id)))
    .get();
  if (!game) {
    return NextResponse.json({ error: "Game not found on your shelf" }, { status: 404 });
  }

  const targets = [game];
  if (body.includeOwnedExpansions && !game.isExpansion) {
    const ownedExps = db
      .select()
      .from(games)
      .where(
        and(
          eq(games.ownerId, user.id),
          eq(games.parentGameId, game.id),
          eq(games.isOwned, true)
        )
      )
      .all();
    targets.push(...ownedExps);
  }

  let addedCount = 0;
  for (const target of targets) {
    addedCount += await scanGameRules(target.id);
  }

  return NextResponse.json({ discovered: addedCount });
}
