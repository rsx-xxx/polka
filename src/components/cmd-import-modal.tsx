"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search, Loader2, Plus, Check, X, ExternalLink, Layers, Heart } from "lucide-react";
import { useUI } from "@/lib/i18n";
import type { ImportSearchCandidate } from "@/lib/importers/types";
import { cn } from "@/lib/utils";

export interface CandidateWithStatus extends ImportSearchCandidate {
  alreadyOnShelf?: boolean;
  likesCount?: number;
  likedByUsernames?: string[];
}

export function CmdImportModal({ enabled }: { enabled: boolean }) {
  const { cmdOpen, setCmdOpen, cmdQuery, setCmdQuery, t, lang } = useUI();
  const router = useRouter();
  const [results, setResults] = useState<CandidateWithStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [offeredExpansions, setOfferedExpansions] = useState<{
    baseTitle: string;
    items: Array<{ id: number; titleEn: string; titleRu: string | null; coverUrl: string | null; yearPublished: number | null }>;
  } | null>(null);
  const [selectedExpIds, setSelectedExpIds] = useState<number[]>([]);
  const [addingExps, setAddingExps] = useState(false);

  useEffect(() => {
    if (!cmdOpen || !enabled) return;
    const trimmed = cmdQuery.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/import/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setResults(data.results || []);
        }
      } catch {
        // aborted
      } finally {
        setLoading(false);
      }
    }, 240);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cmdQuery, cmdOpen, enabled]);

  if (!enabled) return null;

  const handleImport = async (item: CandidateWithStatus, wishlist = false) => {
    setImportingKey(item.key);
    setFeedback(null);
    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bggId: item.bggId,
          teseraAlias: item.teseraAlias,
          wishlist,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Import failed");
        return;
      }

      setResults((prev) =>
        prev.map((r) => (r.key === item.key ? { ...r, alreadyOnShelf: true } : r))
      );
      if (wishlist) {
        setFeedback(
          lang === "ru"
            ? `Добавлено в вишлист: ${item.titleRu || item.titleEn}`
            : `Added to Wishlist: ${item.titleEn}`
        );
      } else if (data.markedOwned) {
        setFeedback(
          lang === "ru"
            ? `Отмечено как «Есть на полке»: ${item.titleRu || item.titleEn}`
            : `Marked as owned: ${item.titleEn}`
        );
      } else {
        setFeedback(
          lang === "ru"
            ? `Добавлено: ${data.expansionsImported ?? 0} доп. · ${data.rulebooksImported ?? 0} правил`
            : `Added · ${data.expansionsImported ?? 0} expansions · ${data.rulebooksImported ?? 0} rulebooks`
        );
        if (Array.isArray(data.expansions) && data.expansions.length > 0) {
          setOfferedExpansions({
            baseTitle: lang === "ru" && item.titleRu ? item.titleRu : item.titleEn,
            items: data.expansions,
          });
          setSelectedExpIds([]);
        }
      }
      router.refresh();
    } finally {
      setImportingKey(null);
    }
  };

  const handleAddSelectedExpansions = async () => {
    if (!offeredExpansions || selectedExpIds.length === 0) {
      setOfferedExpansions(null);
      return;
    }
    setAddingExps(true);
    try {
      await Promise.all(
        selectedExpIds.map(async (expId) => {
          await fetch(`/api/games/${expId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isOwned: true }),
          });
          await fetch("/api/rulebooks/discover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ gameId: expId, includeOwnedExpansions: false }),
          }).catch(() => {});
        })
      );
      setFeedback(
        lang === "ru"
          ? `Добавлено дополнений на полку: ${selectedExpIds.length}`
          : `Added ${selectedExpIds.length} expansion(s) to your shelf`
      );
      setOfferedExpansions(null);
      setSelectedExpIds([]);
      router.refresh();
    } finally {
      setAddingExps(false);
    }
  };

  const trimmedQuery = cmdQuery.trim();
  const bggSearchHref = `https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=${encodeURIComponent(trimmedQuery)}`;

  return (
    <AnimatePresence>
      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[6vh] sm:pt-[8vh] px-3 sm:px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 bg-black/75"
            onClick={() => setCmdOpen(false)}
          />

          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="relative z-10 w-full max-w-3xl overflow-hidden rounded-lg border border-border-strong bg-bg"
          >
            {/* Search input bar */}
            <div className="flex items-center gap-3 border-b border-border bg-surface px-4 py-3.5">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-accent shrink-0" />
              ) : (
                <Search className="h-4 w-4 text-fg-muted shrink-0" strokeWidth={1.75} />
              )}
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder={t("importCmdHint")}
                className="w-full bg-transparent text-sm text-fg placeholder:text-fg-subtle outline-none"
              />
              {cmdQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setCmdQuery("");
                    setResults([]);
                    setFeedback(null);
                  }}
                  className="rounded px-1.5 py-0.5 font-mono text-[11px] text-fg-subtle hover:text-fg cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="rounded p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {feedback && (
              <div className="border-b border-border bg-accent-muted px-4 py-2 font-mono text-xs text-accent">
                {feedback}
              </div>
            )}

            {offeredExpansions && offeredExpansions.items.length > 0 && (
              <div className="border-b border-border bg-surface px-4 py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-fg">
                    <Layers className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                    <span>
                      {lang === "ru"
                        ? `Добавить дополнения для «${offeredExpansions.baseTitle}»?`
                        : `Also own expansions for “${offeredExpansions.baseTitle}”?`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOfferedExpansions(null)}
                    className="text-[11px] text-fg-subtle hover:text-fg cursor-pointer"
                  >
                    {lang === "ru" ? "Пропустить" : "Skip"}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {offeredExpansions.items.map((exp) => {
                    const checked = selectedExpIds.includes(exp.id);
                    return (
                      <label
                        key={exp.id}
                        className={cn(
                          "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer transition-colors",
                          checked
                            ? "border-accent bg-accent-muted text-fg"
                            : "border-border bg-bg text-fg-muted hover:border-border-strong"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedExpIds((prev) =>
                              prev.includes(exp.id)
                                ? prev.filter((x) => x !== exp.id)
                                : [...prev, exp.id]
                            )
                          }
                          className="accent-accent"
                        />
                        {exp.coverUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={exp.coverUrl}
                            alt=""
                            className="h-7 w-7 rounded object-cover shrink-0 border border-border"
                          />
                        )}
                        <span className="truncate">
                          {lang === "ru" && exp.titleRu ? exp.titleRu : exp.titleEn}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={addingExps || selectedExpIds.length === 0}
                    onClick={handleAddSelectedExpansions}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 disabled:opacity-40 cursor-pointer"
                  >
                    {addingExps ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Plus className="h-3 w-3" />
                    )}
                    <span>
                      {lang === "ru"
                        ? `Добавить выбранные (${selectedExpIds.length})`
                        : `Add selected (${selectedExpIds.length})`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Readable 2-column Search Grid */}
            <div className="max-h-[64vh] overflow-y-auto p-3 sm:p-4">
              {results.length === 0 && trimmedQuery.length < 2 && (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm text-fg-muted">
                    {lang === "ru"
                      ? "Введите название игры на русском или английском — либо вставьте ссылку / ID с BoardGameGeek."
                      : "Type a title in English or Russian, or paste any BoardGameGeek URL or numeric ID."}
                  </p>
                  <p className="font-mono text-xs text-fg-subtle">
                    e.g. Root · Brass Birmingham · 402276 · boardgamegeek.com/boardgame/...
                  </p>
                </div>
              )}

              {results.length === 0 && trimmedQuery.length >= 2 && !loading && (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-fg-muted">
                    {lang === "ru"
                      ? `Ничего не найдено по запросу «${trimmedQuery}».`
                      : `No matches found for “${trimmedQuery}”.`}
                  </p>
                  <p className="text-xs text-fg-subtle max-w-md mx-auto">
                    {lang === "ru"
                      ? "Для новинок и дополнений откройте игру на BGG и вставьте её ссылку или ID сюда — подтянутся все допы и метаданные."
                      : "For new releases or expansions not indexed yet, copy the game URL or ID from BGG and paste it here to pull all metadata & expansions."}
                  </p>
                </div>
              )}

              {results.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {results.map((item) => {
                    const isBusy = importingKey === item.key;
                    const primaryTitle =
                      lang === "ru" && item.titleRu ? item.titleRu : item.titleEn;
                    const secondaryTitle =
                      item.titleRu && item.titleEn && item.titleRu !== item.titleEn
                        ? lang === "ru"
                          ? item.titleEn
                          : item.titleRu
                        : null;

                    return (
                      <div
                        key={item.key}
                        className={cn(
                          "flex flex-col justify-between gap-3 rounded-lg border p-3 transition-colors",
                          item.isExpansion
                            ? "border-accent/35 bg-surface hover:border-accent/60"
                            : "border-border bg-surface hover:border-border-strong"
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md border border-border bg-bg-subtle">
                            {item.coverUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.coverUrl}
                                alt={item.titleEn}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center font-mono text-[11px] text-fg-subtle">
                                {item.isExpansion ? "EXP" : "BOX"}
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.isExpansion ? (
                                <span className="inline-flex items-center gap-1 rounded bg-accent-muted px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide text-accent">
                                  <Layers className="h-2.5 w-2.5" strokeWidth={1.75} />
                                  {lang === "ru" ? "Дополнение" : "Expansion"}
                                </span>
                              ) : (
                                <span className="rounded bg-surface-active px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-fg-muted">
                                  {lang === "ru" ? "База" : "Base"}
                                </span>
                              )}

                              {item.yearPublished && (
                                <span className="font-mono text-[11px] text-fg-muted tabular-nums">
                                  {item.yearPublished}
                                </span>
                              )}

                              {!item.isExpansion && item.expansionCount ? (
                                <span className="font-mono text-[11px] text-accent tabular-nums">
                                  +{item.expansionCount} {lang === "ru" ? "доп." : "exp"}
                                </span>
                              ) : null}
                            </div>

                            <h3 className="text-sm font-semibold leading-snug text-fg line-clamp-2">
                              {primaryTitle}
                            </h3>

                            {secondaryTitle && (
                              <p className="text-xs text-fg-muted line-clamp-1">
                                {secondaryTitle}
                              </p>
                            )}

                            {item.parentTitle && (
                              <p className="text-[11px] text-fg-subtle line-clamp-1">
                                {lang === "ru" ? "Для: " : "For: "}
                                {item.parentTitle}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                              {item.source}
                              {item.bggId ? ` · #${item.bggId}` : ""}
                            </span>
                            {(item.likesCount ?? 0) > 0 && (
                              <span
                                title={
                                  (lang === "ru" ? "Понравилось: " : "Liked by: ") +
                                  (item.likedByUsernames || []).map((u) => `@${u}`).join(", ")
                                }
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-rose-400"
                              >
                                <Heart className="h-3 w-3 fill-current" strokeWidth={1.75} />
                                <span>{item.likesCount}</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {!item.alreadyOnShelf && !item.isExpansion && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleImport(item, true)}
                                className="rounded-md border border-border px-2.5 py-1.5 text-xs text-fg-muted hover:border-border-strong hover:text-fg transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {lang === "ru" ? "Хочу" : "Wishlist"}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={Boolean(item.alreadyOnShelf) || isBusy}
                              onClick={() => handleImport(item, false)}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors shrink-0",
                                item.alreadyOnShelf
                                  ? "border border-border bg-bg text-fg-muted"
                                  : "bg-accent text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
                              )}
                            >
                              {isBusy ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  <span>{t("importing")}</span>
                                </>
                              ) : item.alreadyOnShelf ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-success" />
                                  <span>{t("alreadyOnShelf")}</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                                  <span>{t("importOneClick")}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer bar with direct BGG lookup hint */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-4 py-2.5 text-xs text-fg-subtle">
              <span>
                {lang === "ru"
                  ? "Вставьте ссылку или ID с BGG, чтобы подтянуть все дополнения."
                  : "Paste a BGG URL or numeric ID to fetch every official expansion."}
              </span>
              {trimmedQuery.length >= 2 && (
                <a
                  href={bggSearchHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-fg-muted hover:text-accent transition-colors"
                >
                  <span>
                    {lang === "ru" ? `Найти на BGG` : `Find “${trimmedQuery.slice(0, 24)}” on BGG`}
                  </span>
                  <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                </a>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
