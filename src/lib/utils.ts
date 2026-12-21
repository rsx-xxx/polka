import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Always prefers the English game title whenever present; falls back to Russian only for RU-only games.
 */
export function displayGameTitle(
  titleEn?: string | null,
  titleRu?: string | null
): string {
  const en = (titleEn || "").trim();
  if (en) return en;
  return (titleRu || "").trim() || "Untitled";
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
