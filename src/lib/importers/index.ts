import { fetchBggById, fetchBggExpansions, searchBggXml } from "./bgg";
import { fetchTeseraGameByAlias, searchTeseraGames, type TeseraGameDetails } from "./tesera";
import { findFallbackCover, isPlaceholderCover } from "./covers-fallback";
import { searchWikidataBgg } from "./wikidata";
import { discoverRulebooksMultiSource } from "./rulebooks";
import { sanitizeEnRuText } from "@/lib/utils";
import { upsertCandidates } from "./candidates";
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

const MAX_RESULTS = 20;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 200;
const searchCache = new Map<string, { at: number; items: ImportSearchCandidate[] }>();

/** Yields promise results in the order they settle. */
async function* asSettled<T>(tasks: Array<Promise<T>>): AsyncGenerator<T> {
  const pending = new Map(tasks.map((t, i) => [i, t.then((value) => ({ i, value }))]));
  while (pending.size > 0) {
    const { i, value } = await Promise.race(pending.values());
    pending.delete(i);
    yield value;
  }
}

export async function searchGamesCombined(rawQuery: string): Promise<ImportSearchCandidate[]> {
  let last: ImportSearchCandidate[] = [];
  for await (const snapshot of streamGameSearch(rawQuery)) last = snapshot;
  return last;
}

/**
 * Yields growing snapshots of the result list as each source answers.
 * `seed` holds instantly available matches, which keep the top positions.
 */
export async function* streamGameSearch(
  rawQuery: string,
  seed: ImportSearchCandidate[] = []
): AsyncGenerator<ImportSearchCandidate[]> {
  const query = rawQuery.trim();
  if (!query) return;

  if (seed.length > 0) yield seed;

  const cacheKey = query.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    yield upsertCandidates(seed, cached.items).slice(0, MAX_RESULTS);
    return;
  }

  let remote: ImportSearchCandidate[] = [];
  for await (const snapshot of streamRemoteSearch(query)) {
    remote = snapshot;
    yield upsertCandidates(seed, remote).slice(0, MAX_RESULTS);
  }
  if (remote.length > 0) {
    searchCache.delete(cacheKey);
    searchCache.set(cacheKey, { at: Date.now(), items: remote });
    if (searchCache.size > CACHE_MAX) searchCache.delete(searchCache.keys().next().value!);
  }
}

async function* streamRemoteSearch(query: string): AsyncGenerator<ImportSearchCandidate[]> {
  // 1. Direct BGG ID or URL pasted into search — return base game + its ranked expansions
  const directBggId = extractDirectBggId(query);
  if (directBggId) {
    const bgg = await fetchBggById(directBggId);
    if (bgg) {
      const teseraCandidates = await searchTeseraGames(bgg.titleEn);
      const matchedTesera = teseraCandidates[0];
      const out: ImportSearchCandidate[] = [
        {
          key: `bgg:${bgg.bggId}`,
          bggId: bgg.bggId,
          teseraId: matchedTesera?.teseraId,
          teseraAlias: matchedTesera?.teseraAlias,
          titleEn: bgg.titleEn,
          titleRu: matchedTesera?.titleRu,
          yearPublished: bgg.yearPublished,
          coverUrl: bgg.coverUrl || matchedTesera?.coverUrl,
          isExpansion: bgg.isExpansion,
          expansionCount: bgg.expansions.length || undefined,
          source: matchedTesera ? "bgg+tesera" : "bgg",
        },
      ];
      for (const exp of bgg.expansions.slice(0, 8)) {
        if (!exp.bggId) continue;
        out.push({
          key: `bgg:${exp.bggId}`,
          bggId: exp.bggId,
          titleEn: exp.titleEn,
          titleRu: exp.titleRu,
          yearPublished: exp.yearPublished,
          coverUrl: exp.coverUrl,
          isExpansion: true,
          parentTitle: bgg.titleEn,
          source: "bgg",
        });
      }
      yield out;
      return;
    }
  }

  // 2. Direct Tesera URL pasted into search
  const directAlias = extractTeseraAlias(query);
  if (directAlias) {
    const tes = await fetchTeseraGameByAlias(directAlias);
    if (tes) {
      const bggExps = tes.bggId && !tes.isExpansion ? await fetchBggExpansions(tes.bggId, 8) : [];
      const out: ImportSearchCandidate[] = [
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
          expansionCount: Math.max(tes.expansions.length, bggExps.length) || undefined,
          source: tes.bggId ? "bgg+tesera" : "tesera",
        },
      ];
      const seenExp = new Set<number>();
      for (const exp of [...bggExps, ...tes.expansions].slice(0, 8)) {
        if (exp.bggId && seenExp.has(exp.bggId)) continue;
        if (exp.bggId) seenExp.add(exp.bggId);
        out.push({
          key: exp.bggId ? `bgg:${exp.bggId}` : `tesera:${exp.teseraAlias || exp.titleEn}`,
          bggId: exp.bggId,
          teseraId: exp.teseraId,
          teseraAlias: exp.teseraAlias,
          titleEn: exp.titleEn,
          titleRu: exp.titleRu,
          yearPublished: exp.yearPublished,
          coverUrl: exp.coverUrl,
          isExpansion: true,
          parentTitle: tes.titleEn || tes.titleRu,
          source: exp.bggId && exp.teseraAlias ? "bgg+tesera" : exp.bggId ? "bgg" : "tesera",
        });
      }
      yield out;
      return;
    }
  }

  // 3. Parallel search across Tesera + BGG XML API2 (if token present) + Wikidata P2339
  let list: ImportSearchCandidate[] = [];
  let teseraHits: ImportSearchCandidate[] = [];
  const sources = [
    searchTeseraGames(query).then((hits) => (teseraHits = hits)),
    searchWikidataBgg(query),
    searchBggXml(query).then((hits) =>
      hits.map(
        (b): ImportSearchCandidate => ({
          key: `bgg:${b.bggId}`,
          bggId: b.bggId,
          titleEn: b.titleEn,
          yearPublished: b.yearPublished,
          isExpansion: b.isExpansion,
          source: "bgg",
        })
      )
    ),
  ];
  for await (const hits of asSettled(sources)) {
    if (hits.length === 0) continue;
    list = upsertCandidates(list, hits);
    yield list;
  }

  // 4. Enrich top Tesera hits with exact bggId, English title & expansion lists
  let topTesera: Awaited<ReturnType<typeof fetchTeseraGameByAlias>> = null;
  const details = teseraHits.slice(0, 5).map(async (cand, index) => {
    const detail = cand.teseraAlias ? await fetchTeseraGameByAlias(cand.teseraAlias) : null;
    if (index === 0) topTesera = detail;
    return { cand, detail };
  });
  for await (const { cand, detail } of asSettled(details)) {
    if (!detail) continue;
    list = upsertCandidates(list, [
      {
        ...cand,
        bggId: detail.bggId,
        titleEn: detail.titleEn || cand.titleEn,
        titleRu: detail.titleRu || cand.titleRu,
        yearPublished: detail.yearPublished || cand.yearPublished,
        coverUrl: detail.coverUrl || cand.coverUrl,
        isExpansion: detail.isExpansion,
        expansionCount: detail.expansions.length || undefined,
      },
    ]);
    yield list;
  }

  // 5. Surface expansions of the top base game so searching a title also shows them
  const base = list.find((m) => !m.isExpansion && m.bggId);
  const bggExps = base?.bggId ? await fetchBggExpansions(base.bggId, 6) : [];
  const teseraExps = (topTesera as TeseraGameDetails | null)?.expansions.slice(0, 6) ?? [];
  const toCandidate = (exp: ImportedExpansion, parentTitle?: string): ImportSearchCandidate => ({
    key: exp.bggId ? `bgg:${exp.bggId}` : `tesera:${exp.teseraAlias || exp.titleEn}`,
    bggId: exp.bggId,
    teseraId: exp.teseraId,
    teseraAlias: exp.teseraAlias,
    titleEn: exp.titleEn,
    titleRu: exp.titleRu,
    yearPublished: exp.yearPublished,
    coverUrl: exp.coverUrl,
    isExpansion: true,
    parentTitle,
    source: exp.bggId && exp.teseraAlias ? "bgg+tesera" : exp.bggId ? "bgg" : "tesera",
  });
  if (base && bggExps.length > 0) {
    list = upsertCandidates(list, [
      { ...base, expansionCount: Math.max(base.expansionCount || 0, bggExps.length) },
    ]);
  }
  list = upsertCandidates(list, [
    ...bggExps.map((e) => toCandidate(e, base?.titleEn)),
    ...teseraExps.map((e) => toCandidate(e, teseraHits[0]?.titleEn)),
  ]);
  if (list.length > 0) yield list;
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

  const isExpansion = Boolean(bgg?.isExpansion || tesera?.isExpansion);

  // Merge expansions by bggId OR normalized title so BGG + Tesera never duplicate
  const normExpTitle = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
  const expansionMap = new Map<string, ImportedExpansion>();
  const bggKeyToNorm = new Map<number, string>();
  for (const exp of bgg?.expansions || []) {
    const key = normExpTitle(exp.titleEn);
    expansionMap.set(key, { ...exp });
    if (exp.bggId) bggKeyToNorm.set(exp.bggId, key);
  }
  for (const exp of tesera?.expansions || []) {
    const normKey = normExpTitle(exp.titleEn);
    const key = (exp.bggId && bggKeyToNorm.get(exp.bggId)) || normKey;
    const prev = expansionMap.get(key);
    if (prev) {
      expansionMap.set(key, {
        ...prev,
        bggId: prev.bggId ?? exp.bggId,
        teseraId: exp.teseraId ?? prev.teseraId,
        teseraAlias: exp.teseraAlias ?? prev.teseraAlias,
        titleRu: exp.titleRu ?? prev.titleRu,
        coverUrl: prev.coverUrl ?? exp.coverUrl,
      });
    } else {
      expansionMap.set(key, exp);
    }
  }

  const titleEn =
    sanitizeEnRuText(bgg?.titleEn || tesera?.titleEn || tesera?.titleRu) || "Untitled Game";
  const titleRu = sanitizeEnRuText(tesera?.titleRu) || undefined;
  const cleanDescEn = sanitizeEnRuText(bgg?.descEn) || undefined;
  const cleanDescRu = sanitizeEnRuText(tesera?.descRu) || undefined;

  const extraRules = await discoverRulebooksMultiSource({
    titleEn,
    titleRu,
    bggId: bgg?.bggId || tesera?.bggId,
    teseraAlias: tesera?.alias,
    isExpansion,
  });

  const seenRuleUrls = new Set<string>();
  const rulebooks: DiscoveredRulebook[] = [];
  for (const rb of [...(tesera?.rulebooks || []), ...(bgg?.rulebooks || []), ...extraRules]) {
    if (rb.urlOrPath && seenRuleUrls.has(rb.urlOrPath)) continue;
    if (rb.urlOrPath) seenRuleUrls.add(rb.urlOrPath);
    rulebooks.push(rb);
  }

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
    const clean = txt.replace(/\s+/g, " ").trim();
    const m = clean.split(/(?<=[.!?])\s+(?=[A-ZА-ЯЁ0-9«"„(])/)[0]?.trim();
    if (m && m.length <= 160) return m;
    const cut = clean.slice(0, 140);
    const lastSpace = cut.lastIndexOf(" ");
    const base = (lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s—–-]+$/, "").trim();
    return base ? `${base}…` : undefined;
  };

  let coverUrl = !isPlaceholderCover(bgg?.coverUrl)
    ? bgg?.coverUrl
    : !isPlaceholderCover(tesera?.coverUrl)
      ? tesera?.coverUrl
      : undefined;
  if (!coverUrl) {
    coverUrl = (await findFallbackCover(titleEn, titleRu)) ?? undefined;
  }

  const rawExpansions = isExpansion ? [] : Array.from(expansionMap.values()).slice(0, 16);
  const expansions = await Promise.all(
    rawExpansions.map(async (exp) => {
      if (!isPlaceholderCover(exp.coverUrl)) return exp;
      const fallback = await findFallbackCover(exp.titleEn, exp.titleRu);
      return { ...exp, coverUrl: fallback ?? undefined };
    })
  );

  return {
    bggId: bgg?.bggId || tesera?.bggId,
    teseraId: tesera?.teseraId,
    teseraAlias: tesera?.alias,
    isExpansion,
    parentBggId: bgg?.parentBggId,
    titleEn,
    titleRu,
    taglineEn: firstSentence(cleanDescEn),
    taglineRu: sanitizeEnRuText(tesera?.taglineRu) || firstSentence(cleanDescRu),
    descEn: cleanDescEn,
    descRu: cleanDescRu,
    coverUrl,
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
    expansions,
    rulebooks,
  };
}
