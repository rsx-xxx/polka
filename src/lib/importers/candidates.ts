import type { ImportSearchCandidate } from "./types";

type Identity = Pick<ImportSearchCandidate, "key" | "bggId" | "teseraAlias">;

export function sameCandidate(a: Identity, b: Identity): boolean {
  return (
    a.key === b.key ||
    Boolean(a.bggId && a.bggId === b.bggId) ||
    Boolean(a.teseraAlias && a.teseraAlias === b.teseraAlias)
  );
}

export function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-z0-9а-я]+/g, " ")
    .trim();
}

/** True when every query word appears in one of the candidate's titles. */
export function matchesQuery(
  c: { titleEn: string; titleRu?: string | null; parentTitle?: string },
  query: string
): boolean {
  const words = normalizeSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return false;
  const hay = normalizeSearch(`${c.titleEn} ${c.titleRu || ""} ${c.parentTitle || ""}`);
  return words.every((w) => hay.includes(w));
}

const isCyrillic = (s: string) => /[а-яё]/i.test(s);

export function mergeCandidate(
  prev: ImportSearchCandidate,
  next: ImportSearchCandidate
): ImportSearchCandidate {
  const bggId = prev.bggId ?? next.bggId;
  const teseraAlias = prev.teseraAlias ?? next.teseraAlias;
  return {
    key: prev.key,
    bggId,
    teseraId: prev.teseraId ?? next.teseraId,
    teseraAlias,
    titleEn: isCyrillic(prev.titleEn) ? next.titleEn : prev.titleEn,
    titleRu: prev.titleRu ?? next.titleRu,
    yearPublished: prev.yearPublished ?? next.yearPublished,
    coverUrl: prev.coverUrl ?? next.coverUrl,
    isExpansion: prev.isExpansion ?? next.isExpansion,
    parentTitle: prev.parentTitle ?? next.parentTitle,
    expansionCount: Math.max(prev.expansionCount ?? 0, next.expansionCount ?? 0) || undefined,
    source: bggId && teseraAlias ? "bgg+tesera" : bggId ? "bgg" : "tesera",
  };
}

/** Adds or enriches candidates in place, so rows already on screen keep their position. */
export function upsertCandidates(
  list: ImportSearchCandidate[],
  incoming: ImportSearchCandidate[]
): ImportSearchCandidate[] {
  let out = [...list];
  for (const cand of incoming) {
    const first = out.findIndex((x) => sameCandidate(x, cand));
    if (first < 0) {
      out.push(cand);
      continue;
    }
    // One enriched hit can link two rows (a Tesera alias and a BGG id): fold them into the first.
    let merged = out[first];
    for (const dup of out.slice(first + 1).filter((x) => sameCandidate(x, cand))) {
      merged = mergeCandidate(merged, dup);
    }
    merged = mergeCandidate(merged, cand);
    out = out.filter((x, i) => i <= first || !sameCandidate(x, cand));
    out[first] = merged;
  }
  return out;
}

/**
 * Applies a streamed snapshot to the visible list without reordering it.
 * Rows missing from the snapshot are dropped only once the stream has finished.
 */
export function applySnapshot<T extends ImportSearchCandidate>(
  visible: T[],
  snapshot: T[],
  done: boolean
): T[] {
  const used = new Set<T>();
  const kept: T[] = [];
  for (const row of visible) {
    const fresh = snapshot.find((s) => !used.has(s) && sameCandidate(s, row));
    if (fresh) {
      used.add(fresh);
      kept.push({ ...fresh, key: row.key });
    } else if (!done && !snapshot.some((s) => sameCandidate(s, row))) {
      kept.push(row);
    }
  }
  return [...kept, ...snapshot.filter((s) => !used.has(s))];
}
