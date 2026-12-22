import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Strips generic noise words like "Board Game", "Card Game", "Настольная игра", "Карточная игра"
 * from game titles by default.
 */
export function cleanGameTitle(raw: string): string {
  const original = raw.trim();
  if (!original) return "";
  let s = original
    // Leading phrases (with optional colon/dash/quotes)
    .replace(
      /^(?:настольно-ролевая\s+игра|настольная\s+игра|карточная\s+игра|ролевая\s+игра|the\s+board\s+game|board\s+game|the\s+card\s+game|card\s+game|tabletop\s+game|tabletop|dice\s+game)\s*[:—–-]*\s*/i,
      ""
    )
    // Trailing phrases (with optional colon/dash/parens)
    .replace(
      /\s*(?:[:—–-]\s*|\(\s*)?(?:настольно-ролевая\s+игра|настольная\s+игра|карточная\s+игра|ролевая\s+игра|the\s+board\s+game|board\s+game|the\s+card\s+game|card\s+game|tabletop\s+game|tabletop|dice\s+game)\s*\)?$/i,
      ""
    )
    .trim();
  // Unwrap outer matching quotes if stripping left «Title» or "Title"
  if (
    (s.startsWith("«") && s.endsWith("»")) ||
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s || original;
}

/**
 * Always prefers the English game title whenever present; falls back to Russian only for RU-only games.
 */
export function displayGameTitle(
  titleEn?: string | null,
  titleRu?: string | null
): string {
  const en = cleanGameTitle(titleEn || "");
  if (en) return en;
  return cleanGameTitle(titleRu || "") || "Untitled";
}

/**
 * Ensures English rulebooks are never misclassified as Russian.
 */
export function effectiveRulebookLanguage(rb: {
  language: "en" | "ru" | string;
  title?: string | null;
  urlOrPath?: string | null;
  content?: string | null;
}): "en" | "ru" {
  const title = (rb.title || "").trim();
  const content = (rb.content || "").trim();
  const url = (rb.urlOrPath || "").trim();
  const hasCyrillic = /[а-яё]/i.test(title) || /[а-яё]/i.test(content);
  const explicitlyEnglish =
    /\b(?:english|en\b|how to play|official rulebook|rulebook|rules of play|player aid|cheat sheet)\b/i.test(title) ||
    /(?:[_-](?:en|eng)\b|\.en\.pdf)/i.test(url);
  if (explicitlyEnglish && !/[а-яё]{3,}/i.test(title)) return "en";
  if (!hasCyrillic && /[a-z]{3,}/i.test(title)) return "en";
  return rb.language === "ru" ? "ru" : "en";
}

export function slugify(input: string): string {
  const translitMap: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh",
    з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
    п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts",
    ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
  };
  const lower = input.trim().toLowerCase();
  const converted = Array.from(lower)
    .map((ch) => translitMap[ch] ?? ch)
    .join("");
  return converted
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "game";
}

export function formatPlayers(min: number, max: number, lang?: "en" | "ru"): string {
  const effMax = Math.max(2, max);
  if (effMax <= 2) return lang === "ru" ? "Дуэль" : "Duel";
  const effMin = Math.max(2, Math.min(min, effMax));
  return effMin === effMax ? `${effMin}` : `${effMin}–${effMax}`;
}

/**
 * Computes effective player range for a base game with its owned/active expansions:
 * - Each expansion whose maxPlayers > base.maxPlayers adds its delta cumulatively
 *   (e.g. 3 Cosmic Encounter expansions each listing max 6 on a 5P base → 5 + 1 + 1 + 1 = 8P).
 * - Any expansion with a lower minPlayers lowers the effective minimum.
 */
export function computeEffectivePlayers(
  base: { minPlayers: number; maxPlayers: number },
  exps: Array<{ minPlayers: number; maxPlayers: number }>
): { minP: number; maxP: number; expanded: boolean } {
  let minP = base.minPlayers;
  let extraMax = 0;
  for (const e of exps) {
    if (e.minPlayers > 0 && e.minPlayers < minP) {
      minP = e.minPlayers;
    }
    if (e.maxPlayers > base.maxPlayers) {
      extraMax += e.maxPlayers - base.maxPlayers;
    }
  }
  const maxP = base.maxPlayers + extraMax;
  return {
    minP,
    maxP,
    expanded: maxP > base.maxPlayers || minP < base.minPlayers,
  };
}

export function formatWeight(weight: number | null | undefined): string {
  if (!weight || weight <= 0) return "—";
  return weight.toFixed(2);
}

export function weightLabel(weight: number | null | undefined, lang: "en" | "ru"): string {
  if (!weight || weight <= 0) return lang === "ru" ? "Не указана" : "Unrated";
  if (weight < 1.8) return lang === "ru" ? "Лёгкая" : "Light";
  if (weight < 2.6) return lang === "ru" ? "Средне-лёгкая" : "Medium-Light";
  if (weight < 3.4) return lang === "ru" ? "Средняя" : "Medium";
  if (weight < 4.1) return lang === "ru" ? "Сложная" : "Heavy";
  return lang === "ru" ? "Хардкор" : "Very Heavy";
}

// Strip CJK (Chinese/Japanese/Korean), Arabic, Hebrew, Thai, Devanagari, Hangul, etc.
// Polka displays English and Russian text only.
const NON_EN_RU_SCRIPT_RE =
  /[\u0590-\u07FF\u0900-\u1FFF\u2E80-\u9FFF\uA960-\uD7FF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]+/g;

export function hasDisallowedScript(text: string | null | undefined): boolean {
  if (!text) return false;
  return NON_EN_RU_SCRIPT_RE.test(text);
}

export function sanitizeEnRuText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(NON_EN_RU_SCRIPT_RE, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\[\s*\]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&rsquo;|&#8217;|&#39;|&apos;/gi, "'")
    .replace(/&lsquo;|&#8216;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&quot;/gi, '"')
    .replace(/&mdash;|&#8212;/gi, "—")
    .replace(/&ndash;|&#8211;/gi, "–")
    .replace(/&hellip;|&#8230;/gi, "…")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&");
}

/**
 * Formats a concise, card-friendly game summary without mid-word truncation.
 * Prefers complete sentences up to `maxChars`, falls back to a natural clause
 * or word boundary with a clean ellipsis.
 */
export function formatCardSummary(
  tagline?: string | null,
  desc?: string | null,
  maxChars = 95
): string | null {
  const clean = (s?: string | null) =>
    decodeBasicEntities(s || "")
      .replace(/\s+/g, " ")
      .trim();

  const t = clean(tagline);
  const d = clean(desc);

  // If tagline is missing, already mid-word truncated ("…"), or a tiny stub (<35 chars),
  // prefer the fuller description when available.
  const useDesc =
    Boolean(d) &&
    (!t || /(?:…|\.\.\.)$/.test(t) || (t.length < 35 && d.length > t.length));
  const source = useDesc ? d : t || d;
  if (!source) return null;

  // 1. Accumulate complete sentences that fit inside maxChars.
  // Only split on sentence-ending punctuation followed by a new sentence start
  // (avoids splitting titles like "Challengers! — это..." or "и т. д. ...").
  const sentences = source
    .split(/(?<=[.!?])\s+(?=[A-ZА-ЯЁ0-9«"„(])/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length > 0 && sentences[0].length <= maxChars) {
    let acc = sentences[0];
    for (let i = 1; i < sentences.length; i++) {
      const candidate = `${acc} ${sentences[i]}`;
      if (candidate.length <= maxChars) {
        acc = candidate;
      } else {
        break;
      }
    }
    return acc;
  }

  // 2. First sentence is longer than maxChars: prefer a natural clause break
  //    in the second half of the budget so it reads cleanly.
  const minClause = Math.floor(maxChars * 0.52);
  const slice = source.slice(0, maxChars);
  const clauseRegex = /(?:,\s+|;\s+|:\s+|\s+[—–-]\s+)/g;
  let lastClauseEnd = -1;
  let m: RegExpExecArray | null;
  while ((m = clauseRegex.exec(slice)) !== null) {
    if (m.index >= minClause) {
      lastClauseEnd = m.index;
    }
  }
  if (lastClauseEnd >= minClause) {
    return `${source.slice(0, lastClauseEnd).replace(/[,;:\s—–-]+$/, "")}…`;
  }

  // 3. Otherwise break cleanly at the last word boundary (never mid-word).
  const cut = source.slice(0, maxChars - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const trimmed = (lastSpace >= minClause ? cut.slice(0, lastSpace) : cut)
    .replace(/[,;:\s—–-]+$/, "")
    .trim();

  return trimmed ? `${trimmed}…` : null;
}
