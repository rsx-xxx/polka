export interface SleeveSpec {
  widthMm: number;
  heightMm: number;
  count: number;
  note?: string | null;
}

const STANDARD_SLEEVE_LABELS: Array<{
  w: number;
  h: number;
  tol: number;
  en: string;
  ru: string;
}> = [
  { w: 63.5, h: 88, tol: 1.5, en: "Standard CCG", ru: "Стандарт (MTG/CCG)" },
  { w: 56, h: 87, tol: 1.5, en: "Standard USA", ru: "Стандарт США" },
  { w: 59, h: 92, tol: 1.5, en: "Standard Euro", ru: "Евростандарт" },
  { w: 45, h: 68, tol: 1.5, en: "Mini Euro", ru: "Мини-Евро" },
  { w: 41, h: 63, tol: 1.5, en: "Mini USA", ru: "Мини-США" },
  { w: 43, h: 65, tol: 1.5, en: "Mini Chimera", ru: "Мини-Химера" },
  { w: 57.5, h: 89, tol: 1.2, en: "Chimera", ru: "Химера" },
  { w: 70, h: 120, tol: 2, en: "Tarot", ru: "Таро" },
  { w: 80, h: 120, tol: 2, en: "Dixit / Large", ru: "Диксит / Большие" },
  { w: 65, h: 100, tol: 1.5, en: "7 Wonders", ru: "7 Чудес" },
  { w: 70, h: 70, tol: 1.5, en: "Square 70×70", ru: "Квадрат 70×70" },
  { w: 50, h: 75, tol: 1.5, en: "Medium", ru: "Средние" },
  { w: 54, h: 80, tol: 1.5, en: "Catan / Euro Small", ru: "Колонизаторы" },
  { w: 61, h: 112, tol: 2, en: "French Tarot", ru: "Французское Таро" },
  { w: 79, h: 120, tol: 2, en: "Large", ru: "Большие" },
];

export function formatMm(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

export function labelSleeveSize(
  widthMm: number,
  heightMm: number,
  lang: "en" | "ru" = "en"
): string | null {
  const minD = Math.min(widthMm, heightMm);
  const maxD = Math.max(widthMm, heightMm);
  for (const s of STANDARD_SLEEVE_LABELS) {
    if (Math.abs(minD - s.w) <= s.tol && Math.abs(maxD - s.h) <= s.tol) {
      return lang === "ru" ? s.ru : s.en;
    }
  }
  return null;
}

export function aggregateSleeves(lists: SleeveSpec[][]): SleeveSpec[] {
  const map = new Map<string, SleeveSpec>();
  for (const list of lists) {
    for (const s of list) {
      if (!s || s.widthMm <= 0 || s.heightMm <= 0 || s.count <= 0) continue;
      const w = Math.min(s.widthMm, s.heightMm);
      const h = Math.max(s.widthMm, s.heightMm);
      const key = `${formatMm(w)}x${formatMm(h)}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += s.count;
      } else {
        map.set(key, { widthMm: w, heightMm: h, count: s.count });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

interface BggCardType {
  width?: string | number | null;
  height?: string | number | null;
  quantity?: string | number | null;
  quantity_note?: string | null;
  name?: string | null;
}

interface BggCardSet {
  name?: string | null;
  notes?: string | null;
  addon?: boolean | string | number;
  cardTypes?: BggCardType[];
}

/**
 * Fetches official BoardGameGeek card sleeve dimensions & card counts for a BGG game or expansion.
 * Uses BGG's public cardsetsbygame endpoint (no auth required).
 */
export async function fetchBggCardSleeves(bggId: number): Promise<SleeveSpec[]> {
  if (!Number.isInteger(bggId) || bggId <= 0) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.geekdo.com/api/cardsetsbygame?nosession=1&objectid=${bggId}`,
      {
        headers: {
          "User-Agent": `Mozilla/5.0 (compatible; Polka/1.0; +${process.env.NEXT_PUBLIC_APP_URL || "https://github.com/rsx-xxx/polka"})`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: controller.signal,
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { cardSets?: BggCardSet[] };
    const sets = (data.cardSets || []).filter(
      (cs) => Array.isArray(cs.cardTypes) && cs.cardTypes.length > 0
    );
    if (sets.length === 0) return [];

    // Prefer primary (non-addon) sets, and prefer English / standard edition over regional reprints
    const isAddon = (cs: BggCardSet) => cs.addon === true || cs.addon === "1" || cs.addon === 1;
    const primarySets = sets.filter((cs) => !isAddon(cs));
    const pool = primarySets.length > 0 ? primarySets : sets;

    const picked =
      pool.find((cs) => /english|all editions|base/i.test(cs.name || "")) ||
      pool[0];

    const bySize = new Map<string, SleeveSpec>();
    for (const ct of picked.cardTypes || []) {
      const wRaw = Number(ct.width);
      const hRaw = Number(ct.height);
      const qty = Math.round(Number(ct.quantity));
      if (!Number.isFinite(wRaw) || !Number.isFinite(hRaw) || wRaw <= 0 || hRaw <= 0) continue;
      if (!Number.isFinite(qty) || qty <= 0) continue;
      const w = Math.min(wRaw, hRaw);
      const h = Math.max(wRaw, hRaw);
      const key = `${formatMm(w)}x${formatMm(h)}`;
      const note = (ct.name || ct.quantity_note || "").trim() || null;
      const prev = bySize.get(key);
      if (prev) {
        prev.count += qty;
        if (note && !prev.note) prev.note = note;
      } else {
        bySize.set(key, { widthMm: w, heightMm: h, count: qty, note });
      }
    }

    return Array.from(bySize.values()).sort((a, b) => b.count - a.count);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}
