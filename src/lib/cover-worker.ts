import { and, eq, inArray, isNull, like, or } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { BGG_NO_IMAGE, isAllowedCoverHost } from "@/lib/covers";
import { saveRemoteCover } from "@/lib/cover-store";
import { findCovers } from "@/lib/importers/covers-fallback";

const TICK_MS = 15_000;
const RETRY_MS = 7 * 24 * 60 * 60 * 1000;

const lastTried = new Map<string, number>();
let started = false;
let running = false;

const missingCover = () =>
  or(isNull(games.coverUrl), eq(games.coverUrl, ""), like(games.coverUrl, `%${BGG_NO_IMAGE}%`));

/** Finds a cover for one title that has none, on every shelf that has it. Returns the title it tried. */
export async function fillNextMissingCover(): Promise<string | null> {
  const next = db
    .select()
    .from(games)
    .where(missingCover())
    .all()
    .find((g) => Date.now() - (lastTried.get(g.titleEn) ?? 0) > RETRY_MS);
  if (!next) return null;
  lastTried.set(next.titleEn, Date.now());

  for await (const url of findCovers(next)) {
    const cover = isAllowedCoverHost(new URL(url).hostname) ? url : await saveRemoteCover(url, next.id);
    if (!cover) continue;
    const ids = db
      .select({ id: games.id })
      .from(games)
      .where(
        and(
          missingCover(),
          eq(games.isExpansion, next.isExpansion),
          next.bggId
            ? or(eq(games.id, next.id), eq(games.bggId, next.bggId))
            : or(eq(games.id, next.id), eq(games.titleEn, next.titleEn))
        )
      )
      .all()
      .map((g) => g.id);
    // Checked again here: the owner may have set a cover while the search was running
    db.update(games).set({ coverUrl: cover }).where(inArray(games.id, ids)).run();
    console.log(`[cover-worker] ${next.titleEn}: ${new URL(url).hostname}`);
    break;
  }
  return next.titleEn;
}

export function startCoverWorker(): void {
  if (started) return;
  started = true;
  setInterval(() => {
    if (running) return;
    running = true;
    fillNextMissingCover()
      .catch((err) => console.error("[cover-worker] failed", err))
      .finally(() => {
        running = false;
      });
  }, TICK_MS).unref();
}
