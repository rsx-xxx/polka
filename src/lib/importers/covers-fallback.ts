import { searchTeseraGames } from "./tesera";

const PLACEHOLDER_RE = /pic1657689|no[_-]?image|placeholder/i;

export function isPlaceholderCover(url: string | null | undefined): boolean {
  if (!url) return true;
  return PLACEHOLDER_RE.test(url);
}

function normTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
}

async function fetchWikipediaCover(title: string, lang: "en" | "ru"): Promise<string | null> {
  const clean = title.trim();
  if (!clean) return null;
  const candidates = [`${clean} (board game)`, clean];
  for (const candidate of candidates) {
    try {
      const res = await fetch(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(candidate.replace(/\s+/g, "_"))}`,
        {
          headers: { Accept: "application/json", "User-Agent": "PolkaShelf/1.0 (+self-hosted)" },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        type?: string;
        originalimage?: { source?: string };
        thumbnail?: { source?: string };
      };
      if (data.type === "disambiguation") continue;
      const img = data.originalimage?.source || data.thumbnail?.source;
      if (img && img.startsWith("https://") && !isPlaceholderCover(img)) {
        return img;
      }
    } catch {
      // Ignore network/timeout errors and try next candidate
    }
  }
  return null;
}

/**
 * Fallback cover lookup for games/expansions whose primary BGG cover is missing or a placeholder.
 * Uses legitimate public sources: Tesera catalog first, then Wikipedia/Wikimedia Commons.
 */
export async function findFallbackCover(
  titleEn: string,
  titleRu?: string | null
): Promise<string | null> {
  const wantEn = normTitle(titleEn);
  const wantRu = titleRu ? normTitle(titleRu) : "";

  try {
    const teseraHits = await searchTeseraGames(titleRu || titleEn);
    const match = teseraHits.find((h) => {
      if (!h.coverUrl || isPlaceholderCover(h.coverUrl)) return false;
      const hEn = normTitle(h.titleEn || "");
      const hRu = normTitle(h.titleRu || "");
      return (
        (wantEn && (hEn === wantEn || hEn.includes(wantEn) || wantEn.includes(hEn))) ||
        (wantRu && (hRu === wantRu || hRu.includes(wantRu) || wantRu.includes(hRu)))
      );
    });
    if (match?.coverUrl) return match.coverUrl;
  } catch {
    // Non-fatal
  }

  const enWiki = await fetchWikipediaCover(titleEn, "en");
  if (enWiki) return enWiki;

  if (titleRu) {
    const ruWiki = await fetchWikipediaCover(titleRu, "ru");
    if (ruWiki) return ruWiki;
  }

  return null;
}
