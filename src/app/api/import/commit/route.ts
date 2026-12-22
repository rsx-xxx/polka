import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, rulebooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { proxyCover } from "@/lib/covers";
import { fetchFullImportBundle } from "@/lib/importers";
import { slugify } from "@/lib/utils";

const commitSchema = z.object({
  bggId: z.number().int().positive().optional(),
  teseraAlias: z.string().trim().min(1).optional(),
  wishlist: z.boolean().optional(),
  // Sent by Android builds up to 1.6.3 instead of `wishlist`.
  isWishlisted: z.boolean().optional(),
});

function detectScoreTemplate(titleEn: string, bggId?: number): string {
  if (bggId === 237182 || /^root$/i.test(titleEn)) return "root";
  if (bggId === 336794 || bggId === 31481 || /galaxy trucker/i.test(titleEn))
    return "galaxy-trucker";
  if (bggId === 336986 || /flamecraft/i.test(titleEn)) return "flamecraft";
  return "generic";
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

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = commitSchema.parse(await req.json());
  if (!body.bggId && !body.teseraAlias) {
    return NextResponse.json({ error: "Provide bggId or teseraAlias" }, { status: 400 });
  }

  const wishlist = body.wishlist ?? body.isWishlisted ?? false;

  const bundle = await fetchFullImportBundle(body);
  if (!bundle) {
    return NextResponse.json(
      { error: "Could not resolve game metadata from BGG or Tesera" },
      { status: 404 }
    );
  }

  const normTitle = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
  const bundleTitleNorm = normTitle(bundle.titleEn);

  const ownerGames = db
    .select()
    .from(games)
    .where(eq(games.ownerId, user.id))
    .all();

  // Check if this game/expansion already exists on the user's shelf (by bggId, teseraAlias, or normalized title)
  const existing = ownerGames.find(
    (g) =>
      (bundle.bggId && g.bggId === bundle.bggId) ||
      (bundle.teseraAlias && g.teseraAlias === bundle.teseraAlias) ||
      (bundleTitleNorm && normTitle(g.titleEn) === bundleTitleNorm)
  );

  if (existing) {
    if (wishlist) {
      if (existing.isOwned) {
        return NextResponse.json({ game: existing, duplicate: true });
      }
      db.update(games)
        .set({
          isWishlisted: true,
          bggId: existing.bggId || bundle.bggId,
          teseraAlias: existing.teseraAlias || bundle.teseraAlias,
          coverUrl: existing.coverUrl || bundle.coverUrl,
        })
        .where(eq(games.id, existing.id))
        .run();
      return NextResponse.json({
        game: { ...existing, isWishlisted: true },
        wishlisted: true,
        expansionsImported: 0,
        rulebooksImported: 0,
      });
    }
    if (!existing.isOwned) {
      db.update(games)
        .set({
          isOwned: true,
          isWishlisted: false,
          bggId: existing.bggId || bundle.bggId,
          teseraAlias: existing.teseraAlias || bundle.teseraAlias,
          coverUrl: existing.coverUrl || bundle.coverUrl,
        })
        .where(eq(games.id, existing.id))
        .run();
      return NextResponse.json({
        game: { ...existing, isOwned: true, isWishlisted: false },
        markedOwned: true,
        expansionsImported: 0,
        rulebooksImported: 0,
      });
    }
    return NextResponse.json({ game: existing, duplicate: true });
  }

  // If importing an expansion directly, attach to the matching base game on the user's shelf
  // Match by parentBggId OR by title prefix (stripping edition suffixes like "(Second Edition)")
  const stripEdition = (s: string) =>
    s
      .toLowerCase()
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  let parentGameId: number | null = null;
  const baseGames = ownerGames.filter((g) => !g.isExpansion && g.isOwned);
  if (bundle.parentBggId) {
    const byBgg = baseGames.find((g) => g.bggId === bundle.parentBggId);
    if (byBgg) parentGameId = byBgg.id;
  }
  if (!parentGameId) {
    const lowerEn = stripEdition(bundle.titleEn);
    const lowerRu = stripEdition(bundle.titleRu || "");
    const prefixMatch = baseGames.find((base) => {
      const bEn = stripEdition(base.titleEn);
      const bRu = stripEdition(base.titleRu || "");
      const enStarts =
        bEn.length >= 4 &&
        (lowerEn.startsWith(`${bEn}:`) ||
          lowerEn.startsWith(`${bEn} –`) ||
          lowerEn.startsWith(`${bEn} -`));
      const ruStarts =
        bRu.length >= 4 &&
        (lowerRu.startsWith(`${bRu}:`) ||
          lowerRu.startsWith(`${bRu}.`) ||
          lowerRu.startsWith(`${bRu} –`) ||
          lowerRu.startsWith(`${bRu} -`));
      return enStarts || ruStarts;
    });
    if (prefixMatch) {
      parentGameId = prefixMatch.id;
    }
  }

  const slug = uniqueOwnerSlug(user.id, bundle.titleEn || bundle.titleRu || "game");

  const [insertedGame] = db
    .insert(games)
    .values({
      ownerId: user.id,
      bggId: bundle.bggId,
      teseraId: bundle.teseraId,
      teseraAlias: bundle.teseraAlias,
      slug,
      titleEn: bundle.titleEn,
      titleRu: bundle.titleRu,
      taglineEn: bundle.taglineEn,
      taglineRu: bundle.taglineRu,
      descEn: bundle.descEn,
      descRu: bundle.descRu,
      coverUrl: bundle.coverUrl,
      yearPublished: bundle.yearPublished,
      minPlayers: bundle.minPlayers,
      maxPlayers: bundle.maxPlayers,
      bestPlayers: bundle.bestPlayers,
      recommendedPlayers: bundle.recommendedPlayers,
      minPlayTime: bundle.minPlayTime,
      maxPlayTime: bundle.maxPlayTime,
      playTimeMin: bundle.playTimeMin,
      weight: bundle.weight,
      bggRating: bundle.bggRating,
      mechanics: bundle.mechanics,
      isExpansion: Boolean(parentGameId || bundle.isExpansion),
      isOwned: !wishlist,
      isWishlisted: wishlist,
      rulesScannedAt: new Date(),
      parentGameId,
      scoreTemplateKey: detectScoreTemplate(bundle.titleEn, bundle.bggId),
    })
    .returning()
    .all();

  // Save discovered expansions — if an expansion is already on the user's shelf as a standalone
  // game (imported before the base game), merge it under this base game instead of duplicating it.
  const insertedExpansions: Array<{
    id: number;
    titleEn: string;
    titleRu: string | null;
    coverUrl: string | null;
    yearPublished: number | null;
  }> = [];
  for (const exp of bundle.expansions) {
    const expNormEn = normTitle(exp.titleEn);
    const expNormRu = exp.titleRu ? normTitle(exp.titleRu) : "";
    const existingStandalone = ownerGames.find(
      (g) =>
        g.id !== insertedGame.id &&
        g.parentGameId === null &&
        ((exp.bggId && g.bggId === exp.bggId) ||
          (exp.teseraAlias && g.teseraAlias === exp.teseraAlias) ||
          (expNormEn && normTitle(g.titleEn) === expNormEn) ||
          (expNormRu && g.titleRu && normTitle(g.titleRu) === expNormRu))
    );

    if (existingStandalone) {
      db.update(games)
        .set({
          isExpansion: true,
          parentGameId: insertedGame.id,
          bggId: existingStandalone.bggId || exp.bggId,
          coverUrl: existingStandalone.coverUrl || exp.coverUrl,
        })
        .where(eq(games.id, existingStandalone.id))
        .run();
      continue;
    }

    const expSlug = uniqueOwnerSlug(user.id, exp.titleEn || exp.titleRu || "expansion");
    const [insertedExp] = db
      .insert(games)
      .values({
        ownerId: user.id,
        bggId: exp.bggId,
        teseraId: exp.teseraId,
        teseraAlias: exp.teseraAlias,
        slug: expSlug,
        titleEn: exp.titleEn,
        titleRu: exp.titleRu,
        coverUrl: exp.coverUrl,
        yearPublished: exp.yearPublished,
        minPlayers: exp.minPlayers || bundle.minPlayers,
        maxPlayers: exp.maxPlayers || bundle.maxPlayers,
        minPlayTime: bundle.minPlayTime,
        maxPlayTime: exp.playTimeMin || bundle.maxPlayTime,
        playTimeMin: exp.playTimeMin || bundle.playTimeMin,
        weight: exp.weight || bundle.weight,
        isExpansion: true,
        isOwned: false,
        parentGameId: insertedGame.id,
      })
      .returning({
        id: games.id,
        titleEn: games.titleEn,
        titleRu: games.titleRu,
        coverUrl: games.coverUrl,
        yearPublished: games.yearPublished,
      })
      .all();
    if (insertedExp) insertedExpansions.push(insertedExp);
  }

  // Save auto-discovered rulebooks + generated Markdown quick cards
  if (bundle.rulebooks.length > 0) {
    db.insert(rulebooks)
      .values(
        bundle.rulebooks.map((rb) => ({
          gameId: insertedGame.id,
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

  return NextResponse.json(
    {
      game: insertedGame,
      expansions: insertedExpansions.map((e) => ({
        ...e,
        coverUrl: proxyCover(e.coverUrl, "thumb"),
      })),
      expansionsImported: bundle.expansions.length,
      rulebooksImported: bundle.rulebooks.length,
    },
    { status: 201 }
  );
}
