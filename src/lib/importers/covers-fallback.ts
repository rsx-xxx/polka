import { isPlaceholderCover } from "@/lib/covers";
import { fetchBggById } from "./bgg";
import { searchTeseraGames } from "./tesera";

/** Board game shops with a public product search (Shopify's predictive search endpoint). */
const SHOPS = [
  "frogames.it",
  "www.zatu.com",
  "www.boardgamebliss.com",
  "store.asmodee.com",
  "www.tabletopmerchant.com",
  "www.zulusgames.com",
  "www.lvlupgames.ca",
];

// Words shops add to or drop from a title without it becoming another product
const FILLER = new Set([
  "a", "an", "and", "the", "of", "board", "card", "game", "expansion", "retail", "version", "edition",
  "standard", "english", "en", "и", "настольная", "игра", "дополнение",
]);

function words(title: string): string[] {
  return title.toLowerCase().replace(/ё/g, "е").replace(/['’]/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** True when both titles name the same product: same words in any order, ignoring filler. */
export function isSameTitle(wanted: string, found: string, isExpansion: boolean): boolean {
  const significant = (t: string) => [...new Set(words(t).filter((w) => !FILLER.has(w)))].sort().join(" ");
  const want = significant(wanted);
  if (!want || want !== significant(found)) return false;
  const saysExpansion = (t: string) => words(t).some((w) => w === "expansion" || w === "дополнение");
  return isExpansion || saysExpansion(wanted) || !saysExpansion(found);
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; PolkaShelf/1.0)" },
      signal: AbortSignal.timeout(6000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function shopCovers(title: string, isExpansion: boolean): Promise<string[]> {
  const query = encodeURIComponent(words(title).filter((w) => !FILLER.has(w)).join(" "));
  const found = await Promise.all(
    SHOPS.map(async (shop) => {
      const data = await getJson<{
        resources?: { results?: { products?: Array<{ title?: string; image?: string | null }> } };
      }>(`https://${shop}/search/suggest.json?q=${query}&resources[type]=product&resources[limit]=6`);
      const hit = data?.resources?.results?.products?.find(
        (p) => p.image && p.title && isSameTitle(title, p.title, isExpansion)
      );
      if (!hit?.image) return null;
      const url = new URL(hit.image, `https://${shop}`);
      url.searchParams.set("width", "1200");
      return url.toString();
    })
  );
  return found.filter((u): u is string => Boolean(u));
}

async function wikipediaCover(title: string, lang: "en" | "ru", isExpansion: boolean): Promise<string | null> {
  for (const page of [`${title} (board game)`, title]) {
    const data = await getJson<{
      title?: string;
      type?: string;
      description?: string;
      extract?: string;
      originalimage?: { source?: string };
    }>(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page.replace(/\s+/g, "_"))}`);
    if (!data?.originalimage?.source || data.type === "disambiguation") continue;
    // The plain title often belongs to a film, place or legend
    const about = `${data.description ?? ""} ${data.extract ?? ""}`;
    if (!/board game|card game|tabletop|настольн|карточн/i.test(about)) continue;
    if (isSameTitle(title, data.title ?? "", isExpansion)) return data.originalimage.source;
  }
  return null;
}

/** Possible covers for a game without one, most reliable source first. */
export async function* findCovers(game: {
  bggId: number | null;
  titleEn: string;
  titleRu: string | null;
  isExpansion: boolean;
}): AsyncGenerator<string> {
  if (game.bggId) {
    const bgg = await fetchBggById(game.bggId).catch(() => null);
    if (bgg?.coverUrl && !isPlaceholderCover(bgg.coverUrl)) yield bgg.coverUrl;
  }

  const titles = [...new Set([game.titleEn, game.titleRu].filter((t): t is string => Boolean(t)))];
  for (const title of titles) {
    const hit = (await searchTeseraGames(title)).find(
      (h) =>
        !isPlaceholderCover(h.coverUrl) &&
        [h.titleEn, h.titleRu].some((t) => t && isSameTitle(title, t, game.isExpansion))
    );
    if (hit?.coverUrl) yield hit.coverUrl;
  }

  for (const title of titles) yield* await shopCovers(title, game.isExpansion);

  for (const title of titles) {
    const cover = await wikipediaCover(title, /[а-я]/i.test(title) ? "ru" : "en", game.isExpansion);
    if (cover) yield cover;
  }
}
