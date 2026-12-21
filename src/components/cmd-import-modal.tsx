"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search, Loader2, Plus, Check, X, ExternalLink, Layers, Heart, ImagePlus, Sparkles } from "lucide-react";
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

  // Custom game creation tab state
  const [customMode, setCustomMode] = useState(false);
  const [cTitleEn, setCTitleEn] = useState("");
  const [cTitleRu, setCTitleRu] = useState("");
  const [cMinP, setCMinP] = useState("2");
  const [cMaxP, setCMaxP] = useState("4");
  const [cTime, setCTime] = useState("45");
  const [cWeight, setCWeight] = useState("2.0");
  const [cYear, setCYear] = useState("");
  const [cDesc, setCDesc] = useState("");
  const [cTelegramUrl, setCTelegramUrl] = useState("");
  const [cRemoteCover, setCRemoteCover] = useState<string | null>(null);
  const [cSuggestedImgs, setCSuggestedImgs] = useState<string[]>([]);
  const [cGalleryUrls, setCGalleryUrls] = useState<string[]>([]);
  const [cFetchingTg, setCFetchingTg] = useState(false);
  const [cCover, setCCover] = useState<File | null>(null);
  const [cRulesPdf, setCRulesPdf] = useState<File | null>(null);
  const [cRulesPdfUrl, setCRulesPdfUrl] = useState("");
  const [cRulesVideoUrl, setCRulesVideoUrl] = useState("");
  const [cSaving, setCSaving] = useState(false);
  const [createdCustom, setCreatedCustom] = useState<{
    titleEn: string;
    minPlayers: number;
    maxPlayers: number;
    playTimeMin: number;
    yearPublished: number | null;
    descEn: string | null;
  } | null>(null);

  useEffect(() => {
    if (!cmdOpen || !enabled) return;
    const trimmed = cmdQuery.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return;
    }

    // If user pasted a Telegram channel/post link directly in the main search bar,
    // switch smoothly into Custom Game mode and auto-fetch it!
    if (/^(https?:\/\/)?(t\.me|telegram\.me)\/[a-z0-9_]+(\/\d+)?\/?$/i.test(trimmed) || /^@[a-z0-9_]{3,64}$/i.test(trimmed)) {
      setCustomMode(true);
      setCTelegramUrl(trimmed);
      setCmdQuery("");
      setResults([]);
      void fetchTelegramLinkValue(trimmed);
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
            ? `Добавлено в вишлист: ${item.titleEn || item.titleRu}`
            : `Added to Wishlist: ${item.titleEn}`
        );
      } else if (data.markedOwned) {
        setFeedback(
          lang === "ru"
            ? `Отмечено как «Есть на полке»: ${item.titleEn || item.titleRu}`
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

  const fetchTelegramLinkValue = async (inputVal: string) => {
    const clean = inputVal.trim();
    if (!clean) return;
    setCFetchingTg(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/import/telegram-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Could not fetch from Telegram");
        return;
      }
      setCTelegramUrl(data.telegramUrl || clean);
      if (data.titleEn) setCTitleEn((prev) => prev || data.titleEn);
      if (data.titleRu) setCTitleRu((prev) => prev || data.titleRu);
      if (data.description) setCDesc((prev) => prev || data.description);
      if (data.coverUrl) setCRemoteCover(data.coverUrl);
      if (data.rulesPdfUrl) setCRulesPdfUrl((prev) => prev || data.rulesPdfUrl);
      if (data.rulesVideoUrl) setCRulesVideoUrl((prev) => prev || data.rulesVideoUrl);
      if (Array.isArray(data.suggestedImages) && data.suggestedImages.length > 0) {
        setCSuggestedImgs(data.suggestedImages);
        setCGalleryUrls(
          data.suggestedImages.filter((u: string) => u !== data.coverUrl).slice(0, 6)
        );
      }
      const extras = [
        data.rulesPdfTitle ? `PDF: ${data.rulesPdfTitle}` : null,
        data.rulesVideoUrl ? (lang === "ru" ? "видео найдено" : "video found") : null,
        data.suggestedImages?.length ? `${data.suggestedImages.length} фото` : null,
      ].filter(Boolean);
      setFeedback(
        lang === "ru"
          ? `Подтянуто из Telegram${extras.length ? ` (${extras.join(" · ")})` : ""}`
          : `Fetched from Telegram${extras.length ? ` (${extras.join(" · ")})` : ""}`
      );
    } catch {
      setFeedback(lang === "ru" ? "Ошибка сети" : "Network error");
    } finally {
      setCFetchingTg(false);
    }
  };

  const handleFetchTelegramLink = () => fetchTelegramLinkValue(cTelegramUrl);

  const handleCreateCustom = async (e: React.FormEvent, wishlist = false) => {
    e.preventDefault();
    if (!cTitleEn.trim() && !cTitleRu.trim()) return;
    setCSaving(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.set("titleEn", cTitleEn.trim());
      fd.set("titleRu", cTitleRu.trim());
      fd.set("minPlayers", cMinP);
      fd.set("maxPlayers", cMaxP);
      fd.set("playTimeMin", cTime);
      fd.set("weight", cWeight);
      if (cYear.trim()) fd.set("yearPublished", cYear.trim());
      if (cDesc.trim()) fd.set("description", cDesc.trim());
      if (cTelegramUrl.trim()) fd.set("telegramUrl", cTelegramUrl.trim());
      if (cRemoteCover && !cCover) fd.set("remoteCoverUrl", cRemoteCover);
      if (cGalleryUrls.length > 0) {
        fd.set("galleryUrls", JSON.stringify(cGalleryUrls.filter((u) => u !== cRemoteCover)));
      }
      fd.set("wishlist", String(wishlist));
      if (cCover) fd.set("cover", cCover);
      if (cRulesPdf) fd.set("rulesPdf", cRulesPdf);
      if (cRulesPdfUrl.trim()) fd.set("rulesPdfUrl", cRulesPdfUrl.trim());
      if (cRulesVideoUrl.trim()) fd.set("rulesVideoUrl", cRulesVideoUrl.trim());

      const res = await fetch("/api/games/custom", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Could not create custom game");
        return;
      }
      setCreatedCustom(data.game);
      setFeedback(
        lang === "ru"
          ? `Своя игра добавлена на полку: ${data.game.titleEn || data.game.titleRu}`
          : `Custom game added to shelf: ${data.game.titleEn}`
      );
      setCTitleEn("");
      setCTitleRu("");
      setCDesc("");
      setCTelegramUrl("");
      setCRemoteCover(null);
      setCSuggestedImgs([]);
      setCGalleryUrls([]);
      setCCover(null);
      setCRulesPdf(null);
      setCRulesPdfUrl("");
      setCRulesVideoUrl("");
      router.refresh();
    } finally {
      setCSaving(false);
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
            {/* Search input bar + Custom Game mode toggle */}
            <div className="flex items-center gap-3 border-b border-border bg-surface px-4 py-3.5">
              {!customMode ? (
                <>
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
                </>
              ) : (
                <div className="flex items-center gap-2 w-full">
                  <Sparkles className="h-4 w-4 text-accent shrink-0" />
                  <span className="text-sm font-medium text-fg">
                    {lang === "ru" ? "Добавить свою игру на полку" : "Add Custom Game to Shelf"}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setCustomMode((v) => !v);
                  setFeedback(null);
                  setCreatedCustom(null);
                }}
                className={cn(
                  "shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                  customMode
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-border-strong bg-bg text-fg-muted hover:text-fg hover:border-accent"
                )}
              >
                {customMode
                  ? lang === "ru"
                    ? "← Поиск BGG/Tesera"
                    : "← Search BGG/Tesera"
                  : lang === "ru"
                    ? "+ Своя игра"
                    : "+ Custom game"}
              </button>
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                className="rounded p-1 text-fg-muted hover:text-fg cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            {feedback && (
              <div className="border-b border-border bg-accent-muted px-4 py-2 font-mono text-xs text-accent flex flex-wrap items-center justify-between gap-2">
                <span>{feedback}</span>
                {createdCustom && (
                  <button
                    type="button"
                    onClick={() => {
                      const summary = [
                        `Name: ${createdCustom.titleEn}`,
                        createdCustom.yearPublished ? `Year: ${createdCustom.yearPublished}` : null,
                        `Players: ${createdCustom.minPlayers}-${createdCustom.maxPlayers}`,
                        `Playing Time: ${createdCustom.playTimeMin} min`,
                        createdCustom.descEn ? `Description: ${createdCustom.descEn}` : null,
                      ]
                        .filter(Boolean)
                        .join("\n");
                      navigator.clipboard?.writeText(summary).catch(() => {});
                      window.open("https://boardgamegeek.com/item/create/boardgame", "_blank", "noopener");
                    }}
                    className="inline-flex items-center gap-1 rounded bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg hover:opacity-90 cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{lang === "ru" ? "Отправить на BGG (скопирует данные)" : "Submit to BGG (copies details)"}</span>
                  </button>
                )}
              </div>
            )}

            {customMode && (
              <form onSubmit={(e) => handleCreateCustom(e, false)} className="p-4 sm:p-5 space-y-4">
                {/* Auto-fetch from Telegram author channel or rules post */}
                <div className="space-y-1">
                  <label className="text-[11px] text-fg-muted">
                    {lang === "ru"
                      ? "Telegram-канал автора или пост с правилами (@SnailDashaT, https://t.me/...)"
                      : "Author's Telegram channel or rules post (@SnailDashaT, https://t.me/...)"}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      value={cTelegramUrl}
                      onChange={(e) => setCTelegramUrl(e.target.value)}
                      placeholder="@SnailDashaT или https://t.me/RussianPoliticum/107"
                      className="flex-1 rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      disabled={cFetchingTg || !cTelegramUrl.trim()}
                      onClick={handleFetchTelegramLink}
                      className="inline-flex items-center gap-1.5 shrink-0 rounded-md border border-accent/50 bg-accent-muted px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent hover:text-accent-fg transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {cFetchingTg && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>{lang === "ru" ? "Подтянуть" : "Fetch"}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] text-fg-muted">
                      {lang === "ru" ? "Название (EN)" : "Title (EN)"}
                    </label>
                    <input
                      value={cTitleEn}
                      onChange={(e) => setCTitleEn(e.target.value)}
                      placeholder="My Homebrew Dungeon"
                      className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-fg-muted">
                      {lang === "ru" ? "Название (RU, опционально)" : "Title (RU, optional)"}
                    </label>
                    <input
                      value={cTitleRu}
                      onChange={(e) => setCTitleRu(e.target.value)}
                      placeholder="Своя настолка"
                      className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] text-fg-muted">Min P</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={cMinP}
                      onChange={(e) => setCMinP(e.target.value)}
                      className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-fg-muted">Max P</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={cMaxP}
                      onChange={(e) => setCMaxP(e.target.value)}
                      className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-fg-muted">{lang === "ru" ? "Время (м)" : "Time (m)"}</label>
                    <input
                      type="number"
                      min={5}
                      max={1200}
                      value={cTime}
                      onChange={(e) => setCTime(e.target.value)}
                      className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-fg-muted">{lang === "ru" ? "Вес (0-5)" : "Weight"}</label>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={5}
                      value={cWeight}
                      onChange={(e) => setCWeight(e.target.value)}
                      className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-fg-muted">{lang === "ru" ? "Год" : "Year"}</label>
                    <input
                      type="number"
                      min={1900}
                      max={2100}
                      value={cYear}
                      onChange={(e) => setCYear(e.target.value)}
                      placeholder="2026"
                      className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-fg-muted">
                    {lang === "ru" ? "Описание / заметки" : "Description / notes"}
                  </label>
                  <textarea
                    rows={5}
                    value={cDesc}
                    onChange={(e) => setCDesc(e.target.value)}
                    placeholder={lang === "ru" ? "Коротко об игре, сеттинге и основных механиках..." : "Short summary of the game, theme, and core loop..."}
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent resize-y min-h-[104px]"
                  />
                </div>

                {/* Live Game Card Preview */}
                {(cTitleEn.trim() || cTitleRu.trim() || cRemoteCover || cCover) && (
                  <div className="rounded-lg border border-border bg-surface/80 p-3 space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-fg-subtle">
                      {lang === "ru" ? "Предпросмотр карточки" : "Card preview"}
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-border-strong bg-bg-subtle">
                        {cCover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={URL.createObjectURL(cCover)}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : cRemoteCover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cRemoteCover}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-fg-subtle">
                            BOX
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-sm font-semibold text-fg truncate">
                          {(lang === "ru" ? cTitleRu || cTitleEn : cTitleEn || cTitleRu) || "Untitled"}
                        </div>
                        <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-fg-muted">
                          <span>👥 {cMinP}–{cMaxP}P</span>
                          <span>· ⏱ {cTime}m</span>
                          <span>· ⚖️ {cWeight}</span>
                          {cYear.trim() && <span>· {cYear.trim()}</span>}
                        </div>
                        {cDesc.trim() && (
                          <p className="text-[11px] text-fg-subtle line-clamp-2">
                            {cDesc.trim()}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Recommended Rules (PDF & YouTube Video) */}
                <div className="rounded-lg border border-border bg-surface/60 p-3 space-y-2">
                  <div className="text-[11px] font-medium text-fg">
                    {lang === "ru"
                      ? "📖 Правила и видео-разбор (рекомендуем добавить)"
                      : "📖 PDF rules & video tutorial (recommended)"}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          value={cRulesPdfUrl}
                          onChange={(e) => setCRulesPdfUrl(e.target.value)}
                          placeholder={lang === "ru" ? "Ссылка на PDF правил..." : "PDF rules URL..."}
                          className="min-w-0 flex-1 rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                        />
                        <label className="shrink-0 rounded-md border border-border-strong bg-bg px-2 py-1.5 text-[11px] text-fg-muted hover:border-accent hover:text-accent cursor-pointer">
                          {cRulesPdf ? "PDF ✓" : "PDF ↑"}
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            onChange={(e) => setCRulesPdf(e.target.files?.[0] || null)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                    <input
                      value={cRulesVideoUrl}
                      onChange={(e) => setCRulesVideoUrl(e.target.value)}
                      placeholder={lang === "ru" ? "Ссылка на YouTube видеоправила..." : "YouTube how-to-play URL..."}
                      className="w-full rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                    />
                  </div>
                </div>

                {cSuggestedImgs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-fg-muted">
                      <span>
                        {lang === "ru"
                          ? `Фото из Telegram-канала (${cSuggestedImgs.length}) — выберите обложку и галерею`
                          : `Photos from Telegram channel (${cSuggestedImgs.length}) — pick cover & gallery`}
                      </span>
                      <span className="font-mono text-[10px] text-accent">
                        {lang === "ru" ? `В галерее: ${cGalleryUrls.length}` : `Gallery: ${cGalleryUrls.length}`}
                      </span>
                    </div>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {cSuggestedImgs.map((imgUrl) => {
                        const isCover = cRemoteCover === imgUrl && !cCover;
                        const inGallery = cGalleryUrls.includes(imgUrl);
                        return (
                          <div
                            key={imgUrl}
                            className={cn(
                              "relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-all",
                              isCover
                                ? "border-accent"
                                : inGallery
                                  ? "border-emerald-500/70"
                                  : "border-border opacity-60 hover:opacity-100"
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imgUrl}
                              alt=""
                              onClick={() => {
                                if (isCover) return;
                                setCGalleryUrls((prev) =>
                                  prev.includes(imgUrl)
                                    ? prev.filter((u) => u !== imgUrl)
                                    : [...prev, imgUrl]
                                );
                              }}
                              className="h-full w-full object-cover cursor-pointer"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setCCover(null);
                                setCRemoteCover(imgUrl);
                                setCGalleryUrls((prev) => prev.filter((u) => u !== imgUrl));
                              }}
                              className={cn(
                                "absolute bottom-0 inset-x-0 py-0.5 text-[9px] font-mono text-center cursor-pointer",
                                isCover
                                  ? "bg-accent text-accent-fg font-semibold"
                                  : "bg-black/70 text-white hover:bg-accent hover:text-accent-fg"
                              )}
                            >
                              {isCover
                                ? lang === "ru"
                                  ? "Обложка"
                                  : "Cover"
                                : lang === "ru"
                                  ? "На обложку"
                                  : "Set cover"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs text-fg hover:border-accent cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5 text-accent" />
                    <span className="truncate max-w-[200px]">
                      {cCover
                        ? cCover.name
                        : lang === "ru"
                          ? "Загрузить обложку"
                          : "Upload cover image"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setCCover(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cSaving || (!cTitleEn.trim() && !cTitleRu.trim())}
                      onClick={(e) => handleCreateCustom(e, true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-fg hover:border-accent cursor-pointer disabled:opacity-50"
                    >
                      <Heart className="h-3.5 w-3.5" />
                      <span>{lang === "ru" ? "В вишлист" : "Wishlist"}</span>
                    </button>
                    <button
                      type="submit"
                      disabled={cSaving || (!cTitleEn.trim() && !cTitleRu.trim())}
                      className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
                    >
                      {cSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                      <span>{lang === "ru" ? "Добавить на полку" : "Add to shelf"}</span>
                    </button>
                  </div>
                </div>
              </form>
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
