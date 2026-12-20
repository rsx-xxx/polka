"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search, Loader2, Plus, Check, Sparkles, X } from "lucide-react";
import { useUI } from "@/lib/i18n";
import type { ImportSearchCandidate } from "@/lib/importers/types";

interface CandidateWithStatus extends ImportSearchCandidate {
  alreadyOnShelf?: boolean;
}

export function CmdImportModal({ enabled }: { enabled: boolean }) {
  const { cmdOpen, setCmdOpen, t, lang } = useUI();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CandidateWithStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingKey, setImportingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!cmdOpen || !enabled) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/import/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          setResults(data.results || []);
        }
      } finally {
        setLoading(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query, cmdOpen, enabled]);

  if (!enabled) return null;

  const handleImport = async (item: CandidateWithStatus) => {
    setImportingKey(item.key);
    setFeedback(null);
    try {
      const res = await fetch("/api/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bggId: item.bggId,
          teseraAlias: item.teseraAlias,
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
      setFeedback(
        lang === "ru"
          ? `Добавлено: ${data.expansionsImported ?? 0} доп. и ${data.rulebooksImported ?? 0} правил найдено`
          : `Added with ${data.expansionsImported ?? 0} expansions & ${data.rulebooksImported ?? 0} rulebooks`
      );
      router.refresh();
    } finally {
      setImportingKey(null);
    }
  };

  return (
    <AnimatePresence>
      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setCmdOpen(false)}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={{ type: "spring", stiffness: 460, damping: 34 }}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border border-border-strong bg-surface shadow-2xl"
          >
            {/* Search input */}
            <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-accent shrink-0" />
              ) : (
                <Search className="h-4 w-4 text-fg-subtle shrink-0" strokeWidth={1.5} />
              )}
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("importCmdHint")}
                className="w-full bg-transparent text-sm text-fg placeholder:text-fg-subtle outline-none"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="rounded-md p-1 text-fg-subtle hover:text-fg cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            {feedback && (
              <div className="flex items-center gap-2 border-b border-border bg-accent-muted px-4 py-2 text-xs text-accent">
                <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span>{feedback}</span>
              </div>
            )}

            {/* Results list */}
            <div className="max-h-[56vh] overflow-y-auto divide-y divide-border">
              {results.length === 0 && query.trim().length < 2 && (
                <div className="px-4 py-8 text-center text-xs text-fg-subtle space-y-1.5">
                  <p>
                    {lang === "ru"
                      ? "Ищите на русском или английском: «Дюна Империя», «Brass Birmingham», «Nemesis» или вставьте ID BGG."
                      : "Type any title in English or Russian (e.g. Brass Birmingham, Dune Imperium, Nemesis) or paste a BGG URL/ID."}
                  </p>
                  <p className="font-mono text-[11px] text-fg-subtle/80">
                    BGG Metadata + Tesera RU Localization + Auto-Rulebook PDF Linker
                  </p>
                </div>
              )}

              {results.map((item) => {
                const isBusy = importingKey === item.key;
                return (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-hover transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-bg-subtle">
                        {item.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.coverUrl}
                            alt={item.titleEn}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-fg-subtle">
                            BOX
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-medium text-fg">
                            {lang === "ru" && item.titleRu ? item.titleRu : item.titleEn}
                          </p>
                          {item.yearPublished && (
                            <span className="font-mono text-[11px] text-fg-subtle tabular-nums">
                              {item.yearPublished}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          {item.titleRu && item.titleEn && item.titleRu !== item.titleEn && (
                            <span className="truncate text-xs text-fg-muted">
                              {lang === "ru" ? item.titleEn : item.titleRu}
                            </span>
                          )}
                          <span className="rounded border border-border bg-bg-subtle px-1.5 py-0.2 font-mono text-[10px] uppercase text-fg-subtle">
                            {item.source}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(item.alreadyOnShelf) || isBusy}
                      onClick={() => handleImport(item)}
                      className={
                        item.alreadyOnShelf
                          ? "inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs text-fg-subtle shrink-0"
                          : "inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 transition-opacity shrink-0 cursor-pointer disabled:opacity-50"
                      }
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
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
