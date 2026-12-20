import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, rulebooks } from "@/db/schema";
import { scanGameRules } from "@/lib/rules-scan";
import { getCurrentUser } from "@/lib/auth";
import { slugify } from "@/lib/utils";

const cloneSchema = z.object({
  wishlist: z.boolean().optional(),
});

function normTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
}

function uniqueOwnerSlug(ownerId: number, desired: string): string {
  const base = slugify(desired);
  let candidate = base;
  let suffix = 2;
  while (
    db
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.ownerId, ownerId), eq(games.slug, candidate)))
      .get()
  ) {
    candidate = `${base}-${suffix++}`;
  }
  return candidate;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const sourceId = Number(id);
  if (!Number.isInteger(sourceId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const body = cloneSchema.parse(await req.json().catch(() => ({})));
  const asWishlist = Boolean(body.wishlist);

  const source = db.select().from(games).where(eq(games.id, sourceId)).get();
  if (!source) {
    return NextResponse.json({ error: "Source game not found" }, { status: 404 });
  }

  const myGames = db
    .select()
    .from(games)
    .where(eq(games.ownerId, user.id))
    .all();

  const srcTitle = normTitle(source.titleEn);
  const existing = myGames.find(
    (g) =>
      (source.bggId && g.bggId === source.bggId) ||
      (source.teseraAlias && g.teseraAlias === source.teseraAlias) ||
      (srcTitle && normTitle(g.titleEn) === srcTitle)
  );

  if (existing) {
    if (!asWishlist && !existing.isOwned) {
      db.update(games)
        .set({ isOwned: true, isWishlisted: false })
        .where(eq(games.id, existing.id))
        .run();
      return NextResponse.json({
        game: { ...existing, isOwned: true, isWishlisted: false },
        movedToShelf: true,
      });
    }
    if (asWishlist && !existing.isOwned && !existing.isWishlisted) {
      db.update(games)
        .set({ isWishlisted: true })
        .where(eq(games.id, existing.id))
        .run();
      return NextResponse.json({
        game: { ...existing, isWishlisted: true },
        wishlisted: true,
      });
    }
    return NextResponse.json({ game: existing, duplicate: true });
  }

  const slug = uniqueOwnerSlug(user.id, source.titleEn || source.titleRu || "game");
  const [created] = db
    .insert(games)
    .values({
      ownerId: user.id,
      bggId: source.bggId,
      teseraId: source.teseraId,
      teseraAlias: source.teseraAlias,
      slug,
      titleEn: source.titleEn,
      titleRu: source.titleRu,
      taglineEn: source.taglineEn,
      taglineRu: source.taglineRu,
      descEn: source.descEn,
      descRu: source.descRu,
      coverUrl: source.coverUrl,
      yearPublished: source.yearPublished,
      minPlayers: source.minPlayers,
      maxPlayers: source.maxPlayers,
      bestPlayers: source.bestPlayers,
      recommendedPlayers: source.recommendedPlayers,
      minPlayTime: source.minPlayTime,
      maxPlayTime: source.maxPlayTime,
      playTimeMin: source.playTimeMin,
      weight: source.weight,
      bggRating: source.bggRating,
      mechanics: source.mechanics,
      tags: [],
      isExpansion: source.isExpansion,
      isOwned: !asWishlist,
      isWishlisted: asWishlist,
      parentGameId: null,
      scoreTemplateKey: source.scoreTemplateKey,
    })
    .returning()
    .all();

  // Copy rulebooks so the user immediately gets working rules too
  const sourceRules = db
    .select()
    .from(rulebooks)
    .where(eq(rulebooks.gameId, source.id))
    .all();
  if (sourceRules.length > 0) {
    db.insert(rulebooks)
      .values(
        sourceRules.map((rb) => ({
          gameId: created.id,
          language: rb.language,
          category: rb.category,
          title: rb.title,
          urlOrPath: rb.urlOrPath,
          type: rb.type,
          content: rb.content,
        }))
      )
      .run();
  }

  // Fill in any rules the source did not have (fire-and-forget; duplicates are skipped)
  scanGameRules(created.id).catch((err) => console.error("[clone] rules scan failed", err));

  return NextResponse.json({ game: created }, { status: 201 });
}
