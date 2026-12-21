import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fetchBggCollection } from "@/lib/importers/bgg";
import { slugify } from "@/lib/utils";

const syncSchema = z.object({
  bggUsername: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9._-]+$/i, "Invalid BGG username"),
});

function uniqueOwnerSlug(ownerId: number, desired: string): string {
  const base = slugify(desired) || "game";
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

  let body: z.infer<typeof syncSchema>;
  try {
    body = syncSchema.parse(await req.json());
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.issues[0]?.message || "Invalid input" }, { status: 400 });
    }
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  db.update(users)
    .set({ bggUsername: body.bggUsername })
    .where(eq(users.id, user.id))
    .run();

  let entries;
  try {
    entries = await fetchBggCollection(body.bggUsername);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not fetch BGG collection" },
      { status: 502 }
    );
  }

  const existing = db
    .select({ id: games.id, bggId: games.bggId, titleEn: games.titleEn })
    .from(games)
    .where(eq(games.ownerId, user.id))
    .all();

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
  const seenBgg = new Set(existing.map((g) => g.bggId).filter((id): id is number => Boolean(id)));
  const seenTitles = new Set(existing.map((g) => norm(g.titleEn)));

  let imported = 0;
  let skipped = 0;

  for (const item of entries) {
    const titleKey = norm(item.titleEn);
    if (seenBgg.has(item.bggId) || (titleKey && seenTitles.has(titleKey))) {
      skipped++;
      continue;
    }

    const slug = uniqueOwnerSlug(user.id, item.titleEn);
    db.insert(games)
      .values({
        ownerId: user.id,
        bggId: item.bggId,
        slug,
        titleEn: item.titleEn,
        coverUrl: item.coverUrl || null,
        yearPublished: item.yearPublished ?? null,
        minPlayers: item.minPlayers,
        maxPlayers: item.maxPlayers,
        minPlayTime: item.minPlayTime,
        maxPlayTime: item.maxPlayTime,
        playTimeMin: Math.round((item.minPlayTime + item.maxPlayTime) / 2),
        weight: 0,
        bggRating: item.bggRating ?? null,
        isExpansion: item.isExpansion,
        isOwned: item.isOwned,
        isWishlisted: item.isWishlisted,
        playCount: item.playCount,
      })
      .run();

    seenBgg.add(item.bggId);
    if (titleKey) seenTitles.add(titleKey);
    imported++;
  }

  return NextResponse.json({
    ok: true,
    bggUsername: body.bggUsername,
    total: entries.length,
    imported,
    skipped,
  });
}
