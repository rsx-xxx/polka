import { NextResponse } from "next/server";
import { streamGameSearch, type ImportSearchCandidate } from "@/lib/importers";
import { matchesQuery, normalizeSearch, upsertCandidates } from "@/lib/importers/candidates";
import { getCurrentUser } from "@/lib/auth";
import { proxyCover } from "@/lib/covers";
import { db } from "@/db";
import { gameLikes, games, users } from "@/db/schema";

const MAX_LOCAL = 6;

function loadCatalog() {
  return db
    .select({
      id: games.id,
      ownerId: games.ownerId,
      isOwned: games.isOwned,
      isWishlisted: games.isWishlisted,
      isExpansion: games.isExpansion,
      bggId: games.bggId,
      teseraId: games.teseraId,
      teseraAlias: games.teseraAlias,
      titleEn: games.titleEn,
      titleRu: games.titleRu,
      yearPublished: games.yearPublished,
      coverUrl: games.coverUrl,
    })
    .from(games)
    .all();
}

type CatalogRow = ReturnType<typeof loadCatalog>[number];

/** Instant matches from games this server already knows. Custom (unlinked) games stay private. */
function searchLocal(catalog: CatalogRow[], query: string): ImportSearchCandidate[] {
  const q = normalizeSearch(query);
  const rank = (c: ImportSearchCandidate) => {
    const titles = [c.titleEn, c.titleRu || ""].map(normalizeSearch);
    if (titles.includes(q)) return 0;
    return (titles.some((t) => t.startsWith(q)) ? 1 : 2) + (c.isExpansion ? 2 : 0);
  };
  const hits = catalog
    .filter((g) => (g.bggId || g.teseraAlias) && matchesQuery(g, query))
    .map(
      (g): ImportSearchCandidate => ({
        key: g.bggId ? `bgg:${g.bggId}` : `tesera:${g.teseraAlias}`,
        bggId: g.bggId ?? undefined,
        teseraId: g.teseraId ?? undefined,
        teseraAlias: g.teseraAlias ?? undefined,
        titleEn: g.titleEn,
        titleRu: g.titleRu ?? undefined,
        yearPublished: g.yearPublished ?? undefined,
        coverUrl: g.coverUrl ?? undefined,
        isExpansion: g.isExpansion,
        source: g.bggId && g.teseraAlias ? "bgg+tesera" : g.bggId ? "bgg" : "tesera",
      })
    );
  return upsertCandidates([], hits)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, MAX_LOCAL);
}

/** Adds shelf status and likes, and proxies covers so blocked CDNs do not matter. */
function createAnnotator(userId: number, catalog: CatalogRow[]) {
  const owned = catalog.filter((g) => g.ownerId === userId && g.isOwned);
  const ownedBggIds = new Set(owned.map((g) => g.bggId).filter(Boolean));
  const ownedAliases = new Set(owned.map((g) => g.teseraAlias).filter(Boolean));
  const wished = catalog.filter((g) => g.ownerId === userId && !g.isOwned && g.isWishlisted);
  const wishedBggIds = new Set(wished.map((g) => g.bggId).filter(Boolean));
  const wishedAliases = new Set(wished.map((g) => g.teseraAlias).filter(Boolean));

  const usernameById = new Map(
    db.select({ id: users.id, username: users.username }).from(users).all().map((u) => [u.id, u.username])
  );
  const catalogById = new Map(catalog.map((g) => [g.id, g]));
  const liked = db
    .select({ gameId: gameLikes.gameId, userId: gameLikes.userId })
    .from(gameLikes)
    .all()
    .map((l) => ({ game: catalogById.get(l.gameId), username: usernameById.get(l.userId) }));
  const norm = (s: string) => s.trim().toLowerCase();

  return (r: ImportSearchCandidate) => {
    const title = norm(r.titleEn || "");
    const likedByUsernames = new Set<string>();
    for (const { game, username } of liked) {
      if (!game || !username) continue;
      if (
        (r.bggId && game.bggId === r.bggId) ||
        (r.teseraAlias && game.teseraAlias === r.teseraAlias) ||
        (title && norm(game.titleEn) === title)
      ) {
        likedByUsernames.add(username);
      }
    }
    return {
      ...r,
      coverUrl: proxyCover(r.coverUrl, "thumb") ?? undefined,
      alreadyOnShelf: Boolean(
        (r.bggId && ownedBggIds.has(r.bggId)) || (r.teseraAlias && ownedAliases.has(r.teseraAlias))
      ),
      alreadyWishlisted: Boolean(
        (r.bggId && wishedBggIds.has(r.bggId)) || (r.teseraAlias && wishedAliases.has(r.teseraAlias))
      ),
      likesCount: likedByUsernames.size,
      likedByUsernames: Array.from(likedByUsernames),
    };
  };
}

/**
 * GET /api/import/search?q=<query>[&stream=1]
 * With stream=1 responds with server-sent events: each `data:` line is
 * { results, done } holding the full list known so far.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to import games" }, { status: 401 });

  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 200);
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const catalog = loadCatalog();
  const annotate = createAnnotator(user.id, catalog);
  const search = streamGameSearch(q, searchLocal(catalog, q));

  if (url.searchParams.get("stream") !== "1") {
    let results: ImportSearchCandidate[] = [];
    for await (const snapshot of search) results = snapshot;
    return NextResponse.json({ results: results.map(annotate) });
  }

  const encoder = new TextEncoder();
  let last: ImportSearchCandidate[] = [];
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const send = (done: boolean) =>
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ results: last.map(annotate), done })}\n\n`)
        );
      try {
        const next = await search.next();
        if (!next.done) {
          last = next.value;
          send(false);
          return;
        }
        send(true);
        controller.close();
      } catch (err) {
        // The client may have moved on to the next keystroke while a source was pending.
        if (!req.signal.aborted) {
          console.error("[import-search] stream failed", err);
          controller.error(err);
        }
      }
    },
    cancel() {
      void search.return(undefined);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform keeps gzip from buffering partial results.
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
