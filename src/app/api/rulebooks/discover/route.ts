import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, rulebooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { discoverRulebooksMultiSource } from "@/lib/importers/rulebooks";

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

  await Promise.all(
    targets.map(async (target) => {
      const existingUrls = new Set(
        db
          .select({ urlOrPath: rulebooks.urlOrPath })
          .from(rulebooks)
          .where(eq(rulebooks.gameId, target.id))
          .all()
          .map((r) => r.urlOrPath)
          .filter(Boolean)
      );

      const discovered = await discoverRulebooksMultiSource({
        titleEn: target.titleEn,
        titleRu: target.titleRu,
        bggId: target.bggId,
        teseraAlias: target.teseraAlias,
        isExpansion: target.isExpansion,
      });

      const toInsert = discovered.filter(
        (r) => r.urlOrPath && !existingUrls.has(r.urlOrPath)
      );
      if (toInsert.length > 0) {
        db.insert(rulebooks)
          .values(
            toInsert.map((rb) => ({
              gameId: target.id,
              language: rb.language,
              category: target.isExpansion ? "expansion" : rb.category,
              title: target.isExpansion
                ? `[${target.titleRu || target.titleEn}] ${rb.title}`
                : rb.title,
              urlOrPath: rb.urlOrPath,
              type: rb.type,
              content: rb.content,
            }))
          )
          .run();
        addedCount += toInsert.length;
      }
    })
  );

  return NextResponse.json({ discovered: addedCount });
}
