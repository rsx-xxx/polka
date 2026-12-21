import { XMLParser } from "fast-xml-parser";
import type { DiscoveredRulebook, ImportedExpansion } from "./types";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

function decodeHtmlEntities(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#10;/g, "\n")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&mdash;|&#8212;/g, "—")
    .replace(/&ndash;|&#8211;/g, "–")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

export interface BggMetadata {
  bggId: number;
  isExpansion: boolean;
  parentBggId?: number;
  titleEn: string;
  descEn: string;
  coverUrl?: string;
  yearPublished?: number;
  minPlayers: number;
  maxPlayers: number;
  bestPlayers: number[];
  recommendedPlayers: number[];
  minPlayTime: number;
  maxPlayTime: number;
  weight: number;
  bggRating?: number;
  mechanics: string[];
  expansions: ImportedExpansion[];
  rulebooks: DiscoveredRulebook[];
}

async function fetchWithRetry(
  url: string,
  headers: Record<string, string>,
  retries = 2
): Promise<Response> {
  let lastRes: Response | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(9000),
    });
    if (res.status !== 202 && res.status !== 429) {
      return res;
    }
    lastRes = res;
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
  return lastRes!;
}

/**
 * Tokenless Geekdo linkeditems endpoint — returns expansions sorted by numowned
 * so real official expansions appear first instead of fan promos.
 */
export async function fetchBggExpansions(
  bggId: number,
  limit = 16
): Promise<ImportedExpansion[]> {
  try {
    const res = await fetch(
      `https://api.geekdo.com/api/geekitem/linkeditems?objectid=${bggId}&objecttype=thing&linkdata_index=boardgameexpansion&sort=numowned&showcount=${limit}&pageid=1`,
      {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        objectid?: string | number;
        name?: string;
        yearpublished?: string | number;
        avgweight?: string | number;
        images?: {
          previewthumb?: string;
          square200?: string;
          thumb?: string;
          original?: string;
        };
      }>;
    };
    return (data.items || [])
      .map((x) => ({
        bggId: Number(x.objectid) || undefined,
        titleEn: decodeHtmlEntities(x.name),
        yearPublished: Number(x.yearpublished) || undefined,
        coverUrl:
          x.images?.previewthumb ||
          x.images?.square200 ||
          x.images?.thumb ||
          x.images?.original ||
          undefined,
        weight: Number(x.avgweight) || undefined,
      }))
      .filter((x) => Boolean(x.titleEn));
  } catch {
    return [];
  }
}

export function parseBggXmlThing(xmlText: string): BggMetadata | null {
  const parsed = xmlParser.parse(xmlText);
  const item = asArray(parsed?.items?.item)[0];
  if (!item) return null;

  const bggId = Number(item["@_id"]);
  const isExpansion = item["@_type"] === "boardgameexpansion";
  const names = asArray(item.name);
  const primaryName =
    names.find((n: Record<string, string>) => n["@_type"] === "primary")?.["@_value"] ||
    names[0]?.["@_value"] ||
    "Untitled";

  const minPlayers = Math.max(1, Number(item.minplayers?.["@_value"] || 1));
  const maxPlayers = Math.max(minPlayers, Number(item.maxplayers?.["@_value"] || minPlayers));
  const minPlayTime = Math.max(5, Number(item.minplaytime?.["@_value"] || 30));
  const maxPlayTime = Math.max(minPlayTime, Number(item.maxplaytime?.["@_value"] || minPlayTime));

  const bestPlayers: number[] = [];
  const recommendedPlayers: number[] = [];
  const polls = asArray(item.poll);
  const playerPoll = polls.find(
    (p: Record<string, string>) => p["@_name"] === "suggested_numplayers"
  );
  if (playerPoll?.results) {
    for (const group of asArray(playerPoll.results)) {
      const numRaw = String(group["@_numplayers"] || "");
      if (numRaw.includes("+")) continue;
      const count = Number(numRaw);
      if (!Number.isInteger(count) || count < 1) continue;
      const votes = asArray(group.result);
      const bestV = Number(
        votes.find((v: Record<string, string>) => v["@_value"] === "Best")?.["@_numvotes"] || 0
      );
      const recV = Number(
        votes.find((v: Record<string, string>) => v["@_value"] === "Recommended")?.["@_numvotes"] ||
          0
      );
      const notV = Number(
        votes.find((v: Record<string, string>) => v["@_value"] === "Not Recommended")?.[
          "@_numvotes"
        ] || 0
      );
      if (bestV + recV > notV && bestV + recV >= 3) {
        recommendedPlayers.push(count);
        if (bestV >= recV && bestV >= 3) {
          bestPlayers.push(count);
        }
      }
    }
  }

  const ratings = item.statistics?.ratings;
  const weight = Number(Number(ratings?.averageweight?.["@_value"] || 0).toFixed(2));
  const bggRating = Number(Number(ratings?.average?.["@_value"] || 0).toFixed(2)) || undefined;

  const links = asArray(item.link);
  const mechanics = links
    .filter((l: Record<string, string>) => l["@_type"] === "boardgamemechanic")
    .map((l: Record<string, string>) => String(l["@_value"]))
    .slice(0, 8);

  const parentLink = links.find(
    (l: Record<string, string>) =>
      l["@_type"] === "boardgameexpansion" && l["@_inbound"] === "true"
  );
  const parentBggId = parentLink ? Number(parentLink["@_id"]) || undefined : undefined;

  const expansions: ImportedExpansion[] = links
    .filter(
      (l: Record<string, string>) =>
        l["@_type"] === "boardgameexpansion" && l["@_inbound"] !== "true"
    )
    .slice(0, 16)
    .map((l: Record<string, string>) => ({
      bggId: Number(l["@_id"]),
      titleEn: String(l["@_value"]),
    }));

  return {
    bggId,
    isExpansion,
    parentBggId,
    titleEn: decodeHtmlEntities(primaryName),
    descEn: decodeHtmlEntities(item.description),
    coverUrl: item.image || item.thumbnail || undefined,
    yearPublished: Number(item.yearpublished?.["@_value"]) || undefined,
    minPlayers,
    maxPlayers,
    bestPlayers,
    recommendedPlayers,
    minPlayTime,
    maxPlayTime,
    weight,
    bggRating,
    mechanics,
    expansions,
    rulebooks: [],
  };
}

export async function fetchBggById(bggId: number): Promise<BggMetadata | null> {
  const token = process.env.BGG_API_TOKEN?.trim();
  const baseHeaders: Record<string, string> = {
    "User-Agent": "PolkaShelf/1.0 (+self-hosted)",
    Accept: "application/xml, text/xml, application/json",
  };
  if (token) {
    baseHeaders.Authorization = `Bearer ${token}`;
  }

  // 1. Try official BGG XML API2 first when token is configured
  if (token) {
    try {
      const xmlRes = await fetchWithRetry(
        `https://boardgamegeek.com/xmlapi2/thing?id=${bggId}&stats=1`,
        baseHeaders
      );
      if (xmlRes.ok) {
        const xmlText = await xmlRes.text();
        const parsed = parseBggXmlThing(xmlText);
        if (parsed) {
          if (!parsed.isExpansion) {
            const rankedExps = await fetchBggExpansions(bggId, 16);
            if (rankedExps.length > 0) parsed.expansions = rankedExps;
          }
          return parsed;
        }
      }
    } catch {
      // Fall through to Geekdo JSON API
    }
  }

  // 2. Tokenless Geekdo JSON API (geekitems + dynamicinfo + ranked linkeditems)
  try {
    const [itemRes, dynRes, rankedExps] = await Promise.all([
      fetch(`https://api.geekdo.com/api/geekitems?objectid=${bggId}&objecttype=thing`, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(8000),
      }),
      fetch(`https://api.geekdo.com/api/dynamicinfo?objectid=${bggId}&objecttype=thing`, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(8000),
      }),
      fetchBggExpansions(bggId, 16),
    ]);

    if (!itemRes.ok) return null;
    const itemJson = await itemRes.json();
    const item = itemJson?.item;
    if (!item) return null;

    const dynJson = dynRes.ok ? await dynRes.json() : null;
    const dynItem = dynJson?.item;

    const minPlayers = Math.max(1, Number(item.minplayers || 1));
    const maxPlayers = Math.max(minPlayers, Number(item.maxplayers || minPlayers));
    const minPlayTime = Math.max(5, Number(item.minplaytime || 30));
    const maxPlayTime = Math.max(minPlayTime, Number(item.maxplaytime || minPlayTime));

    const expandRange = (ranges: Array<{ min?: number; max?: number }> | undefined): number[] => {
      const out = new Set<number>();
      for (const r of ranges || []) {
        const lo = Number(r.min || 0);
        const hi = Number(r.max || lo);
        if (lo >= 1 && hi >= lo && hi <= 20) {
          for (let n = lo; n <= hi; n++) out.add(n);
        }
      }
      return Array.from(out).sort((a, b) => a - b);
    };

    const bestPlayers = expandRange(dynItem?.polls?.userplayers?.best);
    const recommendedPlayers = expandRange(dynItem?.polls?.userplayers?.recommended);

    const weightRaw =
      dynItem?.polls?.boardgameweight?.averageweight ?? dynItem?.stats?.avgweight ?? 0;
    const ratingRaw = dynItem?.stats?.average ?? 0;

    const mechanics: string[] = asArray(item.links?.boardgamemechanic)
      .map((m: { name?: string }) => String(m.name || ""))
      .filter(Boolean)
      .slice(0, 8);

    const parentList = asArray(item.links?.expandsboardgame);
    const parentBggId = parentList[0]?.objectid ? Number(parentList[0].objectid) : undefined;
    const isExpansion =
      item.subtype === "boardgameexpansion" || Boolean(parentBggId);

    const fallbackExps: ImportedExpansion[] = asArray(item.links?.boardgameexpansion)
      .slice(0, 16)
      .map((e: { objectid?: string | number; name?: string }) => ({
        bggId: Number(e.objectid) || undefined,
        titleEn: decodeHtmlEntities(e.name),
      }))
      .filter((e) => Boolean(e.titleEn));

    const expansions = isExpansion
      ? []
      : rankedExps.length > 0
        ? rankedExps
        : fallbackExps;

    const rulebooks: DiscoveredRulebook[] = [];
    for (const wl of asArray(item.links?.weblink)) {
      const url = String(wl?.href || "");
      const name = String(wl?.name || "");
      if (url.toLowerCase().endsWith(".pdf") || /rule|правил/i.test(name)) {
        if (url.toLowerCase().endsWith(".pdf")) {
          const isRu = /[а-яё]/i.test(name);
          rulebooks.push({
            language: isRu ? "ru" : "en",
            category: "base",
            title: name || "Official Rulebook PDF",
            urlOrPath: url,
            type: "pdf",
          });
        }
      }
    }

    return {
      bggId,
      isExpansion,
      parentBggId,
      titleEn: decodeHtmlEntities(item.name),
      descEn: decodeHtmlEntities(item.description),
      coverUrl: item.images?.original || item.imageurl || undefined,
      yearPublished: Number(item.yearpublished) || undefined,
      minPlayers,
      maxPlayers,
      bestPlayers,
      recommendedPlayers,
      minPlayTime,
      maxPlayTime,
      weight: Number(Number(weightRaw || 0).toFixed(2)),
      bggRating: Number(Number(ratingRaw || 0).toFixed(2)) || undefined,
      mechanics,
      expansions,
      rulebooks,
    };
  } catch {
    return null;
  }
}

export async function searchBggXml(
  query: string
): Promise<
  Array<{ bggId: number; titleEn: string; yearPublished?: number; isExpansion?: boolean }>
> {
  const token = process.env.BGG_API_TOKEN?.trim();
  if (!token) return [];
  try {
    const res = await fetchWithRetry(
      `https://boardgamegeek.com/xmlapi2/search?query=${encodeURIComponent(query)}&type=boardgame,boardgameexpansion`,
      {
        Authorization: `Bearer ${token}`,
        "User-Agent": "PolkaShelf/1.0",
      },
      1
    );
    if (!res.ok) return [];
    const parsed = xmlParser.parse(await res.text());
    return asArray(parsed?.items?.item)
      .slice(0, 14)
      .map((item: Record<string, unknown>) => {
        const nameNode = item.name as Record<string, string> | Array<Record<string, string>>;
        const name = Array.isArray(nameNode) ? nameNode[0]?.["@_value"] : nameNode?.["@_value"];
        const yearNode = item.yearpublished as Record<string, string> | undefined;
        return {
          bggId: Number(item["@_id"]),
          titleEn: decodeHtmlEntities(name),
          yearPublished: Number(yearNode?.["@_value"]) || undefined,
          isExpansion: item["@_type"] === "boardgameexpansion",
        };
      })
      .filter((x) => x.bggId > 0 && Boolean(x.titleEn));
  } catch {
    return [];
  }
}

export interface BggCollectionEntry {
  bggId: number;
  titleEn: string;
  yearPublished?: number;
  coverUrl?: string;
  isOwned: boolean;
  isWishlisted: boolean;
  isExpansion: boolean;
  minPlayers: number;
  maxPlayers: number;
  minPlayTime: number;
  maxPlayTime: number;
  bggRating?: number;
  playCount: number;
}

export async function fetchBggCollection(username: string): Promise<BggCollectionEntry[]> {
  const cleanUser = username.trim();
  if (!cleanUser || !/^[a-z0-9._-]{2,40}$/i.test(cleanUser)) {
    throw new Error("Invalid BGG username");
  }

  const token = process.env.BGG_API_TOKEN?.trim();
  const headers: Record<string, string> = {
    "User-Agent": "PolkaShelf/1.0 (+self-hosted)",
    Accept: "application/xml, text/xml",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const url = `https://boardgamegeek.com/xmlapi2/collection?username=${encodeURIComponent(
    cleanUser
  )}&stats=1`;

  let xmlText = "";
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
    if (res.status === 202) {
      await new Promise((r) => setTimeout(r, 1400 * (attempt + 1)));
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        "BoardGameGeek requires BGG_API_TOKEN on the server for XML API2 collection sync"
      );
    }
    if (!res.ok) {
      throw new Error(`BoardGameGeek returned HTTP ${res.status}`);
    }
    xmlText = await res.text();
    break;
  }

  if (!xmlText) {
    throw new Error("BoardGameGeek is still preparing your collection — try again in a few seconds");
  }

  const parsed = xmlParser.parse(xmlText);
  if (parsed?.errors?.error) {
    const msg = asArray(parsed.errors.error)[0]?.message || "BGG user not found";
    throw new Error(String(msg));
  }

  const rawItems = asArray(parsed?.items?.item);
  const results: BggCollectionEntry[] = [];
  for (const item of rawItems) {
    const status = item.status || {};
    const isOwned = String(status["@_own"] || "0") === "1";
    const isWishlisted = !isOwned && String(status["@_wishlist"] || "0") === "1";
    if (!isOwned && !isWishlisted) continue;

    const bggId = Number(item["@_objectid"]);
    if (!bggId) continue;

    const nameVal =
      typeof item.name === "string"
        ? item.name
        : item.name?.["#text"] || item.name?.["@_value"] || "";
    const titleEn = decodeHtmlEntities(String(nameVal));
    if (!titleEn) continue;

    const stats = item.stats || {};
    const minPlayers = Math.max(1, Number(stats["@_minplayers"] || 1));
    const maxPlayers = Math.max(minPlayers, Number(stats["@_maxplayers"] || minPlayers));
    const minPlayTime = Math.max(5, Number(stats["@_minplaytime"] || stats["@_playingtime"] || 30));
    const maxPlayTime = Math.max(
      minPlayTime,
      Number(stats["@_maxplaytime"] || stats["@_playingtime"] || minPlayTime)
    );
    const avgRating = Number(stats.rating?.average?.["@_value"] || 0);

    results.push({
      bggId,
      titleEn,
      yearPublished: Number(item.yearpublished) || undefined,
      coverUrl: item.image || item.thumbnail || undefined,
      isOwned,
      isWishlisted,
      isExpansion: item["@_subtype"] === "boardgameexpansion",
      minPlayers,
      maxPlayers,
      minPlayTime,
      maxPlayTime,
      bggRating: avgRating > 0 ? Number(avgRating.toFixed(2)) : undefined,
      playCount: Math.max(0, Number(item.numplays || 0)),
    });
  }

  return results;
}
