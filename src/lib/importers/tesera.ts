import { bestCoverSource } from "@/lib/covers";
import type { DiscoveredRulebook, ImportedExpansion, ImportSearchCandidate } from "./types";

function stripHtml(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&laquo;/g, "«")
    .replace(/&raquo;/g, "»")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function hasCyrillic(s: string): boolean {
  return /[а-яё]/i.test(s);
}

export interface TeseraGameDetails {
  teseraId: number;
  bggId?: number;
  alias: string;
  titleRu?: string;
  titleEn?: string;
  taglineRu?: string;
  descRu?: string;
  coverUrl?: string;
  yearPublished?: number;
  minPlayers?: number;
  maxPlayers?: number;
  recommendedPlayers: number[];
  minPlayTime?: number;
  maxPlayTime?: number;
  bggRating?: number;
  isExpansion: boolean;
  expansions: ImportedExpansion[];
  rulebooks: DiscoveredRulebook[];
}

export async function searchTeseraGames(query: string): Promise<ImportSearchCandidate[]> {
  try {
    const res = await fetch(
      `https://api.tesera.ru/search/games?query=${encodeURIComponent(query)}`,
      {
        headers: { Accept: "application/json", "User-Agent": "PolkaShelf/1.0" },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      alias?: string;
      teseraId?: number;
      title?: string;
      title2?: string;
      photoUrl?: string;
    }>;

    return items
      .filter((x) => x.alias && x.title)
      .slice(0, 10)
      .map((item) => {
        const primary = String(item.title || "").trim();
        const secondary = String(item.title2 || "").trim();
        const yearMatch = secondary.match(/\b(19\d\d|20\d\d)\b/);
        const yearPublished = yearMatch ? Number(yearMatch[1]) : undefined;
        // Tesera cuts title2 at a fixed length, so the year may be partial: "…Expansion, 202"
        const cleanSecondary = secondary
          .replace(/(?:,\s*(?:19|20)\d{0,2}|\s*(?:19\d\d|20\d\d))\s*$/, "")
          .trim();

        const isRuPrimary = hasCyrillic(primary);
        const titleRu = isRuPrimary ? primary : undefined;
        const titleEn = isRuPrimary
          ? cleanSecondary && !/^\d+$/.test(cleanSecondary)
            ? cleanSecondary
            : primary
          : primary;

        return {
          key: `tesera:${item.alias}`,
          teseraId: item.teseraId,
          teseraAlias: item.alias,
          titleEn,
          titleRu,
          yearPublished,
          coverUrl: item.photoUrl ? bestCoverSource(item.photoUrl) : undefined,
          source: "tesera" as const,
        };
      });
  } catch {
    return [];
  }
}

export async function fetchTeseraGameByAlias(alias: string): Promise<TeseraGameDetails | null> {
  try {
    const res = await fetch(`https://api.tesera.ru/games/${encodeURIComponent(alias)}`, {
      headers: { Accept: "application/json", "User-Agent": "PolkaShelf/1.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const g = data?.game;
    if (!g) return null;

    const primary = String(g.title || "").trim();
    const alt2 = String(g.title2 || "").trim();
    const alt3 = String(g.title3 || "").trim();
    const englishCandidate = [alt3, alt2, primary].find((s) => s && !hasCyrillic(s));
    const russianCandidate = [primary, alt2].find((s) => s && hasCyrillic(s));

    const recommendedPlayers: number[] = [];
    const recMin = Number(g.playersMinRecommend || 0);
    const recMax = Number(g.playersMaxRecommend || recMin);
    if (recMin >= 1 && recMax >= recMin && recMax <= 16) {
      for (let p = recMin; p <= recMax; p++) recommendedPlayers.push(p);
    }

    // Auto-extract PDF rulebooks & cheat sheets from inline `files` & `links`
    const rulebooks: DiscoveredRulebook[] = [];
    const seenUrls = new Set<string>();

    for (const f of [...(data.files || []), ...(data.links || [])]) {
      const rawUrl = String(f?.photoUrl || f?.contentUrl || "").trim();
      const title = String(f?.title || "").trim();
      const desc = String(f?.content || "").trim();
      if (!rawUrl || seenUrls.has(rawUrl)) continue;

      const lowerUrl = rawUrl.toLowerCase();
      const combined = `${title} ${desc}`.toLowerCase();
      const isPdf = lowerUrl.endsWith(".pdf");
      const isRuleLink =
        /правил|rulebook|rules|памятк|закон|reference|faq|справочник/i.test(combined) &&
        /drive\.google|disk\.yandex|dropbox|teseraru\.com|tesera\.ru|boardgamegeek\.com|1j1ju\.com/i.test(
          lowerUrl
        );
      if (!isPdf && !isRuleLink) continue;

      // Skip solo bot print-and-play decks or box inserts unless clearly rules/reference
      if (/органайзер|organizer|insert|bot project|pnp/i.test(combined) && !/правил|rule|закон/i.test(combined)) {
        continue;
      }

      seenUrls.add(rawUrl);
      const lang: "ru" | "en" =
        hasCyrillic(title) || hasCyrillic(desc) || hasCyrillic(decodeURIComponent(rawUrl))
          ? "ru"
          : "en";

      const isCheatSheet = /памятк|reference|cheat|summary|кратк|шпаргалк/i.test(combined);
      const isExpansionRule = /дополнен|expansion|riverfolk|underworld|marauder|речно|подземн|мародёр/i.test(
        combined
      );

      rulebooks.push({
        language: lang,
        category: isCheatSheet ? "cheatsheet" : isExpansionRule ? "expansion" : "base",
        title: title || (lang === "ru" ? "Правила игры (PDF)" : "Rulebook (PDF)"),
        urlOrPath: rawUrl,
        type: "pdf",
      });
    }

    // Extract related expansions
    const expansions: ImportedExpansion[] = [];
    const baseBggId = Number(g.bggId || 0);
    for (const rel of data.relateds || []) {
      const relTitle = String(rel?.title || "").trim();
      const relAlias = String(rel?.alias || "").trim();
      if (!relTitle || !relAlias || relAlias === g.alias) continue;
      const looksLikeExpansion =
        Boolean(rel.isAddition) ||
        /expansion|дополнен|речное|подземн|мародёр|clockwork|механизм|pack|набор/i.test(
          `${relTitle} ${rel.title2 || ""} ${relAlias}`
        );
      if (!looksLikeExpansion) continue;
      if (baseBggId && Number(rel.bggId) === baseBggId) continue;

      expansions.push({
        bggId: Number(rel.bggId) || undefined,
        teseraId: Number(rel.teseraId) || undefined,
        teseraAlias: relAlias,
        titleRu: hasCyrillic(relTitle) ? relTitle : undefined,
        titleEn:
          rel.title3 && !hasCyrillic(rel.title3)
            ? String(rel.title3)
            : rel.title2 && !hasCyrillic(rel.title2)
              ? String(rel.title2).replace(/,?\s*(19\d\d|20\d\d)\s*$/, "")
              : relTitle,
        coverUrl: rel.photoUrl ? bestCoverSource(String(rel.photoUrl)) : undefined,
        yearPublished: Number(rel.year) || undefined,
      });
    }

    return {
      teseraId: Number(g.teseraId),
      bggId: Number(g.bggId) || undefined,
      alias: String(g.alias),
      titleRu: russianCandidate,
      titleEn: englishCandidate,
      taglineRu: stripHtml(g.descriptionShort) || undefined,
      descRu: stripHtml(g.description || g.descriptionShort) || undefined,
      coverUrl: g.photoUrl ? bestCoverSource(String(g.photoUrl)) : undefined,
      yearPublished: Number(g.year) || undefined,
      minPlayers: Number(g.playersMin) || undefined,
      maxPlayers: Number(g.playersMax) || undefined,
      recommendedPlayers,
      minPlayTime: Number(g.playtimeMin) || undefined,
      maxPlayTime: Number(g.playtimeMax) || undefined,
      bggRating: Number(g.bggRating) || undefined,
      isExpansion: Boolean(g.isAddition),
      expansions: expansions.slice(0, 14),
      rulebooks: rulebooks.slice(0, 8),
    };
  } catch {
    return null;
  }
}
