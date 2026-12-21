import { asc, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { games, rulebooks } from "@/db/schema";
import { discoverRulebooksMultiSource } from "@/lib/importers/rulebooks";

// Re-scan games whose last discovery is older than this, so new sources/PDFs get picked up.
const RESCAN_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Runs rulebook and player-aid discovery for one game and stores only new URLs.
 * Idempotent: already-stored URLs are skipped. Returns the number of rows inserted.
 */
export async function scanGameRules(gameId: number): Promise<number> {
  const target = db.select().from(games).where(eq(games.id, gameId)).get();
  if (!target) return 0;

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

  const toInsert = discovered.filter((r) => r.urlOrPath && !existingUrls.has(r.urlOrPath));
  if (toInsert.length > 0) {
    db.insert(rulebooks)
      .values(
        toInsert.map((rb) => ({
          gameId: target.id,
          language: rb.language,
          category: target.isExpansion ? "expansion" : rb.category,
          title: target.isExpansion
            ? `[${target.titleEn || target.titleRu}] ${rb.title}`
            : rb.title,
          urlOrPath: rb.urlOrPath,
          type: rb.type,
          content: rb.content,
        }))
      )
      .run();
  }

  db.update(games).set({ rulesScannedAt: new Date() }).where(eq(games.id, target.id)).run();
  return toInsert.length;
}

let batchRunning = false;

/**
 * Scans up to `limit` games that were never scanned or whose scan is stale.
 * Runs one batch at a time; failures are logged and the game is marked scanned so it
 * is retried on the next stale cycle instead of in a hot loop.
 */
export async function runRulesScanBatch(limit = 3): Promise<number> {
  if (batchRunning) return 0;
  batchRunning = true;
  try {
    const cutoff = new Date(Date.now() - RESCAN_AFTER_MS);
    const due = db
      .select({ id: games.id })
      .from(games)
      .where(or(isNull(games.rulesScannedAt), lt(games.rulesScannedAt, cutoff)))
      .orderBy(asc(games.rulesScannedAt))
      .limit(limit)
      .all();

    let scanned = 0;
    for (const game of due) {
      try {
        await scanGameRules(game.id);
        scanned++;
      } catch (err) {
        console.error(`[rules-scan] game ${game.id} failed`, err);
        db.update(games).set({ rulesScannedAt: new Date() }).where(eq(games.id, game.id)).run();
      }
    }
    return scanned;
  } finally {
    batchRunning = false;
  }
}
