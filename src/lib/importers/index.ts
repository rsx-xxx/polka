import { fetchBggById, searchBggXml } from "./bgg";
import { fetchTeseraGameByAlias, searchTeseraGames } from "./tesera";
import type {
  DiscoveredRulebook,
  ImportedExpansion,
  ImportedGameBundle,
  ImportSearchCandidate,
} from "./types";

export * from "./types";
export { parseBggXmlThing } from "./bgg";

function extractDirectBggId(input: string): number | null {
  const trimmed = input.trim();
  if (/^\d{2,8}$/.test(trimmed)) return Number(trimmed);
  const urlMatch = trimmed.match(/boardgamegeek\.com\/boardgame(?:expansion)?\/(\d+)/i);
  return urlMatch ? Number(urlMatch[1]) : null;
}

function extractTeseraAlias(input: string): string | null {
  const m = input.trim().match(/tesera(?:ru\.com|\.ru)\/game\/([a-z0-9_-]+)/i);
  return m ? m[1] : null;
}

export async function searchGamesCombined(rawQuery: string): Promise<ImportSearchCandidate[]> {
  const query = rawQuery.trim();
  if (!query) return [];

  // 1. Direct BGG ID or URL pasted into Cmd+K
  const directBggId = extractDirectBggId(query);
  if (directBggId) {
    const bgg = await fetchBggById(directBggId);
    if (bgg) {
      const teseraCandidates = await searchTeseraGames(bgg.titleEn);
      const matchedTesera = teseraCandidates[0];
      return [
        {
          key: `bgg:${bgg.bggId}`,
          bggId: bgg.bggId,
          teseraId: matchedTesera?.teseraId,
          teseraAlias: matchedTesera?.teseraAlias,
          titleEn: bgg.titleEn,
          titleRu: matchedTesera?.titleRu,
          yearPublished: bgg.yearPublished,
          coverUrl: bgg.coverUrl || matchedTesera?.coverUrl,
          source: matchedTesera ? "bgg+tesera" : "bgg",
        },
      ];
    }
  }

  // 2. Direct Tesera URL pasted into Cmd+K
  const directAlias = extractTeseraAlias(query);
  if (directAlias) {
    const tes = await fetchTeseraGameByAlias(directAlias);
    if (tes) {
      return [
        {
          key: `tesera:${tes.alias}`,
          bggId: tes.bggId,
          teseraId: tes.teseraId,
          teseraAlias: tes.alias,
          titleEn: tes.titleEn || tes.titleRu || tes.alias,
          titleRu: tes.titleRu,
          yearPublished: tes.yearPublished,
          coverUrl: tes.coverUrl,
          isExpansion: tes.isExpansion,
          source: tes.bggId ? "bgg+tesera" : "tesera",
        },
      ];
    }
  }

  // 3. Parallel search across Tesera + BGG XML API2 (if token present)
  const [teseraHits, bggHits] = await Promise.all([
    searchTeseraGames(query),
    searchBggXml(query),
  ]);

  // Enrich top 4 Tesera hits in parallel to surface exact bggId & English title immediately
  const topEnriched = await Promise.all(
    teseraHits.slice(0, 5).map(async (cand) => {
      if (!cand.teseraAlias) return cand;
      const detail = await fetchTeseraGameByAlias(cand.teseraAlias);
      if (!detail) return cand;
      return {
        ...cand,
        bggId: detail.bggId,
        titleEn: detail.titleEn || cand.titleEn,
        titleRu: detail.titleRu || cand.titleRu,
        yearPublished: detail.yearPublished || cand.yearPublished,
        coverUrl: detail.coverUrl || cand.coverUrl,
        isExpansion: detail.isExpansion,
        source: detail.bggId ? ("bgg+tesera" as const) : ("tesera" as const),
      };
    })
  );

  const merged: ImportSearchCandidate[] = [...topEnriched, ...teseraHits.slice(5)];
  const seenBgg = new Set(merged.map((m) => m.bggId).filter(Boolean));

  for (const b of bggHits) {
    if (!seenBgg.has(b.bggId)) {
      merged.push({
        key: `bgg:${b.bggId}`,
        bggId: b.bggId,
        titleEn: b.titleEn,
        yearPublished: b.yearPublished,
        source: "bgg",
      });
    }
  }

  return merged.slice(0, 10);
}

export async function fetchFullImportBundle(opts: {
  bggId?: number;
  teseraAlias?: string;
}): Promise<ImportedGameBundle | null> {
  let tesera = opts.teseraAlias ? await fetchTeseraGameByAlias(opts.teseraAlias) : null;
  const resolvedBggId = opts.bggId || tesera?.bggId;
  const bgg = resolvedBggId ? await fetchBggById(resolvedBggId) : null;

  // If user imported via BGG ID only, try cross-referencing Tesera by title to pull RU localization + RU PDFs
  if (!tesera && bgg?.titleEn) {
    const candidates = await searchTeseraGames(bgg.titleEn);
    for (const c of candidates.slice(0, 3)) {
      if (!c.teseraAlias) continue;
      const d = await fetchTeseraGameByAlias(c.teseraAlias);
      if (d && (d.bggId === bgg.bggId || !d.bggId)) {
        tesera = d;
        break;
      }
    }
  }

  if (!bgg && !tesera) return null;

  const minPlayers = bgg?.minPlayers || tesera?.minPlayers || 1;
  const maxPlayers = Math.max(minPlayers, bgg?.maxPlayers || tesera?.maxPlayers || 4);
  const minPlayTime = bgg?.minPlayTime || tesera?.minPlayTime || 30;
  const maxPlayTime = Math.max(minPlayTime, bgg?.maxPlayTime || tesera?.maxPlayTime || minPlayTime);

  // Merge expansions by bggId or normalized title
  const expansionMap = new Map<string, ImportedExpansion>();
  for (const exp of bgg?.expansions || []) {
    const key = exp.bggId ? `bgg:${exp.bggId}` : exp.titleEn.toLowerCase();
    expansionMap.set(key, { ...exp });
  }
  for (const exp of tesera?.expansions || []) {
    const key = exp.bggId ? `bgg:${exp.bggId}` : exp.titleEn.toLowerCase();
    const prev = expansionMap.get(key);
    if (prev) {
      expansionMap.set(key, {
        ...prev,
        teseraId: exp.teseraId ?? prev.teseraId,
        teseraAlias: exp.teseraAlias ?? prev.teseraAlias,
        titleRu: exp.titleRu ?? prev.titleRu,
        coverUrl: prev.coverUrl ?? exp.coverUrl,
      });
    } else {
      expansionMap.set(key, exp);
    }
  }

  // Merge discovered rulebooks + synthesize clean bilingual Quick Overview Markdown if missing
  const rulebooks: DiscoveredRulebook[] = [
    ...(tesera?.rulebooks || []),
    ...(bgg?.rulebooks || []),
  ];

  const titleEn = bgg?.titleEn || tesera?.titleEn || tesera?.titleRu || "Untitled Game";
  const titleRu = tesera?.titleRu;

  if (!rulebooks.some((r) => r.language === "en" && r.type === "markdown")) {
    rulebooks.push({
      language: "en",
      category: "cheatsheet",
      title: `${titleEn} — Table Specs & Overview`,
      type: "markdown",
      content: `# ${titleEn}

- **Players:** ${minPlayers}–${maxPlayers}${bgg?.bestPlayers?.length ? ` (Best at ${bgg.bestPlayers.join(", ")})` : ""}
- **Play Time:** ${minPlayTime === maxPlayTime ? `${maxPlayTime}` : `${minPlayTime}–${maxPlayTime}`} min
- **Complexity Weight:** ${bgg?.weight ? `${bgg.weight.toFixed(2)} / 5` : "Unrated"}
${bgg?.mechanics?.length ? `- **Core Mechanics:** ${bgg.mechanics.join(" · ")}` : ""}

## Summary
${(bgg?.descEn || "Add quick setup bullets, turn order, and end-game triggers here.").slice(0, 900)}`,
    });
  }

  if (titleRu && !rulebooks.some((r) => r.language === "ru" && r.type === "markdown")) {
    rulebooks.push({
      language: "ru",
      category: "cheatsheet",
      title: `${titleRu} — Краткая карточка игры`,
      type: "markdown",
      content: `# ${titleRu}

- **Состав:** ${minPlayers}–${maxPlayers} игр.${bgg?.bestPlayers?.length ? ` (лучше всего: ${bgg.bestPlayers.join(", ")})` : ""}
- **Время партии:** ${minPlayTime === maxPlayTime ? `${maxPlayTime}` : `${minPlayTime}–${maxPlayTime}`} мин
- **Сложность BGG:** ${bgg?.weight ? `${bgg.weight.toFixed(2)} / 5` : "—"}

## Описание
${(tesera?.descRu || bgg?.descEn || "Добавьте сюда быструю памятку по подготовке и структуре хода.").slice(0, 900)}`,
    });
  }

  const firstSentence = (txt?: string) => {
    if (!txt) return undefined;
    const m = txt.split(/(?<=[.!?])\s+/)[0]?.trim();
    return m && m.length <= 160 ? m : `${txt.slice(0, 140).trim()}…`;
  };

  return {
    bggId: bgg?.bggId || tesera?.bggId,
    teseraId: tesera?.teseraId,
    teseraAlias: tesera?.alias,
    titleEn,
    titleRu,
    taglineEn: firstSentence(bgg?.descEn),
    taglineRu: tesera?.taglineRu || firstSentence(tesera?.descRu),
    descEn: bgg?.descEn,
    descRu: tesera?.descRu,
    coverUrl: bgg?.coverUrl || tesera?.coverUrl,
    yearPublished: bgg?.yearPublished || tesera?.yearPublished,
    minPlayers,
    maxPlayers,
    bestPlayers: bgg?.bestPlayers || [],
    recommendedPlayers: bgg?.recommendedPlayers?.length
      ? bgg.recommendedPlayers
      : tesera?.recommendedPlayers || [],
    minPlayTime,
    maxPlayTime,
    playTimeMin: maxPlayTime,
    weight: bgg?.weight || 0,
    bggRating: bgg?.bggRating || tesera?.bggRating,
    mechanics: bgg?.mechanics || [],
    expansions: Array.from(expansionMap.values()).slice(0, 14),
    rulebooks,
  };
}
