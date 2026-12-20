"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Star,
  Plus,
  Layers,
  Calculator,
  ArrowUpRight,
  RotateCcw,
  Loader2,
  Check,
  ExternalLink,
  Dices,
} from "lucide-react";
import { useUI } from "@/lib/i18n";
import type { PublicUser } from "@/lib/auth";
import type { ShelfGameDTO } from "@/lib/queries";
import type { GameNightEvent, PlayResult } from "@/db/schema";
import { cn, formatPlayers, formatWeight } from "@/lib/utils";
import { GameDetailDrawer } from "./game-drawer";
import { CmdImportModal, type CandidateWithStatus } from "./cmd-import-modal";

interface PlayHistoryItem {
  id: number;
  gameId: number;
  playedAt: Date;
  durationMin: number | null;
  expansionsUsed: string[];
  notes: string | null;
  gameSlug: string;
  gameTitleEn: string;
  gameTitleRu: string | null;
  gameCoverUrl: string | null;
  results: Array<
    PlayResult & {
      playerName: string;
      avatarColor: string;
    }
  >;
}

export function ShelfExplorer({
  owner,
  currentUser,
  games,
  plays,
  events,
}: {
  owner: PublicUser;
  currentUser: PublicUser | null;
  games: ShelfGameDTO[];
  plays: PlayHistoryItem[];
  events: GameNightEvent[];
}) {
  const { lang, t, pick, openCmdWithQuery } = useUI();
  const router = useRouter();
  const isOwner = currentUser?.id === owner.id;

  const [activeTab, setActiveTab] = useState<"shelf" | "plays" | "nights">("shelf");
  const [selectedGameSlug, setSelectedGameSlug] = useState<string | null>(null);

  // Instant Shelf Filter State
  const [search, setSearch] = useState("");
  const [playerCount, setPlayerCount] = useState<number | null>(null);
  const [maxTime, setMaxTime] = useState<number | null>(null);
  const [weightBand, setWeightBand] = useState<"all" | "light" | "medium" | "heavy">("all");
  const [mechanic, setMechanic] = useState<string>("");
  const [onlyRuRules, setOnlyRuRules] = useState(false);
  const [onlyWithExpansions, setOnlyWithExpansions] = useState(false);
  const [onlyFavourite, setOnlyFavourite] = useState(false);
  const [onlyUnplayed, setOnlyUnplayed] = useState(false);

  // Inline quick-import suggestions when typing on main page with no shelf matches
  const [inlineCandidates, setInlineCandidates] = useState<CandidateWithStatus[]>([]);
  const [inlineLoading, setInlineLoading] = useState(false);
  const [inlineImportingKey, setInlineImportingKey] = useState<string | null>(null);
  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);

  // Host Game Night modal
  const [creatingNight, setCreatingNight] = useState(false);
  const [nightTitle, setNightTitle] = useState("");
  const [nightDate, setNightDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    d.setHours(19, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [nightPlayers, setNightPlayers] = useState(4);
  const [nightLocation, setNightLocation] = useState("");
  const [nightNotes, setNightNotes] = useState("");

  const allMechanics = useMemo(() => {
    const set = new Set<string>();
    games.forEach((g) => g.mechanics.forEach((m) => set.add(m)));
    return Array.from(set).sort();
  }, [games]);

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games.filter((g) => {
      const ownedExps = g.expansions.filter((e) => e.isOwned);
      const effectiveMinP = Math.min(g.minPlayers, ...ownedExps.map((e) => e.minPlayers));
      const effectiveMaxP = Math.max(g.maxPlayers, ...ownedExps.map((e) => e.maxPlayers));

      if (q) {
        const expText = ownedExps.map((e) => `${e.titleEn} ${e.titleRu || ""}`).join(" ");
        const hay = `${g.titleEn} ${g.titleRu || ""} ${g.mechanics.join(" ")} ${expText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (playerCount !== null) {
        if (playerCount === 6) {
          if (effectiveMaxP < 6) return false;
        } else if (playerCount < effectiveMinP || playerCount > effectiveMaxP) {
          return false;
        }
      }

      if (maxTime !== null && g.minPlayTime > maxTime) {
        return false;
      }

      if (weightBand === "light" && (g.weight <= 0 || g.weight >= 2.2)) return false;
      if (weightBand === "medium" && (g.weight < 2.2 || g.weight > 3.3)) return false;
      if (weightBand === "heavy" && g.weight <= 3.3) return false;

      if (mechanic && !g.mechanics.includes(mechanic)) return false;

      if (onlyRuRules) {
        const hasRu =
          g.rulebooks.some((r) => r.language === "ru") ||
          ownedExps.some((e) => e.rulebooks.some((r) => r.language === "ru"));
        if (!hasRu) return false;
      }

      if (onlyWithExpansions && ownedExps.length === 0) return false;

      const gameTags = Array.isArray(g.tags) ? g.tags : [];
      if (onlyFavourite && !gameTags.includes("favourite")) return false;
      if (onlyUnplayed && !(gameTags.includes("unplayed") || g.playsCount === 0)) return false;

      return true;
    });
  }, [
    games,
    search,
    playerCount,
    maxTime,
    weightBand,
    mechanic,
    onlyRuRules,
    onlyWithExpansions,
    onlyFavourite,
    onlyUnplayed,
  ]);

  const trimmedSearch = search.trim();
  const shouldFetchInline =
    activeTab === "shelf" && isOwner && trimmedSearch.length >= 2 && filteredGames.length === 0;

  useEffect(() => {
    if (!shouldFetchInline) {
      setInlineCandidates([]);
      setInlineLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setInlineLoading(true);
      setInlineFeedback(null);
      try {
        const res = await fetch(`/api/import/search?q=${encodeURIComponent(trimmedSearch)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          setInlineCandidates(data.results || []);
        }
      } catch {
        // aborted
      } finally {
        setInlineLoading(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [shouldFetchInline, trimmedSearch]);

  const handleInlineImport = async (item: CandidateWithStatus) => {
    setInlineImportingKey(item.key);
    setInlineFeedback(null);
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
        setInlineFeedback(data.error || "Import failed");
        return;
      }
      setInlineCandidates((prev) =>
        prev.map((r) => (r.key === item.key ? { ...r, alreadyOnShelf: true } : r))
      );
      setInlineFeedback(
        lang === "ru"
          ? `Добавлено на полку: ${item.titleRu || item.titleEn}`
          : `Added to shelf: ${item.titleEn}`
      );
      router.refresh();
    } finally {
      setInlineImportingKey(null);
    }
  };

  const hasActiveFilters =
    Boolean(search) ||
    playerCount !== null ||
    maxTime !== null ||
    weightBand !== "all" ||
    Boolean(mechanic) ||
    onlyRuRules ||
    onlyWithExpansions ||
    onlyFavourite ||
    onlyUnplayed;

  const resetFilters = () => {
    setSearch("");
    setPlayerCount(null);
    setMaxTime(null);
    setWeightBand("all");
    setMechanic("");
    setOnlyRuRules(false);
    setOnlyWithExpansions(false);
    setOnlyFavourite(false);
    setOnlyUnplayed(false);
  };

  const handlePickRandom = () => {
    if (filteredGames.length === 0) return;
    const choice = filteredGames[Math.floor(Math.random() * filteredGames.length)];
    setSelectedGameSlug(choice.slug);
  };

  // Player Leaderboard & Game Stats computed cleanly from Play Log
  const leaderboard = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        color: string;
        plays: number;
        wins: number;
        factions: Map<string, number>;
      }
    >();

    for (const p of plays) {
      for (const r of p.results) {
        const cur = map.get(r.playerName) || {
          name: r.playerName,
          color: r.avatarColor,
          plays: 0,
          wins: 0,
          factions: new Map(),
        };
        cur.plays += 1;
        if (r.isWinner) cur.wins += 1;
        if (r.roleOrFaction) {
          cur.factions.set(r.roleOrFaction, (cur.factions.get(r.roleOrFaction) || 0) + 1);
        }
        map.set(r.playerName, cur);
      }
    }

    return Array.from(map.values())
      .map((entry) => {
        const favFaction = Array.from(entry.factions.entries()).sort(
          (a, b) => b[1] - a[1]
        )[0]?.[0];
        return {
          ...entry,
          winRate: entry.plays > 0 ? Math.round((entry.wins / entry.plays) * 100) : 0,
          favFaction,
        };
      })
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate);
  }, [plays]);

  const activeGame = useMemo(
    () => games.find((g) => g.slug === selectedGameSlug) || null,
    [games, selectedGameSlug]
  );

  const handleCreateNight = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: nightTitle,
        scheduledAt: new Date(nightDate).toISOString(),
        targetPlayers: nightPlayers,
        location: nightLocation,
        notes: nightNotes,
      }),
    });
    if (!res.ok) return;
    const { event } = await res.json();
    setCreatingNight(false);
    router.push(`/night/${event.slug}`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-7 sm:py-10 space-y-7">
      {/* Editorial Shelf Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 border-b border-border pb-5">
        <div className="flex items-center gap-4">
          {owner.avatarUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={owner.avatarUrl}
              alt={owner.displayName}
              className="h-12 w-12 rounded-full object-cover border border-border-strong shrink-0"
            />
          )}
          <div className="space-y-1.5">
            <div className="flex items-baseline gap-3">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fg">
                {owner.displayName}
              </h1>
              <span className="font-mono text-xs text-fg-subtle">@{owner.username}</span>
            </div>
            {pick(owner.bioEn, owner.bioRu) && (
              <p className="text-sm text-fg-muted max-w-2xl leading-relaxed">
                {pick(owner.bioEn, owner.bioRu)}
              </p>
            )}
          </div>
        </div>

        {/* Clean Underline Navigation Tabs */}
        <nav className="flex items-center gap-6 self-start sm:self-auto -mb-[21px]">
          {(
            [
              { id: "shelf", label: t("shelf"), count: games.length },
              { id: "plays", label: t("plays"), count: plays.length },
              { id: "nights", label: t("nights"), count: events.length },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-baseline gap-2 border-b-2 pb-3 text-sm transition-colors cursor-pointer",
                  active
                    ? "border-accent text-fg font-medium"
                    : "border-transparent text-fg-muted hover:text-fg"
                )}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] text-fg-subtle tabular-nums">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* TAB 1: PUBLIC SHELF GALLERY */}
      {activeTab === "shelf" && (
        <div className="space-y-6">
          {/* Sleek Hairline Filter Strip */}
          <div className="space-y-3 border-b border-border pb-5">
            <div className="flex flex-col md:flex-row gap-3">
              {/* Main Search Input */}
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-fg-subtle"
                  strokeWidth={1.75}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                  className="w-full rounded-lg border border-border bg-surface pl-10 pr-3.5 py-2 text-sm text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong transition-colors"
                />
              </div>

              {/* Exact Player Count Segmented Bar */}
              <div className="flex items-center gap-0.5 overflow-x-auto rounded-lg border border-border bg-surface p-1 font-mono text-xs tabular-nums">
                <button
                  type="button"
                  onClick={() => setPlayerCount(null)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-sans cursor-pointer shrink-0 transition-colors",
                    playerCount === null
                      ? "bg-surface-active text-fg font-medium"
                      : "text-fg-muted hover:text-fg"
                  )}
                >
                  {t("playersAny")}
                </button>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPlayerCount(playerCount === n ? null : n)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs cursor-pointer shrink-0 transition-colors",
                      playerCount === n
                        ? "bg-accent text-accent-fg font-semibold"
                        : "text-fg-muted hover:text-fg"
                    )}
                  >
                    {n === 6 ? "6+" : `${n}P`}
                  </button>
                ))}
              </div>
            </div>

            {/* Secondary Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { label: "≤ 45m", val: 45 },
                  { label: "≤ 90m", val: 90 },
                  { label: "≤ 120m", val: 120 },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setMaxTime(maxTime === opt.val ? null : opt.val)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums cursor-pointer transition-colors",
                      maxTime === opt.val
                        ? "border-accent bg-accent-muted text-accent"
                        : "border-border bg-bg text-fg-muted hover:text-fg hover:border-border-strong"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}

                <select
                  value={weightBand}
                  onChange={(e) =>
                    setWeightBand(e.target.value as "all" | "light" | "medium" | "heavy")
                  }
                  className="rounded-md border border-border bg-bg px-2.5 py-1 text-xs text-fg-muted outline-none hover:text-fg hover:border-border-strong"
                >
                  <option value="all">{t("weightAny")}</option>
                  <option value="light">{t("weightLight")}</option>
                  <option value="medium">{t("weightMedium")}</option>
                  <option value="heavy">{t("weightHeavy")}</option>
                </select>

                {allMechanics.length > 0 && (
                  <select
                    value={mechanic}
                    onChange={(e) => setMechanic(e.target.value)}
                    className="max-w-[170px] rounded-md border border-border bg-bg px-2.5 py-1 text-xs text-fg-muted outline-none hover:text-fg hover:border-border-strong"
                  >
                    <option value="">
                      {lang === "ru" ? "Все механики" : "All mechanics"}
                    </option>
                    {allMechanics.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => setOnlyRuRules((v) => !v)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                    onlyRuRules
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-bg text-fg-muted hover:text-fg hover:border-border-strong"
                  )}
                >
                  {t("hasRuRules")}
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyWithExpansions((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                    onlyWithExpansions
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-bg text-fg-muted hover:text-fg hover:border-border-strong"
                  )}
                >
                  <Layers className="h-3 w-3" strokeWidth={1.75} />
                  <span>{t("hasExpansions")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyFavourite((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                    onlyFavourite
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-bg text-fg-muted hover:text-fg hover:border-border-strong"
                  )}
                >
                  <Star className={cn("h-3 w-3", onlyFavourite && "fill-current")} strokeWidth={1.75} />
                  <span>{lang === "ru" ? "Избранное" : "Favourite"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyUnplayed((v) => !v)}
                  className={cn(
                    "rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                    onlyUnplayed
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-bg text-fg-muted hover:text-fg hover:border-border-strong"
                  )}
                >
                  {lang === "ru" ? "Не играно" : "Unplayed"}
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-fg-subtle hover:text-fg cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                    <span>{t("resetFilters")}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {filteredGames.length > 1 && (
                  <button
                    type="button"
                    onClick={handlePickRandom}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-xs text-fg-muted hover:text-accent hover:border-border-strong cursor-pointer transition-colors"
                    title={lang === "ru" ? "Случайная игра из отфильтрованных" : "Pick a random game from filtered results"}
                  >
                    <Dices className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>{lang === "ru" ? "Случайная" : "Pick"}</span>
                  </button>
                )}
                <span className="font-mono text-xs text-fg-subtle tabular-nums">
                  {filteredGames.length} {t("gamesCount")}
                </span>
              </div>
            </div>
          </div>

          {/* Box Art Gallery Grid OR Inline Search-to-Add Suggestions */}
          {filteredGames.length === 0 ? (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-surface px-5 py-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-fg">
                    {trimmedSearch
                      ? lang === "ru"
                        ? `На полке нет «${trimmedSearch}»`
                        : `“${trimmedSearch}” isn’t on this shelf yet`
                      : t("noMatches")}
                  </p>
                  {isOwner && trimmedSearch.length >= 2 && (
                    <p className="text-xs text-fg-muted">
                      {lang === "ru"
                        ? "Доступные варианты из BGG и Tesera показаны ниже — можно добавить в 1 клик."
                        : "Available matches from BGG & Tesera appear below — add any box in one click."}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="rounded-md border border-border-strong bg-bg px-3 py-1.5 text-xs text-fg hover:bg-surface-hover cursor-pointer"
                    >
                      {t("clearFilters")}
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => openCmdWithQuery(trimmedSearch)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg cursor-pointer hover:opacity-90"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                      <span>{t("addGame")}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Inline BGG + Tesera Catalog Suggestions directly underneath */}
              {isOwner && trimmedSearch.length >= 2 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs uppercase tracking-wider text-fg-muted">
                        {lang === "ru" ? "Добавить с BGG / Tesera" : "Add from BGG / Tesera"}
                      </span>
                      {inlineLoading && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                      )}
                    </div>
                    <a
                      href={`https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgame&q=${encodeURIComponent(trimmedSearch)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs text-fg-subtle hover:text-accent transition-colors"
                    >
                      <span>{lang === "ru" ? "Искать на BGG" : "Search on BGG"}</span>
                      <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                    </a>
                  </div>

                  {inlineFeedback && (
                    <div className="rounded-md border border-accent/40 bg-accent-muted px-3.5 py-2 font-mono text-xs text-accent">
                      {inlineFeedback}
                    </div>
                  )}

                  {inlineCandidates.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {inlineCandidates.map((item) => {
                        const isBusy = inlineImportingKey === item.key;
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
                              "flex flex-col justify-between gap-3 rounded-lg border p-3.5 bg-surface transition-colors",
                              item.isExpansion
                                ? "border-accent/40 hover:border-accent/70"
                                : "border-border hover:border-border-strong"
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
                                    <span className="inline-flex items-center gap-1 rounded bg-accent-muted px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase text-accent">
                                      <Layers className="h-2.5 w-2.5" strokeWidth={1.75} />
                                      {lang === "ru" ? "Доп." : "Exp"}
                                    </span>
                                  ) : (
                                    <span className="rounded bg-surface-active px-1.5 py-0.5 font-mono text-[10px] uppercase text-fg-muted">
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
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                              <span className="font-mono text-[10px] uppercase text-fg-subtle">
                                {item.source}
                              </span>
                              <button
                                type="button"
                                disabled={Boolean(item.alreadyOnShelf) || isBusy}
                                onClick={() => handleInlineImport(item)}
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium shrink-0",
                                  item.alreadyOnShelf
                                    ? "border border-border bg-bg text-fg-muted"
                                    : "bg-accent text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
                                )}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : item.alreadyOnShelf ? (
                                  <Check className="h-3.5 w-3.5 text-success" />
                                ) : (
                                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                                )}
                                <span>
                                  {item.alreadyOnShelf ? t("alreadyOnShelf") : t("importOneClick")}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : !inlineLoading ? (
                    <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-fg-subtle">
                      {lang === "ru"
                        ? "Не нашлось в быстром поиске. Откройте BGG по ссылке выше, скопируйте URL или ID игры и вставьте в окно «Добавить» (⌘K)."
                        : "No instant matches. Open BGG via the link above, copy the game URL or ID, and paste it into Add Game (⌘K) to pull full metadata & expansions."}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {filteredGames.map((game) => {
                  const ownedExps = game.expansions.filter((e) => e.isOwned);
                  const hasExpansions = ownedExps.length > 0;
                  const maxWithExps = Math.max(
                    game.maxPlayers,
                    ...ownedExps.map((e) => e.maxPlayers)
                  );
                  const minWithExps = Math.min(
                    game.minPlayers,
                    ...ownedExps.map((e) => e.minPlayers)
                  );
                  const isBestAtFilteredCount =
                    playerCount !== null && game.bestPlayers.includes(playerCount);
                  const gameTags = Array.isArray(game.tags) ? game.tags : [];
                  const isFavourite = gameTags.includes("favourite");
                  const isTaggedUnplayed = gameTags.includes("unplayed");
                  const hasRu =
                    game.rulebooks.some((r) => r.language === "ru") ||
                    ownedExps.some((e) => e.rulebooks.some((r) => r.language === "ru"));

                  return (
                    <article
                      key={game.id}
                      onClick={() => setSelectedGameSlug(game.slug)}
                      className={cn(
                        "group flex flex-col overflow-hidden rounded-lg border bg-surface transition-colors cursor-pointer",
                        hasExpansions
                          ? "border-accent/55 border-t-2 border-t-accent hover:border-accent"
                          : "border-border hover:border-border-strong"
                      )}
                    >
                      {/* Box Cover Container */}
                      <div className="relative aspect-[4/4.1] w-full overflow-hidden bg-bg-subtle">
                        {game.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={game.coverUrl}
                            alt={game.titleEn}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center px-3 text-center font-mono text-xs text-fg-subtle">
                            {game.titleEn}
                          </div>
                        )}

                        {/* Minimal High-Contrast Corner Markers */}
                        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5 pointer-events-none">
                          <div className="flex flex-wrap gap-1.5">
                            {isFavourite && (
                              <span className="inline-flex items-center gap-1 rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent-fg">
                                <Star className="h-2.5 w-2.5 fill-current" />
                              </span>
                            )}
                            {isBestAtFilteredCount && (
                              <span className="inline-flex items-center gap-1 rounded bg-accent px-2 py-0.5 font-mono text-[10px] font-semibold text-accent-fg">
                                <Star className="h-2.5 w-2.5 fill-current" />
                                {t("bestAt")} {playerCount}
                              </span>
                            )}
                            {isTaggedUnplayed && (
                              <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-200">
                                {lang === "ru" ? "Новое" : "Unplayed"}
                              </span>
                            )}
                          </div>

                          {hasRu && (
                            <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-100">
                              RU
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Highlighted Expansion Strip when owned expansions exist */}
                      {hasExpansions && (
                        <div className="flex items-center gap-1.5 border-y border-accent/25 bg-accent-muted px-3.5 py-1.5 text-accent">
                          <Layers className="h-3 w-3 shrink-0" strokeWidth={2} />
                          <span className="font-mono text-[11px] font-semibold shrink-0 tabular-nums">
                            +{ownedExps.length} {lang === "ru" ? "ДОП." : ownedExps.length === 1 ? "EXP" : "EXPS"}
                          </span>
                          <span className="truncate text-[11px] text-fg-muted">
                            · {ownedExps.map((e) => pick(e.titleEn, e.titleRu)).join(", ")}
                          </span>
                        </div>
                      )}

                      {/* Crisp Editorial Card Body */}
                      <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                        <div className="space-y-1">
                          <h3 className="text-[15px] font-semibold tracking-tight text-fg leading-snug line-clamp-1 group-hover:text-accent transition-colors">
                            {pick(game.titleEn, game.titleRu)}
                          </h3>
                          {pick(game.taglineEn, game.taglineRu) && (
                            <p className="text-xs text-fg-muted line-clamp-2 leading-relaxed">
                              {pick(game.taglineEn, game.taglineRu)}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 font-mono text-[11px] text-fg-muted tabular-nums">
                          <span>{formatPlayers(minWithExps, maxWithExps)}P</span>
                          <span className="text-fg-subtle">·</span>
                          <span>{game.playTimeMin}m</span>
                          <span className="text-fg-subtle">·</span>
                          <span>{formatWeight(game.weight)}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Subtle offer to import even when partial shelf matches exist */}
              {isOwner && trimmedSearch.length >= 2 && (
                <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-4 py-3 text-xs">
                  <span className="text-fg-muted">
                    {lang === "ru"
                      ? `Ищете новую коробку «${trimmedSearch}» или дополнение?`
                      : `Looking to add “${trimmedSearch}” or an expansion?`}
                  </span>
                  <button
                    type="button"
                    onClick={() => openCmdWithQuery(trimmedSearch)}
                    className="inline-flex items-center gap-1 font-mono text-xs text-accent hover:underline cursor-pointer shrink-0"
                  >
                    <span>{lang === "ru" ? "Искать в BGG / Tesera →" : "Search BGG / Tesera →"}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PLAY HISTORY, STATS & LEADERBOARDS */}
      {activeTab === "plays" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-5">
            <div className="rounded-lg border border-border bg-surface p-4 space-y-3.5">
              <h2 className="font-mono text-xs uppercase tracking-wider text-fg-subtle">
                {t("leaderboards")}
              </h2>

              {leaderboard.length === 0 ? (
                <p className="text-xs text-fg-subtle py-4">No plays logged yet.</p>
              ) : (
                <div className="space-y-3">
                  {leaderboard.map((p, idx) => (
                    <div key={p.name} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] text-fg-subtle w-4 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="font-medium text-fg truncate">{p.name}</span>
                          {p.favFaction && (
                            <span className="truncate text-[11px] text-fg-subtle">
                              · {p.favFaction}
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-xs text-fg tabular-nums shrink-0">
                          {p.wins}W / {p.plays} ({p.winRate}%)
                        </span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-bg">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(6, p.winRate)}%`,
                            backgroundColor: p.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-border bg-surface p-4 space-y-3">
              <h2 className="font-mono text-xs uppercase tracking-wider text-fg-subtle">
                {t("mostPlayed")}
              </h2>
              <div className="space-y-2">
                {[...games]
                  .sort((a, b) => b.playsCount - a.playsCount)
                  .slice(0, 5)
                  .map((g) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("shelf");
                          setSelectedGameSlug(g.slug);
                        }}
                        className="truncate text-fg hover:text-accent text-left cursor-pointer"
                      >
                        {pick(g.titleEn, g.titleRu)}
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs text-fg-muted tabular-nums">
                          {g.playsCount}×
                        </span>
                        <Link
                          href={`/games/${g.slug}/score?u=${owner.username}`}
                          className="rounded border border-border bg-bg p-1 text-fg-subtle hover:text-accent"
                          title={t("scoreCalculator")}
                        >
                          <Calculator className="h-3 w-3" strokeWidth={1.5} />
                        </Link>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-3">
            {plays.map((play) => (
              <div
                key={play.id}
                className="rounded-lg border border-border bg-surface p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {play.gameCoverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={play.gameCoverUrl}
                        alt={play.gameTitleEn}
                        className="h-11 w-11 rounded-md object-cover border border-border"
                      />
                    )}
                    <div>
                      <h3 className="text-sm font-semibold text-fg">
                        {pick(play.gameTitleEn, play.gameTitleRu)}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-fg-subtle tabular-nums">
                        <span>
                          {new Date(play.playedAt).toLocaleDateString(
                            lang === "ru" ? "ru-RU" : "en-US",
                            { month: "short", day: "numeric", year: "numeric" }
                          )}
                        </span>
                        {play.durationMin && <span>· {play.durationMin}m</span>}
                        {play.expansionsUsed.length > 0 && (
                          <span className="font-sans text-fg-muted">
                            · +{play.expansionsUsed.join(", ")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/games/${play.gameSlug}/score?u=${owner.username}`}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2.5 py-1 text-[11px] text-fg-muted hover:text-fg"
                  >
                    <Calculator className="h-3 w-3" strokeWidth={1.5} />
                    <span>{t("scoreCalculator")}</span>
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {play.results.map((res) => (
                    <div
                      key={res.id}
                      className={cn(
                        "rounded-md border px-3 py-2",
                        res.isWinner
                          ? "border-accent/60 bg-accent-muted"
                          : "border-border bg-bg"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-medium text-fg">
                          {res.isWinner ? "♛ " : ""}
                          {res.playerName}
                        </span>
                        <span className="font-mono text-xs font-semibold text-fg tabular-nums">
                          {res.score}
                        </span>
                      </div>
                      {res.roleOrFaction && (
                        <p className="truncate text-[10px] text-fg-subtle mt-0.5">
                          {res.roleOrFaction}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {play.notes && (
                  <p className="text-xs text-fg-muted border-t border-border pt-2">
                    {play.notes}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: GAME NIGHT VOTING / RSVP */}
      {activeTab === "nights" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-fg-muted">
              {lang === "ru"
                ? "Создайте публичную ссылку на вечер: гости без регистрации отметятся и проголосуют за коробки под размер компании."
                : "Share a zero-login Game Night link — guests enter their name and upvote boxes automatically filtered for the group size."}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={() => setCreatingNight((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t("planNight")}</span>
              </button>
            )}
          </div>

          {creatingNight && isOwner && (
            <form
              onSubmit={handleCreateNight}
              className="rounded-lg border border-border-strong bg-surface p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <input
                required
                value={nightTitle}
                onChange={(e) => setNightTitle(e.target.value)}
                placeholder={lang === "ru" ? "Пятничная игротека" : "Friday Woodland Night"}
                className="rounded-md border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
              />
              <input
                required
                type="datetime-local"
                value={nightDate}
                onChange={(e) => setNightDate(e.target.value)}
                className="rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg outline-none"
              />
              <div className="flex items-center gap-2">
                <label className="text-xs text-fg-muted shrink-0">{t("players")}:</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={nightPlayers}
                  onChange={(e) => setNightPlayers(Number(e.target.value))}
                  className="w-20 rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg outline-none tabular-nums"
                />
                <input
                  value={nightLocation}
                  onChange={(e) => setNightLocation(e.target.value)}
                  placeholder={lang === "ru" ? "Место / время" : "Location"}
                  className="flex-1 rounded-md border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={nightNotes}
                  onChange={(e) => setNightNotes(e.target.value)}
                  placeholder={lang === "ru" ? "Комментарий для гостей" : "Notes for guests"}
                  className="flex-1 rounded-md border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
                />
                <button
                  type="submit"
                  className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-accent-fg cursor-pointer shrink-0"
                >
                  Create Link
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {events.map((ev) => (
              <Link
                key={ev.id}
                href={`/night/${ev.slug}`}
                className="group flex items-center justify-between gap-4 rounded-lg border border-border bg-surface p-4 hover:border-border-strong transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <h3 className="text-sm font-semibold text-fg truncate group-hover:text-accent transition-colors">
                    {ev.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-fg-subtle tabular-nums">
                    <span>
                      {new Date(ev.scheduledAt).toLocaleString(
                        lang === "ru" ? "ru-RU" : "en-US",
                        {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        }
                      )}
                    </span>
                    <span>· {ev.targetPlayers}P</span>
                    {ev.location && <span className="font-sans">· {ev.location}</span>}
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2.5 py-1.5 font-mono text-xs text-fg-muted group-hover:text-fg shrink-0">
                  <span>/night/{ev.slug}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Slide-over Game Detail Drawer */}
      <GameDetailDrawer
        game={activeGame}
        allBaseGames={games}
        ownerUsername={owner.username}
        isOwner={isOwner}
        onClose={() => setSelectedGameSlug(null)}
      />

      {/* Cmd+K One-Click Importer */}
      <CmdImportModal enabled={Boolean(currentUser)} />
    </div>
  );
}
