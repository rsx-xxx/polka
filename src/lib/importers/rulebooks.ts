import { fetchTeseraGameByAlias, searchTeseraGames } from "./tesera";
import type { DiscoveredRulebook } from "./types";

function hasCyrillic(s: string): boolean {
  return /[а-яё]/i.test(s);
}

function toUltraSlug(titleEn: string): string {
  return titleEn
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function probeUltraBoardGames(titleEn: string): Promise<DiscoveredRulebook | null> {
  const slug = toUltraSlug(titleEn);
  if (!slug || slug.length < 2) return null;
  const url = `https://www.ultraboardgames.com/${slug}/game-rules.php`;
  try {
    const res = await fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      return {
        language: "en",
        category: "base",
        title: `${titleEn} — UltraBoardGames Rules`,
        urlOrPath: url,
        type: "pdf",
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function discoverGeekdoOfficialLinks(
  bggId: number,
  titleEn: string,
  isExpansion: boolean
): Promise<DiscoveredRulebook[]> {
  const found: DiscoveredRulebook[] = [];
  try {
    const res = await fetch(
      `https://api.geekdo.com/api/geekitems?objectid=${bggId}&objecttype=thing`,
      {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const item = data?.item;
      const siteUrl = String(item?.website?.url || "").trim();
      if (siteUrl && /^https?:\/\//i.test(siteUrl)) {
        found.push({
          language: "en",
          category: isExpansion ? "expansion" : "base",
          title: `${titleEn} — Official Publisher Site`,
          urlOrPath: siteUrl,
          type: "pdf",
        });
      }
      for (const wl of item?.links?.weblink || []) {
        const href = String(wl?.href || "").trim();
        const name = String(wl?.name || "").trim();
        if (!href || !/^https?:\/\//i.test(href)) continue;
        if (href.toLowerCase().endsWith(".pdf") || /rule|правил|faq|reference/i.test(name)) {
          found.push({
            language: hasCyrillic(name) ? "ru" : "en",
            category: isExpansion ? "expansion" : "base",
            title: name || `${titleEn} — Rulebook`,
            urlOrPath: href,
            type: "pdf",
          });
        }
      }
    }
  } catch {
    // ignore
  }

  // Always include direct BGG Files (Rulebooks & Player Aids) link for verified BGG items
  found.push({
    language: "en",
    category: isExpansion ? "expansion" : "base",
    title: `${titleEn} — BGG Files (Rulebooks & Aids)`,
    urlOrPath: `https://boardgamegeek.com/${isExpansion ? "boardgameexpansion" : "boardgame"}/${bggId}/files`,
    type: "pdf",
  });

  return found;
}

/**
 * Multi-source rulebook discovery across Tesera.ru (PDFs + Drive/Yandex links),
 * UltraBoardGames, Geekdo official publisher site, and BGG Files.
 */
export async function discoverRulebooksMultiSource(opts: {
  titleEn: string;
  titleRu?: string | null;
  bggId?: number | null;
  teseraAlias?: string | null;
  isExpansion?: boolean;
}): Promise<DiscoveredRulebook[]> {
  const isExp = Boolean(opts.isExpansion);
  const results: DiscoveredRulebook[] = [];

  // 1. Tesera: direct alias or title lookup
  const teseraPromise = (async () => {
    let alias = opts.teseraAlias || null;
    if (!alias) {
      const hits = await searchTeseraGames(opts.titleRu || opts.titleEn);
      alias = hits[0]?.teseraAlias || null;
    }
    if (!alias) return [];
    const detail = await fetchTeseraGameByAlias(alias);
    if (!detail) return [];
    return detail.rulebooks.map((r) => ({
      ...r,
      category: isExp ? ("expansion" as const) : r.category,
    }));
  })();

  // 2. Geekdo / BGG official links + BGG Files
  const bggPromise = opts.bggId
    ? discoverGeekdoOfficialLinks(opts.bggId, opts.titleEn, isExp)
    : Promise.resolve([]);

  // 3. UltraBoardGames (for base games)
  const ultraPromise = !isExp ? probeUltraBoardGames(opts.titleEn) : Promise.resolve(null);

  const [teseraRules, bggRules, ultraRule] = await Promise.all([
    teseraPromise,
    bggPromise,
    ultraPromise,
  ]);

  const seenUrls = new Set<string>();
  for (const rb of [...teseraRules, ...(ultraRule ? [ultraRule] : []), ...bggRules]) {
    if (!rb.urlOrPath || seenUrls.has(rb.urlOrPath)) continue;
    seenUrls.add(rb.urlOrPath);
    results.push(rb);
  }

  return results;
}
