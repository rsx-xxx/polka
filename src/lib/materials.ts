import { cleanGameTitle, displayGameTitle, effectiveRulebookLanguage } from "./utils";

/**
 * Ranking and naming of game materials (rulebooks, aids, videos, links).
 * Keep in sync with android/app/src/main/java/com/polka/app/data/Materials.kt.
 */

export type MaterialKind = "rulebook" | "aid" | "video" | "online" | "link";

export interface MaterialInput {
  id: number;
  title: string;
  language: string;
  category: string;
  type: string;
  urlOrPath?: string | null;
  content?: string | null;
}

export type Material<T extends MaterialInput = MaterialInput> = T & {
  kind: MaterialKind;
  /** Title without the game name, e.g. "How to Play". */
  materialTitle: string;
};

export interface CuratedMaterials<T extends MaterialInput = MaterialInput> {
  featured: Material<T>[];
  more: Material<T>[];
}

const YOUTUBE_ID_RE =
  /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i;
const AID_RE =
  /памятк|пособи|шпаргалк|справочник|кратк|быстр.*старт|quick.?start|player.?aid|reference|summary|cheat.?sheet|faq|errata/i;
const TAG_RE = /^(?:faq|errata|pdf|rus?|eng?|v?\d[\d.]*)$/i;
// Titles produced by our own importers: "<game> — <material>". Works even after the game was renamed.
const GENERATED_RE =
  /^.+\s—\s((?:Official (?:Rulebook|Publisher)|Order of Gamers|OfficialGameRules|BoardGameCapital|RulesPal|UltraBoardGames|Publisher Official|BGG Files|How to Play|Видеоправила|Памятка|Правила|Файлы и правила)(?=\s|$).*)$/i;
const FORMAT_SUFFIX_RE = /\s*(?:\((?:pdf|en|ru|youtube(?:\s+(?:en|ru))?)\)|\.pdf)$/i;
// Everything between the game name and the next word goes too ("Do What?! — Rules" -> "Rules"),
// except an opening bracket or quote, "&" and "#"
const LEFTOVERS = "[^\\p{L}\\p{N}(\\[«\"“„&#]*";

export function youTubeVideoId(url?: string | null): string | null {
  return url?.match(YOUTUBE_ID_RE)?.[1] ?? null;
}

function isYouTube(url: string): boolean {
  return /(?:youtube\.com|youtu\.be)\//i.test(url);
}

function isDirectFile(url: string): boolean {
  return (
    url.startsWith("/api/rulebooks/files/") ||
    /\/api\/rulebooks\/files\//i.test(url) ||
    /\.(?:pdf|png|jpe?g|webp|svg)(?:[?#].*)?$/i.test(url)
  );
}

export function materialKind(rb: MaterialInput): MaterialKind {
  const url = rb.urlOrPath || "";
  if (isYouTube(url)) return "video";
  if (
    /boardgamegeek\.com\/boardgame(?:expansion)?\/\d+(?:\/[^/?#]+)?\/?$/i.test(url) ||
    /tesera(?:\.ru|ru\.com)\/game\/[^/]+\/?$/i.test(url) ||
    /official publisher site/i.test(rb.title)
  ) {
    return "link";
  }
  if (rb.category === "cheatsheet" || AID_RE.test(rb.title)) return "aid";
  if (rb.type === "markdown" || isDirectFile(url)) return "rulebook";
  return "online";
}

function titlePattern(title: string): string {
  const words = title.match(/[\p{L}\p{N}]+/gu) || [];
  return words.map((w) => w.replace(/[её]/gi, "[её]")).join("[^\\p{L}\\p{N}]+");
}

/** Full titles plus the parts around a colon, longest first. */
function titleVariants(titles: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const raw of titles) {
    if (!raw?.trim()) continue;
    for (const full of [raw.trim(), cleanGameTitle(raw)]) {
      out.add(full);
      const colon = full.indexOf(":");
      if (colon > 0) {
        for (const part of [full.slice(0, colon).trim(), full.slice(colon + 1).trim()]) {
          if (part.length >= 4) out.add(part);
        }
      }
    }
  }
  return Array.from(out)
    .filter((v) => /[\p{L}\p{N}]/u.test(v))
    .sort((a, b) => b.length - a.length);
}

/**
 * Removes the game name from a material title. Returns "" when nothing but the name was there.
 */
export function stripGameName(
  rawTitle: string,
  gameTitles: Array<string | null | undefined>
): string {
  let s = rawTitle.trim();
  const titles = [...gameTitles];

  const bracket = s.match(/^\[([^\]]+)\]\s*/);
  if (bracket && !TAG_RE.test(bracket[1].trim())) {
    titles.push(bracket[1]);
    s = s.slice(bracket[0].length);
  }

  const generated = s.match(GENERATED_RE);
  if (generated) s = generated[1];

  const variants = titleVariants(titles);
  for (let pass = 0; pass < 3; pass++) {
    const before = s;
    for (const variant of variants) {
      const p = titlePattern(variant);
      const lead = s.match(
        new RegExp(`^[«"'(]*${p}(?![\\p{L}\\p{N}])[»"')]*${LEFTOVERS}`, "iu")
      );
      if (lead) {
        const rest = s.slice(lead[0].length);
        // "Riverfolk and Lizard Cult": the name is part of a longer phrase, keep it
        if (!/^(?:и|and|&|with|с|vs)(?=\s)/i.test(rest)) s = rest;
      }
      // Short single words stay at the end ("Law of Root")
      if (variant.length >= 8) {
        s = s.replace(
          new RegExp(
            `(?:^|[\\s:|.,_(—–-]+)(?:(?:к|для|for|of|to)\\s+)?(?:(?:игре|игры)\\s+)?[«"'(]*${p}[^\\p{L}\\p{N}]*$`,
            "iu"
          ),
          ""
        );
      }
    }
    if (s === before) break;
  }

  while (FORMAT_SUFFIX_RE.test(s)) s = s.replace(FORMAT_SUFFIX_RE, "");
  if (!/\s/.test(s)) s = s.replace(/_+/g, " ");
  s = s.replace(/^[\s:|.,_!?—–-]+|[\s:|.,_—–-]+$/g, "");
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}

/** Same document on another mirror gets the same key. Empty for inline text. */
export function materialKey(url?: string | null): string {
  if (!url) return "";
  const videoId = youTubeVideoId(url);
  if (videoId) return `yt:${videoId}`;
  let plain = url;
  try {
    plain = decodeURIComponent(url);
  } catch {
    // keep malformed URLs as they are
  }
  // Short names such as "rules.pdf" are too generic to identify a document
  const file = plain.match(/\/([^/?#]{12,})\.pdf(?:[?#].*)?$/i);
  if (file) return `pdf:${file[1].toLowerCase()}`;
  return plain
    .replace(/^https?:\/\/(?:www\.)?/i, "")
    .replace(/^(?:s\.)?tesera(?:ru\.com|\.ru)\//i, "tesera/")
    .replace(/\/$/, "");
}

/**
 * Leaves each expansion only its own materials. Anything the base game already has is dropped,
 * and anything shared by several expansions is about the game itself, so it moves to the base.
 */
export function splitMaterials<T extends MaterialInput>(
  base: T[],
  expansions: Array<{ id: number; rulebooks: T[] }>
): { base: T[]; byExpansion: Map<number, T[]> } {
  const baseKeys = new Set(base.map((rb) => materialKey(rb.urlOrPath)).filter(Boolean));
  const owners = new Map<string, Set<number>>();
  for (const exp of expansions) {
    for (const rb of exp.rulebooks) {
      const key = materialKey(rb.urlOrPath);
      if (key) owners.set(key, (owners.get(key) || new Set<number>()).add(exp.id));
    }
  }
  const promoted: T[] = [];
  const byExpansion = new Map<number, T[]>();
  for (const exp of expansions) {
    byExpansion.set(
      exp.id,
      exp.rulebooks.filter((rb) => {
        const key = materialKey(rb.urlOrPath);
        if (!key) return true;
        if (baseKeys.has(key)) return false;
        if ((owners.get(key)?.size || 0) < 2) return true;
        baseKeys.add(key);
        promoted.push(rb);
        return false;
      })
    );
  }
  return { base: [...base, ...promoted], byExpansion };
}

interface Titled {
  titleEn?: string | null;
  titleRu?: string | null;
}

/** "The Riverfolk Expansion" -> "The Riverfolk": these names only appear among expansions. */
function dropExpansionWord(title: string): string {
  const short = title
    .replace(/\s*\(fan[\s-]*(?:made\s+)?expansion for [^)]*\)/i, " (fan)")
    .replace(/(^|[:–—]\s*)expansion\s*#?\d*\s*[:–—-]\s*(?=\S)/i, "$1")
    .replace(/(\S)[\s-]+mini[\s-]*expansions?(?:\s+packs?)?(?=\s*(?:\(|$))/i, "$1")
    .replace(/[\s-]*\bexpansions?\b(?!\s+(?:for|to|of)\s)(?:\s+packs?\b)?/gi, "")
    .replace(/(?<!\p{L})(?:мини[\s-]*)?дополнени[ея](?!\p{L}|\s+(?:к|для)\s)/giu, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:.–—-]+|[\s:–—-]+$/g, "");
  const name = /^(?:the|a|mini|\(?fan\)?|#?\d*)$/i.test(short) ? title : short;
  return name[0].toUpperCase() + name.slice(1);
}

/** "Avalon: The Riven Veil – Fey 5th Player Expansion" -> "Fey 5th Player Expansion" */
export function expansionTitle(exp: Titled, base: Titled): string {
  const full = displayGameTitle(exp.titleEn, exp.titleRu);
  const prefixes = new Set<string>();
  for (const raw of [base.titleEn, base.titleRu]) {
    if (!raw?.trim()) continue;
    for (const t of [raw.trim(), cleanGameTitle(raw)]) {
      const noEdition = t.replace(/\s*\([^)]*\)\s*$/, "");
      for (const v of [t, noEdition, noEdition.split(":")[0].trim()]) if (v) prefixes.add(v);
    }
  }
  for (const prefix of Array.from(prefixes).sort((a, b) => b.length - a.length)) {
    const p = titlePattern(prefix);
    const m = p && full.match(new RegExp(`^${p}[)!?\\s]*[:.!?–—-]+\\s*([\\p{L}\\p{N}(\\[«"“„].*)$`, "iu"));
    if (m) return dropExpansionWord(m[1]);
  }
  return dropExpansionWord(full);
}

function fallbackTitle(kind: MaterialKind, ru: boolean): string {
  switch (kind) {
    case "video":
      return ru ? "Видеоправила" : "How to Play";
    case "aid":
      return ru ? "Памятка" : "Player Aid";
    case "link":
      return ru ? "Страница игры" : "Game Page";
    default:
      return ru ? "Правила" : "Rulebook";
  }
}

export function materialScore(
  rb: MaterialInput,
  kind: MaterialKind,
  preferredLang?: "en" | "ru"
): number {
  const url = rb.urlOrPath || "";
  const title = rb.title.toLowerCase();
  let score = 0;
  // Tesera uploads in English often carry a Russian name such as "Правила (eng)"
  const lang = /\((?:eng?|english|англ[^)]*)\)/.test(title) ? "en" : effectiveRulebookLanguage(rb);
  if (preferredLang && lang === preferredLang) score += 40;

  if (kind === "video") {
    if (youTubeVideoId(url)) score += 100; // a real video beats a search results page
    // Auto-discovered titles end with "(YouTube EN)"; anything else was picked by the owner
    if (!/\(youtube (?:en|ru)\)/.test(title)) score += 20;
    if (/how to play|правила|как играть/.test(title)) score += 10;
    if (/watch it played|official|официальн/.test(title)) score += 5;
    return score;
  }

  if (/\/api\/rulebooks\/files\//i.test(url)) score += 30; // uploaded by the owner
  if (isDirectFile(url)) score += 20;
  if (/official|официальн|hobby ?world/.test(title)) score += 8;
  if (/правил|rulebook|rules/.test(title)) score += 5;
  if (/faq|errata|опечат/.test(title)) score -= 15;
  return score;
}

/**
 * Splits materials of ONE game into the few that matter and the rest:
 * best rulebook, best player aid and the single best video. Other videos are dropped.
 */
export function curateMaterials<T extends MaterialInput>(
  items: T[],
  gameTitles: Array<string | null | undefined>,
  preferredLang?: "en" | "ru"
): CuratedMaterials<T> {
  const seen = new Set<string>();
  const ranked: Array<{ item: Material<T>; score: number }> = [];
  for (const rb of items) {
    const key = materialKey(rb.urlOrPath);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    const kind = materialKind(rb);
    const ru = effectiveRulebookLanguage(rb) === "ru";
    ranked.push({
      item: {
        ...rb,
        kind,
        materialTitle: stripGameName(rb.title, gameTitles) || fallbackTitle(kind, ru),
      },
      score: materialScore(rb, kind, preferredLang),
    });
  }
  ranked.sort((a, b) => b.score - a.score);

  const best = (...kinds: MaterialKind[]) =>
    ranked.find((r) => kinds.includes(r.item.kind))?.item;
  const rules = best("rulebook") ?? best("online");
  const featured = [rules, best("aid"), best("video")].filter(
    (m): m is Material<T> => m !== undefined
  );
  const order: MaterialKind[] = ["rulebook", "aid", "online", "link"];
  const more = order.flatMap((kind) =>
    ranked.filter((r) => r.item.kind === kind && !featured.includes(r.item)).map((r) => r.item)
  );
  if (featured.length === 0) featured.push(...more.splice(0, 1));

  // Number identical names so they can be told apart
  const counts = new Map<string, number>();
  for (const m of [...featured, ...more]) {
    const n = (counts.get(m.materialTitle) || 0) + 1;
    counts.set(m.materialTitle, n);
    if (n > 1) m.materialTitle = `${m.materialTitle} (${n})`;
  }
  return { featured, more };
}
