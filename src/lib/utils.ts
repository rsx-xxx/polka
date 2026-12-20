import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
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
