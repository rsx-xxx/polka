import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isAllowedCoverHost, unproxyCover } from "@/lib/covers";
import { saveRemoteCover } from "@/lib/cover-store";
import { fetchBggById } from "@/lib/importers/bgg";
import { slugify } from "@/lib/utils";

const patchGameSchema = z.object({
  titleEn: z.string().trim().min(1).max(160).optional(),
  titleRu: z.string().trim().max(160).nullable().optional(),
  taglineEn: z.string().trim().max(300).nullable().optional(),
  taglineRu: z.string().trim().max(300).nullable().optional(),
  descEn: z.string().trim().max(4000).nullable().optional(),
  descRu: z.string().trim().max(4000).nullable().optional(),
  yearPublished: z.number().int().min(1800).max(2100).nullable().optional(),
  mechanics: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  isOwned: z.boolean().optional(),
  isWishlisted: z.boolean().optional(),
  isExpansion: z.boolean().optional(),
  parentGameId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(24)).max(12).optional(),
  hostNotesEn: z.string().max(1000).nullable().optional(),
  hostNotesRu: z.string().max(1000).nullable().optional(),
  minPlayers: z.number().int().min(1).max(30).optional(),
  maxPlayers: z.number().int().min(1).max(30).optional(),
  minPlayTime: z.number().int().min(5).max(1200).optional(),
  maxPlayTime: z.number().int().min(5).max(1200).optional(),
  playTimeMin: z.number().int().min(5).max(1200).optional(),
  weight: z.number().min(0).max(5).optional(),
  playCount: z.number().int().min(0).max(10000).optional(),
  scoreTemplateKey: z.string().max(40).optional(),
  bggId: z.number().int().positive().nullable().optional(),
  teseraAlias: z.string().trim().max(120).nullable().optional(),
  telegramUrl: z.string().trim().max(300).nullable().optional(),
  externalLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        url: z.string().trim().min(4).max(500),
      })
    )
    .max(12)
    .optional(),
  coverUrl: z.string().trim().max(1000).nullable().optional(),
  galleryUrls: z.array(z.string().trim().min(1).max(1000)).max(20).optional(),
  sleeves: z
    .array(
      z.object({
        widthMm: z.number().min(10).max(300),
        heightMm: z.number().min(10).max(300),
        count: z.number().int().min(1).max(10000),
        note: z.string().trim().max(120).nullable().optional(),
      })
    )
    .max(20)
    .optional(),
  syncBggId: z.number().int().positive().optional(),
});

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, " ")
    .trim();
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

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const gameId = Number(id);
  if (!Number.isInteger(gameId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const existing = db
    .select()
    .from(games)
    .where(eq(games.id, gameId))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  const { syncBggId, ...patch } = patchGameSchema.parse(await req.json());
  const isPlayCountOnly =
    syncBggId === undefined &&
    Object.keys(patch).length === 1 &&
    patch.playCount !== undefined;

  if (existing.ownerId !== user.id && !isPlayCountOnly) {
    return NextResponse.json({ error: "Game not found on your shelf" }, { status: 404 });
  }

  // Other sites' images are copied here: browsers block them, and shops drop old product photos
  if (patch.coverUrl) {
    const url = unproxyCover(patch.coverUrl);
    const host = URL.canParse(url) ? new URL(url).hostname : "";
    patch.coverUrl =
      url === existing.coverUrl || url.startsWith("/api/covers/") || isAllowedCoverHost(host)
        ? url
        : await saveRemoteCover(url, gameId);
    if (!patch.coverUrl) {
      return NextResponse.json(
        { error: "Could not load an image from that link. Use a direct https link to the picture." },
        { status: 400 }
      );
    }
  }

  // Validate parentGameId belongs to the same owner and isn't self
  if (patch.parentGameId !== undefined && patch.parentGameId !== null) {
    if (patch.parentGameId === gameId) {
      return NextResponse.json({ error: "Cannot nest a game inside itself" }, { status: 400 });
    }
    const parent = db
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.id, patch.parentGameId), eq(games.ownerId, user.id)))
      .get();
    if (!parent) {
      return NextResponse.json({ error: "Parent game not found" }, { status: 404 });
    }
  }

  // Optional 1-click BGG ID link + expansion sync for games whose Tesera entry lacked bggId
  let syncedExpansions = 0;
  if (syncBggId) {
    const bgg = await fetchBggById(syncBggId);
    if (!bgg) {
      return NextResponse.json({ error: "Could not fetch BGG game" }, { status: 404 });
    }
    db.update(games)
      .set({
        bggId: bgg.bggId,
        coverUrl: existing.coverUrl || bgg.coverUrl,
        minPlayers: bgg.minPlayers || existing.minPlayers,
        maxPlayers: bgg.maxPlayers || existing.maxPlayers,
        bestPlayers: bgg.bestPlayers.length ? bgg.bestPlayers : existing.bestPlayers,
        recommendedPlayers: bgg.recommendedPlayers.length
          ? bgg.recommendedPlayers
          : existing.recommendedPlayers,
        minPlayTime: bgg.minPlayTime || existing.minPlayTime,
        maxPlayTime: bgg.maxPlayTime || existing.maxPlayTime,
        playTimeMin: bgg.maxPlayTime || existing.playTimeMin,
        weight: bgg.weight || existing.weight,
        bggRating: bgg.bggRating || existing.bggRating,
        mechanics: bgg.mechanics.length ? bgg.mechanics : existing.mechanics,
      })
      .where(eq(games.id, gameId))
      .run();

    const existingChildren = db
      .select({
        id: games.id,
        bggId: games.bggId,
        titleEn: games.titleEn,
        coverUrl: games.coverUrl,
      })
      .from(games)
      .where(and(eq(games.ownerId, user.id), eq(games.parentGameId, gameId)))
      .all();
    const byBgg = new Map(
      existingChildren.filter((c) => c.bggId).map((c) => [c.bggId!, c])
    );
    const byTitle = new Map(
      existingChildren.map((c) => [normalizeTitleKey(c.titleEn), c])
    );

    for (const exp of bgg.expansions) {
      const tKey = normalizeTitleKey(exp.titleEn);
      const match = (exp.bggId ? byBgg.get(exp.bggId) : undefined) || byTitle.get(tKey);
      if (match) {
        // Backfill missing coverUrl or bggId on existing child expansion
        if ((!match.coverUrl && exp.coverUrl) || (!match.bggId && exp.bggId)) {
          db.update(games)
            .set({
              coverUrl: match.coverUrl || exp.coverUrl || null,
              bggId: match.bggId || exp.bggId || null,
            })
            .where(eq(games.id, match.id))
            .run();
        }
        continue;
      }

      const [inserted] = db
        .insert(games)
        .values({
          ownerId: user.id,
          bggId: exp.bggId,
          slug: uniqueOwnerSlug(user.id, exp.titleEn),
          titleEn: exp.titleEn,
          coverUrl: exp.coverUrl || null,
          yearPublished: exp.yearPublished,
          minPlayers: existing.minPlayers,
          maxPlayers: existing.maxPlayers,
          minPlayTime: existing.minPlayTime,
          maxPlayTime: existing.maxPlayTime,
          playTimeMin: existing.playTimeMin,
          weight: exp.weight || existing.weight,
          isExpansion: true,
          isOwned: false,
          parentGameId: gameId,
        })
        .returning()
        .all();
      if (inserted.bggId) byBgg.set(inserted.bggId, inserted);
      byTitle.set(tKey, inserted);
      syncedExpansions++;
    }
  }

  let updated = existing;
  if (Object.keys(patch).length > 0) {
    const finalPatch = { ...patch };
    if (finalPatch.isOwned === true && finalPatch.isWishlisted === undefined) {
      finalPatch.isWishlisted = false;
    }
    if (
      (finalPatch.minPlayTime !== undefined || finalPatch.maxPlayTime !== undefined) &&
      finalPatch.playTimeMin === undefined
    ) {
      const nextMin = finalPatch.minPlayTime ?? existing.minPlayTime;
      const nextMax = finalPatch.maxPlayTime ?? existing.maxPlayTime;
      finalPatch.playTimeMin = Math.round((nextMin + nextMax) / 2);
    }
    const [row] = db
      .update(games)
      .set({ ...finalPatch, ...(finalPatch.galleryUrls ? { galleryInitialized: true } : {}) })
      .where(eq(games.id, gameId))
      .returning()
      .all();
    updated = row;

    // When owner edits minPlayers on a base game, propagate to child expansions that still
    // had the old base minPlayers so computeEffectivePlayers doesn't clamp it back down.
    if (finalPatch.minPlayers !== undefined && !existing.isExpansion) {
      db.update(games)
        .set({ minPlayers: finalPatch.minPlayers })
        .where(
          and(
            eq(games.parentGameId, gameId),
            eq(games.minPlayers, existing.minPlayers)
          )
        )
        .run();
    }

    // Share expansion player capacity edits across all libraries for matching expansions
    if (
      existing.isExpansion &&
      (finalPatch.minPlayers !== undefined || finalPatch.maxPlayers !== undefined)
    ) {
      const expTitleKey = normalizeTitleKey(existing.titleEn);
      const otherExpansions = db
        .select({
          id: games.id,
          bggId: games.bggId,
          teseraAlias: games.teseraAlias,
          titleEn: games.titleEn,
        })
        .from(games)
        .where(eq(games.isExpansion, true))
        .all();

      const capUpdate: { minPlayers?: number; maxPlayers?: number } = {};
      if (finalPatch.minPlayers !== undefined) capUpdate.minPlayers = finalPatch.minPlayers;
      if (finalPatch.maxPlayers !== undefined) capUpdate.maxPlayers = finalPatch.maxPlayers;

      for (const other of otherExpansions) {
        if (other.id === gameId) continue;
        const matches =
          (existing.bggId && other.bggId === existing.bggId) ||
          (existing.teseraAlias && other.teseraAlias === existing.teseraAlias) ||
          (expTitleKey && normalizeTitleKey(other.titleEn) === expTitleKey);
        if (matches) {
          db.update(games).set(capUpdate).where(eq(games.id, other.id)).run();
        }
      }
    }
  } else {
    updated = db.select().from(games).where(eq(games.id, gameId)).get() || existing;
  }

  return NextResponse.json({ game: updated, syncedExpansions });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const gameId = Number(id);
  const existing = db
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.ownerId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  db.delete(games).where(eq(games.id, gameId)).run();
  return NextResponse.json({ deleted: true });
}
