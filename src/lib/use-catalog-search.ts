"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applySnapshot, matchesQuery } from "@/lib/importers/candidates";
import type { ImportSearchCandidate } from "@/lib/importers/types";

export interface CandidateWithStatus extends ImportSearchCandidate {
  alreadyOnShelf?: boolean;
  alreadyWishlisted?: boolean;
  likesCount?: number;
  likedByUsernames?: string[];
}

const DEBOUNCE_MS = 160;
const MAX_CACHED_QUERIES = 40;

interface Snapshot {
  results: CandidateWithStatus[];
  done: boolean;
}

async function readSnapshots(res: Response, onSnapshot: (s: Snapshot) => void): Promise<void> {
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const event of events) {
      if (event.startsWith("data: ")) onSnapshot(JSON.parse(event.slice(6)) as Snapshot);
    }
  }
}

/**
 * Live catalog search: matching rows stay visible while typing, new ones stream in below them.
 * Pass an empty query to turn the search off.
 */
export function useCatalogSearch(rawQuery: string) {
  const query = rawQuery.trim();
  const active = query.length >= 2;
  const [results, setResults] = useState<CandidateWithStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cache = useRef(new Map<string, CandidateWithStatus[]>());

  useEffect(() => {
    setFailed(false);
    if (!active) {
      setResults([]);
      setLoading(false);
      return;
    }

    const cacheKey = query.toLowerCase();
    const cached = cache.current.get(cacheKey);
    if (cached) {
      setResults(cached);
      setLoading(false);
      return;
    }

    setResults((prev) => prev.filter((r) => matchesQuery(r, query)));
    setLoading(true);

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      let finished = false;
      try {
        const res = await fetch(`/api/import/search?stream=1&q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await readSnapshots(res, (snap) => {
          if (controller.signal.aborted) return;
          setResults((prev) => applySnapshot(prev, snap.results, snap.done));
          if (!snap.done) return;
          finished = true;
          if (snap.results.length > 0) {
            cache.current.set(cacheKey, snap.results);
            if (cache.current.size > MAX_CACHED_QUERIES) {
              cache.current.delete(cache.current.keys().next().value!);
            }
          }
        });
        if (!finished) throw new Error("Search stream ended early");
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        // An aborted request must not hide the spinner of the one that replaced it.
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, active, attempt]);

  const markAdded = useCallback((key: string, wishlist: boolean) => {
    cache.current.clear();
    const status = wishlist ? { alreadyWishlisted: true } : { alreadyOnShelf: true };
    setResults((prev) => prev.map((r) => (r.key === key ? { ...r, ...status } : r)));
  }, []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { results, loading, failed, retry, markAdded };
}
