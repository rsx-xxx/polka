"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Search,
  Users,
  Clock,
  Gauge,
  Star,
  Calendar,
  Trophy,
  Plus,
  Layers,
  Calculator,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import { useUI } from "@/lib/i18n";
import type { PublicUser } from "@/lib/auth";
import type { ShelfGameDTO } from "@/lib/queries";
import type { GameNightEvent, PlayResult } from "@/db/schema";
import { cn, formatPlayers, formatWeight } from "@/lib/utils";
import { GameDetailDrawer } from "./game-drawer";
import { CmdImportModal } from "./cmd-import-modal";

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
  const { lang, t, pick, setCmdOpen } = useUI();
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
        const hay = `${g.titleEn} ${g.titleRu || ""} ${g.mechanics.join(" ")}`.toLowerCase();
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
  ]);

  const hasActiveFilters =
    Boolean(search) ||
    playerCount !== null ||
    maxTime !== null ||
    weightBand !== "all" ||
    Boolean(mechanic) ||
    onlyRuRules ||
    onlyWithExpansions;

  const resetFilters = () => {
    setSearch("");
    setPlayerCount(null);
    setMaxTime(null);
    setWeightBand("all");
    setMechanic("");
    setOnlyRuRules(false);
    setOnlyWithExpansions(false);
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
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Owner Shelf Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span
              className="h-3 w-3 rounded-full shrink-0"
              style={{ backgroundColor: owner.avatarColor }}
            />
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-fg">
              {owner.displayName}
              <span className="ml-2 font-mono text-sm font-normal text-fg-subtle">
                @{owner.username}
              </span>
            </h1>
          </div>
          {pick(owner.bioEn, owner.bioRu) && (
            <p className="text-xs sm:text-sm text-fg-muted max-w-2xl">
              {pick(owner.bioEn, owner.bioRu)}
            </p>
          )}
        </div>

        {/* Navigation Tabs: Shelf | Plays & Stats | Game Nights */}
        <div className="flex items-center gap-1 rounded-xl border border-border bg-surface p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab("shelf")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              activeTab === "shelf"
                ? "bg-surface-active text-fg"
                : "text-fg-muted hover:text-fg"
            )}
          >
            <span>{t("shelf")}</span>
            <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
              {games.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("plays")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              activeTab === "plays"
                ? "bg-surface-active text-fg"
                : "text-fg-muted hover:text-fg"
            )}
          >
            <Trophy className="h-3.5 w-3.5 text-accent" strokeWidth={1.5} />
            <span>{t("plays")}</span>
            <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
              {plays.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("nights")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              activeTab === "nights"
                ? "bg-surface-active text-fg"
                : "text-fg-muted hover:text-fg"
            )}
          >
            <Calendar className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{t("nights")}</span>
            <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
              {events.length}
            </span>
          </button>
        </div>
      </div>

      {/* TAB 1: PUBLIC SHELF GALLERY */}
      {activeTab === "shelf" && (
        <div className="space-y-5">
          {/* Instant Tactile Filter Bar */}
          <div className="rounded-xl border border-border bg-surface p-3 space-y-3">
            <div className="flex flex-col md:flex-row gap-2.5">
              {/* Search input */}
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-fg-subtle"
                  strokeWidth={1.5}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("searchPlaceholder")}
                  className="w-full rounded-lg border border-border bg-bg pl-9 pr-3 py-1.5 text-xs text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong"
                />
              </div>

              {/* Exact Player Count Selector */}
              <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-border bg-bg p-0.5 font-mono text-xs tabular-nums">
                <span className="px-2 text-fg-subtle flex items-center gap-1">
                  <Users className="h-3 w-3" strokeWidth={1.5} />
                </span>
                <button
                  type="button"
                  onClick={() => setPlayerCount(null)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[11px] font-sans cursor-pointer shrink-0",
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
                      "rounded-md px-2 py-1 text-[11px] cursor-pointer shrink-0",
                      playerCount === n
                        ? "bg-accent text-accent-fg font-semibold"
                        : "text-fg-muted hover:text-fg"
                    )}
                  >
                    {n === 6 ? "6+" : n}
                  </button>
                ))}
              </div>
            </div>

            {/* Secondary Filter Row: Play Time, Weight, Mechanics, RU Rules, Expansions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {/* Play time pills */}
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
                      "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[11px] tabular-nums cursor-pointer",
                      maxTime === opt.val
                        ? "border-accent bg-accent-muted text-accent"
                        : "border-border bg-bg text-fg-muted hover:text-fg"
                    )}
                  >
                    <Clock className="h-3 w-3" strokeWidth={1.5} />
                    {opt.label}
                  </button>
                ))}

                {/* Complexity Weight Selector */}
                <select
                  value={weightBand}
                  onChange={(e) =>
                    setWeightBand(e.target.value as "all" | "light" | "medium" | "heavy")
                  }
                  className="rounded-lg border border-border bg-bg px-2.5 py-1 text-xs text-fg-muted outline-none hover:text-fg"
                >
                  <option value="all">{t("weightAny")}</option>
                  <option value="light">{t("weightLight")}</option>
                  <option value="medium">{t("weightMedium")}</option>
                  <option value="heavy">{t("weightHeavy")}</option>
                </select>

                {/* Mechanic Selector */}
                {allMechanics.length > 0 && (
                  <select
                    value={mechanic}
                    onChange={(e) => setMechanic(e.target.value)}
                    className="max-w-[160px] rounded-lg border border-border bg-bg px-2.5 py-1 text-xs text-fg-muted outline-none hover:text-fg"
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

                {/* Has RU Rules toggle */}
                <button
                  type="button"
                  onClick={() => setOnlyRuRules((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs cursor-pointer",
                    onlyRuRules
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-bg text-fg-muted hover:text-fg"
                  )}
                >
                  <span>{t("hasRuRules")}</span>
                </button>

                {/* Includes Expansions toggle */}
                <button
                  type="button"
                  onClick={() => setOnlyWithExpansions((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs cursor-pointer",
                    onlyWithExpansions
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-bg text-fg-muted hover:text-fg"
                  )}
                >
                  <Layers className="h-3 w-3" strokeWidth={1.5} />
                  <span>{t("hasExpansions")}</span>
                </button>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-fg-subtle hover:text-fg cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                    <span>{t("resetFilters")}</span>
                  </button>
                )}
              </div>

              <span className="font-mono text-xs text-fg-subtle tabular-nums">
                {filteredGames.length} {t("gamesCount")}
              </span>
            </div>
          </div>

          {/* Box Art Gallery Grid */}
          {filteredGames.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface py-16 text-center space-y-3">
              <p className="text-sm text-fg-muted">{t("noMatches")}</p>
              <div className="flex justify-center gap-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-lg border border-border-strong bg-bg px-3 py-1.5 text-xs text-fg hover:bg-surface-hover cursor-pointer"
                  >
                    {t("clearFilters")}
                  </button>
                )}
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => setCmdOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t("addGame")}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredGames.map((game) => {
                const ownedExps = game.expansions.filter((e) => e.isOwned);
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
                const hasRu =
                  game.rulebooks.some((r) => r.language === "ru") ||
                  ownedExps.some((e) => e.rulebooks.some((r) => r.language === "ru"));

                return (
                  <motion.div
                    key={game.id}
                    whileHover={{ y: -3 }}
                    transition={{ type: "spring", stiffness: 500, damping: 32 }}
                    onClick={() => setSelectedGameSlug(game.slug)}
                    className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface hover:border-border-strong transition-colors cursor-pointer"
                    style={{ boxShadow: "var(--shadow-card)" }}
                  >
                    {/* Box Cover Container */}
                    <div className="relative aspect-[4/4.2] w-full overflow-hidden bg-bg-subtle">
                      {game.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={game.coverUrl}
                          alt={game.titleEn}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center font-mono text-xs text-fg-subtle">
                          {game.titleEn}
                        </div>
                      )}

                      {/* Top Badges */}
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5 pointer-events-none">
                        <div className="flex flex-wrap gap-1">
                          {isBestAtFilteredCount && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-0.5 font-mono text-[10px] font-semibold text-accent-fg shadow">
                              <Star className="h-2.5 w-2.5 fill-current" />
                              {t("bestAt")} {playerCount}
                            </span>
                          )}
                          {ownedExps.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/75 px-2 py-0.5 font-mono text-[10px] text-zinc-200 backdrop-blur-xs">
                              +{ownedExps.length} {lang === "ru" ? "доп" : "exp"}
                            </span>
                          )}
                        </div>

                        {hasRu && (
                          <span className="rounded-md border border-white/15 bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-zinc-200 backdrop-blur-xs">
                            RU
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Crisp Card Footer */}
                    <div className="flex flex-1 flex-col justify-between p-3.5 space-y-2.5">
                      <div>
                        <h3 className="text-sm font-semibold tracking-tight text-fg line-clamp-1">
                          {pick(game.titleEn, game.titleRu)}
                        </h3>
                        {pick(game.taglineEn, game.taglineRu) && (
                          <p className="mt-0.5 text-xs text-fg-muted line-clamp-2 leading-snug">
                            {pick(game.taglineEn, game.taglineRu)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-border font-mono text-[11px] text-fg-subtle tabular-nums">
                        <span className="inline-flex items-center gap-1 text-fg-muted">
                          <Users className="h-3 w-3" strokeWidth={1.5} />
                          {formatPlayers(minWithExps, maxWithExps)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" strokeWidth={1.5} />
                          {game.playTimeMin}m
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="h-3 w-3" strokeWidth={1.5} />
                          {formatWeight(game.weight)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PLAY HISTORY, STATS & LEADERBOARDS */}
      {activeTab === "plays" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Leaderboards & Most Played */}
          <div className="space-y-5">
            <div className="rounded-xl border border-border bg-surface p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                  {t("leaderboards")}
                </h2>
                <Trophy className="h-4 w-4 text-accent" strokeWidth={1.5} />
              </div>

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
                      {/* Minimal Tactile Sparkbar */}
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
                        <div
                          className="h-full rounded-full transition-all"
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

            {/* Most Played Boxes */}
            <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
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

          {/* Right: Chronological Play Log */}
          <div className="lg:col-span-2 space-y-3">
            {plays.map((play) => (
              <div
                key={play.id}
                className="rounded-xl border border-border bg-surface p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {play.gameCoverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={play.gameCoverUrl}
                        alt={play.gameTitleEn}
                        className="h-11 w-11 rounded-lg object-cover border border-border"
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
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg px-2.5 py-1 text-[11px] text-fg-muted hover:text-fg"
                  >
                    <Calculator className="h-3 w-3" strokeWidth={1.5} />
                    <span>{t("scoreCalculator")}</span>
                  </Link>
                </div>

                {/* Player Scores Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {play.results.map((res) => (
                    <div
                      key={res.id}
                      className={cn(
                        "rounded-lg border px-3 py-2",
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg cursor-pointer shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t("planNight")}</span>
              </button>
            )}
          </div>

          {creatingNight && isOwner && (
            <form
              onSubmit={handleCreateNight}
              className="rounded-xl border border-border-strong bg-surface p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <input
                required
                value={nightTitle}
                onChange={(e) => setNightTitle(e.target.value)}
                placeholder={
                  lang === "ru" ? "Пятничная игротека" : "Friday Woodland Night"
                }
                className="rounded-lg border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
              />
              <input
                required
                type="datetime-local"
                value={nightDate}
                onChange={(e) => setNightDate(e.target.value)}
                className="rounded-lg border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg outline-none"
              />
              <div className="flex items-center gap-2">
                <label className="text-xs text-fg-muted shrink-0">
                  {t("players")}:
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={nightPlayers}
                  onChange={(e) => setNightPlayers(Number(e.target.value))}
                  className="w-20 rounded-lg border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg outline-none tabular-nums"
                />
                <input
                  value={nightLocation}
                  onChange={(e) => setNightLocation(e.target.value)}
                  placeholder={lang === "ru" ? "Место / время" : "Location"}
                  className="flex-1 rounded-lg border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={nightNotes}
                  onChange={(e) => setNightNotes(e.target.value)}
                  placeholder={lang === "ru" ? "Комментарий для гостей" : "Notes for guests"}
                  className="flex-1 rounded-lg border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg cursor-pointer shrink-0"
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
                className="group flex items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 hover:border-border-strong transition-colors"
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

                <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg px-2.5 py-1.5 font-mono text-xs text-fg-muted group-hover:text-fg shrink-0">
                  <span>/night/{ev.slug}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Slide-over Game Detail Drawer (Never Redirects Away!) */}
      <GameDetailDrawer
        game={activeGame}
        ownerUsername={owner.username}
        isOwner={isOwner}
        onClose={() => setSelectedGameSlug(null)}
      />

      {/* Cmd+K One-Click Importer */}
      <CmdImportModal enabled={Boolean(currentUser)} />
    </div>
  );
}
