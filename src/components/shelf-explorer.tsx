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
  Share2,
  X,
  Pencil,
  Trash2,
  Clock,
  Heart,
  Users,
  Gauge,
  Swords,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  SlidersHorizontal,
  Globe,
  ChevronDown,
  Library,
  Bookmark,
  Trophy,
  CalendarDays,
  Sparkles,
  Settings,
} from "lucide-react";
import { BggLogo } from "./brand-icons";
import { useUI } from "@/lib/i18n";
import { gameHasMechanic, mechanicSearchTerms, normalizeMechanicLabel } from "@/lib/mechanics";
import type { PublicUser } from "@/lib/auth";
import type { ShelfGameDTO, WishlistRecommendationDTO } from "@/lib/queries";
import type { PlayResult } from "@/db/schema";
import type { PublicEvent } from "@/lib/auth";
import { displayGameTitle, cn, computeEffectivePlayers, formatCardSummary, formatPlayers, formatWeight } from "@/lib/utils";
import { GameDetailDrawer } from "./game-drawer";
import { CatalogSkeleton } from "@/components/catalog-results";
import { useCatalogSearch, type CandidateWithStatus } from "@/lib/use-catalog-search";
import { PlayersLabel } from "@/components/players-label";
import { CmdImportModal } from "@/components/cmd-import-modal";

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
      userId?: number | null;
      username?: string | null;
      avatarUrl?: string | null;
    }
  >;
}

/** Round avatar: the real user's photo when the play-log name matches a Polka user, else a colored initial. */
function PlayerAvatar({
  name,
  color,
  avatarUrl,
  size = 20,
}: {
  name: string;
  color: string;
  avatarUrl?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size };
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt=""
        style={style}
        className="rounded-full object-cover shrink-0 border border-border"
      />
    );
  }
  return (
    <span
      style={{ ...style, backgroundColor: color }}
      className="inline-flex items-center justify-center rounded-full shrink-0 text-[9px] font-semibold text-black/80"
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

export function ShelfExplorer({
  owner,
  currentUser,
  games,
  wishlist = [],
  recommendations = [],
  plays,
  events,
  existingUsers = [],
  initialGameSlug = null,
}: {
  owner: PublicUser;
  currentUser: PublicUser | null;
  games: ShelfGameDTO[];
  wishlist?: ShelfGameDTO[];
  recommendations?: WishlistRecommendationDTO[];
  plays: PlayHistoryItem[];
  events: PublicEvent[];
  existingUsers?: PublicUser[];
  initialGameSlug?: string | null;
}) {
  const { lang, t, pick, openCmdWithQuery, setCmdTarget } = useUI();
  const router = useRouter();
  const isOwner = currentUser?.id === owner.id;

  const [activeTab, setActiveTab] = useState<"shelf" | "wishlist" | "plays" | "nights">("shelf");
  // Games found from the wishlist tab go to the wishlist unless the user switches the target
  useEffect(() => setCmdTarget(activeTab === "wishlist" ? "wishlist" : "shelf"), [activeTab, setCmdTarget]);
  const [selectedGameSlug, setSelectedGameSlug] = useState<string | null>(initialGameSlug);
  const [copiedNightId, setCopiedNightId] = useState<number | null>(null);

  // Instant Shelf Filter State
  const [search, setSearch] = useState("");
  const [playersFrom, setPlayersFrom] = useState<number>(2);
  const [playersTo, setPlayersTo] = useState<number>(9);
  const [maxTime, setMaxTime] = useState<number | null>(null);
  const [weightBand, setWeightBand] = useState<"all" | "light" | "medium" | "heavy">("all");
  const [includedMechanics, setIncludedMechanics] = useState<string[]>([]);
  const [excludedMechanics, setExcludedMechanics] = useState<string[]>([]);
  const [showMechanicsPicker, setShowMechanicsPicker] = useState(false);
  const [showSortPicker, setShowSortPicker] = useState(false);
  const [onlyRuRules, setOnlyRuRules] = useState(false);
  const [onlyWithExpansions, setOnlyWithExpansions] = useState(false);
  const [sortBy, setSortBy] = useState<
    "title" | "plays" | "likes" | "rating" | "time" | "weight" | "newest"
  >(() => (currentUser?.id === owner.id ? "title" : "plays"));
  const [sortDir, setSortDir] = useState<"asc" | "desc">(() =>
    currentUser?.id === owner.id ? "asc" : "desc"
  );

  const handleSortClick = (
    key: "title" | "plays" | "likes" | "rating" | "time" | "weight" | "newest"
  ) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(key);
      setSortDir(key === "title" || key === "time" || key === "weight" ? "asc" : "desc");
    }
  };

  // Inline quick-import suggestions when typing on main page with no shelf matches
  const [inlineImportingKey, setInlineImportingKey] = useState<string | null>(null);
  const [inlineFeedback, setInlineFeedback] = useState<string | null>(null);

  // Host Game Night modal (create or edit)
  const [creatingNight, setCreatingNight] = useState(false);
  const [editingNightSlug, setEditingNightSlug] = useState<string | null>(null);
  const [nightTitle, setNightTitle] = useState("");
  const [nightGameId, setNightGameId] = useState<string>("");
  const [nightGameQuery, setNightGameQuery] = useState("");
  const [nightDate, setNightDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    d.setHours(19, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [nightEndTime, setNightEndTime] = useState<string>("23:00");
  const [nightDurationMin, setNightDurationMin] = useState<string>("240");
  const [nightPlayers, setNightPlayers] = useState(4);
  const [nightRoster, setNightRoster] = useState<string[]>([]);
  const [nightPlayerDraft, setNightPlayerDraft] = useState("");
  const [nightNotes, setNightNotes] = useState("");
  const [nightTelegramPollUrl, setNightTelegramPollUrl] = useState("");
  const [nightShowAllGames, setNightShowAllGames] = useState(false);
  const [copiedShelf, setCopiedShelf] = useState(false);
  const [avatarLightboxOpen, setAvatarLightboxOpen] = useState(false);
  const [pickingPlayGame, setPickingPlayGame] = useState(false);
  const [cloningKey, setCloningKey] = useState<string | null>(null);
  const [clonedStatus, setClonedStatus] = useState<Record<number, "owns" | "wishlist">>({});
  const [addedRecIds, setAddedRecIds] = useState<Record<number, boolean>>({});
  const [likeOverrides, setLikeOverrides] = useState<
    Record<number, { liked: boolean; count: number; usernames: string[] }>
  >({});

  const handleToggleLike = async (e: React.MouseEvent, game: ShelfGameDTO) => {
    e.stopPropagation();
    if (!currentUser) return;
    const prev = likeOverrides[game.id] ?? {
      liked: game.likedByMe,
      count: game.likesCount,
      usernames: game.likedByUsernames || [],
    };
    const nextUsernames = prev.liked
      ? prev.usernames.filter((u) => u !== currentUser.username)
      : Array.from(new Set([...prev.usernames, currentUser.username]));
    setLikeOverrides((m) => ({
      ...m,
      [game.id]: {
        liked: !prev.liked,
        count: Math.max(0, prev.count + (prev.liked ? -1 : 1)),
        usernames: nextUsernames,
      },
    }));
    const res = await fetch(`/api/games/${game.id}/like`, { method: "POST" }).catch(() => null);
    if (!res?.ok) {
      setLikeOverrides((m) => ({ ...m, [game.id]: prev }));
    } else {
      const data = await res.json();
      setLikeOverrides((m) => ({
        ...m,
        [game.id]: {
          liked: data.liked,
          count: data.likesCount,
          usernames: Array.isArray(data.likedByUsernames)
            ? data.likedByUsernames
            : nextUsernames,
        },
      }));
    }
  };

  const handleCloneGame = async (
    e: React.MouseEvent,
    gameId: number,
    asWishlist: boolean
  ) => {
    e.stopPropagation();
    if (!currentUser) return;
    const key = `${gameId}-${asWishlist ? "w" : "s"}`;
    setCloningKey(key);
    try {
      const res = await fetch(`/api/games/${gameId}/clone`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wishlist: asWishlist }),
      });
      if (res.ok) {
        setClonedStatus((m) => ({
          ...m,
          [gameId]: asWishlist ? "wishlist" : "owns",
        }));
        router.refresh();
      }
    } finally {
      setCloningKey(null);
    }
  };

  const handleAddRecommendation = async (
    e: React.MouseEvent,
    rec: WishlistRecommendationDTO
  ) => {
    e.stopPropagation();
    if (!currentUser) return;
    const key = `rec-${rec.id}`;
    setCloningKey(key);
    try {
      const res =
        rec.source === "friend"
          ? await fetch(`/api/games/${rec.id}/clone`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ wishlist: true }),
            })
          : await fetch("/api/import/commit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ bggId: rec.bggId, wishlist: true }),
            });
      if (res.ok) {
        setAddedRecIds((m) => ({ ...m, [rec.id]: true }));
        router.refresh();
      }
    } finally {
      setCloningKey(null);
    }
  };

  const handleDeletePlay = async (playId: number) => {
    const res = await fetch(`/api/plays/${playId}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  };

  const toLocalDateTimeInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const toLocalTimeInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const computeEndDate = (startIsoLocal: string, endHHMM: string): Date | null => {
    if (!startIsoLocal || !endHHMM) return null;
    const start = new Date(startIsoLocal);
    if (Number.isNaN(start.getTime())) return null;
    const [hh, mm] = endHHMM.split(":").map(Number);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
    const end = new Date(start);
    end.setHours(hh, mm, 0, 0);
    if (end.getTime() <= start.getTime()) {
      // Crossed midnight -> next day
      end.setDate(end.getDate() + 1);
    }
    return end;
  };

  const formatDurationLabel = (mins: number) => {
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  };

  const syncStartTime = (nextStart: string) => {
    setNightDate(nextStart);
    if (nightEndTime) {
      const end = computeEndDate(nextStart, nightEndTime);
      const start = new Date(nextStart);
      if (end && !Number.isNaN(start.getTime())) {
        setNightDurationMin(String(Math.round((end.getTime() - start.getTime()) / 60000)));
      }
    }
  };

  const syncEndTime = (nextEnd: string) => {
    setNightEndTime(nextEnd);
    if (!nextEnd) return;
    const start = new Date(nightDate);
    const end = computeEndDate(nightDate, nextEnd);
    if (end && !Number.isNaN(start.getTime())) {
      setNightDurationMin(String(Math.round((end.getTime() - start.getTime()) / 60000)));
    }
  };

  const syncOverallDuration = (nextDur: string) => {
    setNightDurationMin(nextDur);
    const mins = Number(nextDur);
    const start = new Date(nightDate);
    if (Number.isFinite(mins) && mins >= 15 && !Number.isNaN(start.getTime())) {
      const end = new Date(start.getTime() + mins * 60000);
      setNightEndTime(toLocalTimeInput(end));
    } else if (!nextDur) {
      setNightEndTime("");
    }
  };

  const openNewNightForm = () => {
    const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    d.setHours(19, 0, 0, 0);
    setEditingNightSlug(null);
    setNightTitle("");
    setNightGameId("");
    setNightGameQuery("");
    setNightDate(toLocalDateTimeInput(d));
    setNightEndTime("23:00");
    setNightDurationMin("240");
    setNightPlayers(4);
    setNightRoster([]);
    setNightPlayerDraft("");
    setNightNotes("");
    setCreatingNight(true);
  };

  const openEditNightForm = (ev: PublicEvent) => {
    const start = new Date(ev.scheduledAt);
    setEditingNightSlug(ev.slug);
    setNightTitle(ev.title);
    setNightGameId(ev.gameId ? String(ev.gameId) : "");
    setNightGameQuery("");
    setNightDate(toLocalDateTimeInput(start));
    if (ev.endsAt) {
      const end = new Date(ev.endsAt);
      setNightEndTime(toLocalTimeInput(end));
      setNightDurationMin(String(Math.round((end.getTime() - start.getTime()) / 60000)));
    } else if (ev.maxDurationMin) {
      setNightDurationMin(String(ev.maxDurationMin));
      setNightEndTime(toLocalTimeInput(new Date(start.getTime() + ev.maxDurationMin * 60000)));
    } else {
      setNightEndTime("");
      setNightDurationMin("");
    }
    setNightPlayers(ev.targetPlayers);
    setNightRoster(Array.isArray(ev.invitedPlayers) ? ev.invitedPlayers : []);
    setNightPlayerDraft("");
    setNightNotes(ev.notes || "");
    setCreatingNight(true);
  };

  const handleDeleteNight = async (slug: string) => {
    const res = await fetch(`/api/events/${slug}`, { method: "DELETE" });
    if (res.ok) {
      if (editingNightSlug === slug) {
        setEditingNightSlug(null);
        setCreatingNight(false);
      }
      router.refresh();
    }
  };

  useEffect(() => {
    if (!avatarLightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAvatarLightboxOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [avatarLightboxOpen]);

  const handleShareShelf = async () => {
    const url = `${window.location.origin}/u/${owner.username}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `@${owner.username} — Polka`,
          url,
        });
        return;
      } catch {
        // user cancelled or unsupported — fall back to clipboard
      }
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedShelf(true);
    setTimeout(() => setCopiedShelf(false), 2200);
  };

  const addNightPlayer = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (nightRoster.some((p) => p.toLowerCase() === clean.toLowerCase())) return;
    const next = [...nightRoster, clean];
    setNightRoster(next);
    if (next.length > nightPlayers) setNightPlayers(next.length);
  };

  const removeNightPlayer = (name: string) => {
    setNightRoster((prev) => prev.filter((p) => p !== name));
  };

  const allMechanics = useMemo(() => {
    const set = new Set<string>();
    games.forEach((g) => g.mechanics.forEach((m) => set.add(normalizeMechanicLabel(m))));
    return Array.from(set).sort();
  }, [games]);

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games.filter((g) => {
      const ownedExps = g.expansions.filter((e) => e.isOwned);
      const { minP: effectiveMinP, maxP: effectiveMaxP } = computeEffectivePlayers(g, ownedExps);

      if (q) {
        const expText = ownedExps.map((e) => `${e.titleEn} ${e.titleRu || ""}`).join(" ");
        const hay = `${g.titleEn} ${g.titleRu || ""} ${mechanicSearchTerms(g.mechanics)} ${expText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      const playersFiltered = playersFrom > 2 || playersTo < 9;
      if (playersFiltered) {
        const targetMax = playersTo >= 9 ? 99 : playersTo;
        if (effectiveMaxP < playersFrom) return false;
        if (playersTo < 9 && effectiveMaxP > targetMax) return false;
        if (playersFrom === playersTo && (effectiveMinP > playersFrom || effectiveMaxP < playersTo)) {
          return false;
        }
      }

      if (maxTime !== null && g.minPlayTime > maxTime) {
        return false;
      }

      if (weightBand === "light" && (g.weight <= 0 || g.weight >= 2.2)) return false;
      if (weightBand === "medium" && (g.weight < 2.2 || g.weight > 3.3)) return false;
      if (weightBand === "heavy" && g.weight <= 3.3) return false;

      if (
        includedMechanics.length > 0 &&
        !includedMechanics.every((m) => gameHasMechanic(g.mechanics, m))
      ) {
        return false;
      }
      if (
        excludedMechanics.length > 0 &&
        excludedMechanics.some((m) => gameHasMechanic(g.mechanics, m))
      ) {
        return false;
      }

      if (onlyRuRules) {
        const hasRu =
          g.rulebooks.some((r) => r.language === "ru") ||
          ownedExps.some((e) => e.rulebooks.some((r) => r.language === "ru"));
        if (!hasRu) return false;
      }

      if (onlyWithExpansions && ownedExps.length === 0) return false;

      return true;
    }).sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      let cmp = 0;
      switch (sortBy) {
        case "plays":
          cmp = a.playsCount - b.playsCount;
          break;
        case "likes":
          cmp =
            (likeOverrides[a.id]?.count ?? a.likesCount) -
            (likeOverrides[b.id]?.count ?? b.likesCount);
          break;
        case "time":
          const avgA = Math.round(((a.minPlayTime || a.playTimeMin) + (a.maxPlayTime || a.playTimeMin)) / 2);
          const avgB = Math.round(((b.minPlayTime || b.playTimeMin) + (b.maxPlayTime || b.playTimeMin)) / 2);
          cmp = avgA - avgB;
          break;
        case "weight":
          cmp = (a.weight || 0) - (b.weight || 0);
          break;
        case "rating":
          cmp = (a.bggRating || 0) - (b.bggRating || 0);
          break;
        case "newest":
          cmp = a.id - b.id;
          break;
        case "title":
        default:
          cmp = displayGameTitle(a.titleEn, a.titleRu).localeCompare(displayGameTitle(b.titleEn, b.titleRu));
          break;
      }
      return cmp !== 0 ? cmp * dir : a.titleEn.localeCompare(b.titleEn);
    });
  }, [
    games,
    search,
    playersFrom,
    playersTo,
    maxTime,
    weightBand,
    includedMechanics,
    excludedMechanics,
    onlyRuRules,
    onlyWithExpansions,
    sortBy,
    sortDir,
    likeOverrides,
    pick,
  ]);

  const trimmedSearch = search.trim();
  const shouldFetchInline =
    activeTab === "shelf" && isOwner && trimmedSearch.length >= 2 && filteredGames.length === 0;

  const {
    results: inlineCandidates,
    loading: inlineLoading,
    markAdded: markInlineOnShelf,
  } = useCatalogSearch(shouldFetchInline ? trimmedSearch : "");

  useEffect(() => setInlineFeedback(null), [trimmedSearch]);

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
      markInlineOnShelf(item.key, false);
      setInlineFeedback(
        lang === "ru"
          ? `Добавлено на полку: ${item.titleEn || item.titleRu}`
          : `Added to shelf: ${item.titleEn}`
      );
      router.refresh();
    } finally {
      setInlineImportingKey(null);
    }
  };

  const hasActiveFilters =
    Boolean(search) ||
    playersFrom > 2 ||
    playersTo < 9 ||
    maxTime !== null ||
    weightBand !== "all" ||
    includedMechanics.length > 0 ||
    excludedMechanics.length > 0 ||
    onlyRuRules ||
    onlyWithExpansions;

  const resetFilters = () => {
    setSearch("");
    setPlayersFrom(2);
    setPlayersTo(9);
    setMaxTime(null);
    setWeightBand("all");
    setIncludedMechanics([]);
    setExcludedMechanics([]);
    setOnlyRuRules(false);
    setOnlyWithExpansions(false);
  };

  const cycleMechanic = (m: string) => {
    if (includedMechanics.includes(m)) {
      setIncludedMechanics((prev) => prev.filter((x) => x !== m));
      setExcludedMechanics((prev) => [...prev, m]);
    } else if (excludedMechanics.includes(m)) {
      setExcludedMechanics((prev) => prev.filter((x) => x !== m));
    } else {
      setIncludedMechanics((prev) => [...prev, m]);
    }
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
        avatarUrl: string | null;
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
          avatarUrl: r.avatarUrl ?? null,
          plays: 0,
          wins: 0,
          factions: new Map<string, number>(),
        };
        if (!cur.avatarUrl && r.avatarUrl) cur.avatarUrl = r.avatarUrl;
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
    () =>
      games.find((g) => g.slug === selectedGameSlug) ||
      wishlist.find((g) => g.slug === selectedGameSlug) ||
      null,
    [games, wishlist, selectedGameSlug]
  );

  const shelfStats = useMemo(() => {
    const expCount = games.reduce(
      (sum, g) => sum + g.expansions.filter((e) => e.isOwned).length,
      0
    );
    const weighted = games.filter((g) => g.weight > 0);
    const avgWeight =
      weighted.length > 0
        ? (weighted.reduce((s, g) => s + g.weight, 0) / weighted.length).toFixed(1)
        : "—";
    return { expCount, avgWeight };
  }, [games]);

  const handleMoveWishlistToShelf = async (gameId: number) => {
    const res = await fetch(`/api/games/${gameId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isOwned: true }),
    });
    if (res.ok) router.refresh();
  };

  const handleDeleteWishlistItem = async (game: ShelfGameDTO) => {
    const res =
      game.isExpansion && game.parentGameId
        ? await fetch(`/api/games/${game.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ isWishlisted: false }),
          })
        : await fetch(`/api/games/${game.id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  };

  const handleSaveNight = async (e: React.FormEvent) => {
    e.preventDefault();
    const endObj = computeEndDate(nightDate, nightEndTime);
    const parsedDur = Number(nightDurationMin);
    const payload = {
      title: nightTitle,
      gameId: nightGameId ? Number(nightGameId) : null,
      scheduledAt: new Date(nightDate).toISOString(),
      endsAt: endObj ? endObj.toISOString() : null,
      maxDurationMin:
        Number.isFinite(parsedDur) && parsedDur >= 15 ? Math.round(parsedDur) : null,
      targetPlayers: Math.max(nightPlayers, nightRoster.length || 1),
      invitedPlayers: nightRoster,
      notes: nightNotes,
      telegramPollUrl: nightTelegramPollUrl.trim() || null,
    };

    if (editingNightSlug) {
      const res = await fetch(`/api/events/${editingNightSlug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return;
      setCreatingNight(false);
      setEditingNightSlug(null);
      router.refresh();
      return;
    }

    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return;
    const { event } = await res.json();
    setCreatingNight(false);
    router.push(`/night/${event.slug}`);
  };

  return (
    <div className="relative">
      {/* Subtle studio-lit warm editorial atmosphere */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_65%_70%_at_18%_0%,rgba(217,155,56,0.10),transparent_70%)]" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pt-6 pb-24 sm:py-11 space-y-6 sm:space-y-8">
        {/* Editorial Shelf Hero Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-border pb-6">
          <div className="flex items-start sm:items-center gap-5 sm:gap-6">
            {owner.avatarUrl ? (
              <button
                type="button"
                onClick={() => setAvatarLightboxOpen(true)}
                title={lang === "ru" ? "Открыть аватар" : "Expand avatar"}
                className="group relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-full border-2 border-border-strong hover:border-accent transition-all cursor-zoom-in shadow-lg"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={owner.avatarUrl}
                  alt={`@${owner.username}`}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
              </button>
            ) : (
              <div
                className="flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-full font-mono text-2xl sm:text-3xl font-semibold text-bg shrink-0 shadow-lg"
                style={{ backgroundColor: owner.avatarColor }}
              >
                {owner.username.slice(0, 1).toUpperCase()}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-fg leading-none">
                  @{owner.username}
                </h1>
                <button
                  type="button"
                  onClick={handleShareShelf}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-fg hover:border-accent hover:text-accent transition-colors cursor-pointer"
                >
                  {copiedShelf ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success" />
                      <span>{lang === "ru" ? "Ссылка скопирована" : "Link copied"}</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{lang === "ru" ? "Поделиться полкой" : "Share shelf"}</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-sm text-fg-muted max-w-2xl leading-relaxed">
                {owner.bioEn || owner.bioRu || "сыс"}
              </p>

              {/* Crisp Tabular Shelf Metrics Strip */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 font-mono text-xs text-fg-subtle tabular-nums">
                <span>
                  <strong className="text-fg font-semibold">{games.length}</strong>{" "}
                  {t("gamesCount")}
                </span>
                <span>·</span>
                <span>
                  <strong className="text-accent font-semibold">{shelfStats.expCount}</strong>{" "}
                  {lang === "ru" ? "доп." : "expansions"}
                </span>
                <span>·</span>
                <span>
                  <strong className="text-fg font-semibold">{shelfStats.avgWeight}</strong>{" "}
                  {lang === "ru" ? "ср. сложность" : "avg weight"}
                </span>
                <span>·</span>
                <span>
                  <strong className="text-fg font-semibold">{plays.length}</strong>{" "}
                  {lang === "ru" ? "партий" : "plays"}
                </span>
              </div>
            </div>
          </div>

          {/* Clean Underline Navigation Tabs */}
          <nav className="flex items-center gap-6 self-start lg:self-auto overflow-x-auto -mb-[25px]">
            {(
              [
                { id: "shelf", label: t("shelf"), count: games.length },
                { id: "wishlist", label: lang === "ru" ? "Вишлист" : "Wishlist", count: wishlist.length },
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
                    "inline-flex items-center gap-1.5 border-b-2 pb-3.5 text-sm transition-colors cursor-pointer shrink-0",
                    active
                      ? "border-accent text-fg font-semibold"
                      : "border-transparent text-fg-muted hover:text-fg"
                  )}
                >
                  {tab.id === "shelf" && <Library className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />}
                  {tab.id === "wishlist" && <Bookmark className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />}
                  {tab.id === "nights" && <CalendarDays className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />}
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

              {/* Dual-Thumb Players Range Slider (2 – 9+) */}
              <div className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2 shrink-0 min-w-[230px]">
                {playersFrom === 2 && playersTo === 2 ? (
                  <Swords className="h-3.5 w-3.5 text-accent shrink-0" strokeWidth={1.75} />
                ) : (
                  <Users className="h-3.5 w-3.5 text-fg-subtle shrink-0" strokeWidth={1.75} />
                )}
                <div className="relative flex-1 h-5 flex items-center min-w-[120px]">
                  <div className="h-1 w-full rounded-full bg-border-strong" />
                  <div
                    className="absolute h-1 rounded-full bg-accent"
                    style={{
                      left: `${((playersFrom - 2) / 7) * 100}%`,
                      right: `${((9 - playersTo) / 7) * 100}%`,
                    }}
                  />
                  <input
                    type="range"
                    min={2}
                    max={9}
                    step={1}
                    value={playersFrom}
                    onChange={(e) => setPlayersFrom(Math.min(Number(e.target.value), playersTo))}
                    aria-label={lang === "ru" ? "Минимум игроков" : "Min players"}
                    style={{
                      zIndex: playersFrom === playersTo && playersFrom > 2 ? 25 : playersFrom > 5 ? 20 : 10,
                    }}
                    className="polka-range absolute inset-0 w-full h-full m-0"
                  />
                  <input
                    type="range"
                    min={2}
                    max={9}
                    step={1}
                    value={playersTo}
                    onChange={(e) => setPlayersTo(Math.max(Number(e.target.value), playersFrom))}
                    aria-label={lang === "ru" ? "Максимум игроков" : "Max players"}
                    style={{
                      zIndex: playersFrom === playersTo && playersFrom === 2 ? 25 : 15,
                    }}
                    className="polka-range absolute inset-0 w-full h-full m-0"
                  />
                </div>
                <span className="font-mono text-xs font-medium text-fg tabular-nums min-w-[3.25rem] text-right shrink-0">
                  {playersFrom === 2 && playersTo === 9
                    ? lang === "ru"
                      ? "Все"
                      : "Any"
                    : playersFrom === 2 && playersTo === 2
                      ? lang === "ru"
                        ? "Дуэль"
                        : "Duel"
                      : playersFrom === playersTo
                        ? playersFrom === 9
                          ? "9+"
                          : `${playersFrom}`
                        : playersTo === 9
                          ? `${playersFrom}+`
                          : playersFrom === 2
                            ? lang === "ru"
                              ? `до ${playersTo}`
                              : `up to ${playersTo}`
                            : `${playersFrom}–${playersTo}`}
                </span>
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
                      "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums cursor-pointer transition-colors",
                      maxTime === opt.val
                        ? "border-accent bg-accent-muted text-accent"
                        : "border-border bg-bg text-fg-muted hover:text-fg hover:border-border-strong"
                    )}
                  >
                    <Clock className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                    <span>{opt.label}</span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setShowSortPicker((v) => !v);
                    setShowMechanicsPicker(false);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                    showSortPicker || sortBy !== "title" || sortDir !== "asc"
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-bg text-fg-muted hover:text-fg hover:border-border-strong"
                  )}
                >
                  <ArrowUpDown className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                  <span>
                    {lang === "ru" ? "Сортировка" : "Sort"}
                    {sortBy !== "title" &&
                      `: ${{
                        title: lang === "ru" ? "Название" : "Title",
                        plays: lang === "ru" ? "Партии" : "Plays",
                        likes: lang === "ru" ? "Лайки" : "Likes",
                        rating: lang === "ru" ? "Рейтинг" : "Rating",
                        time: lang === "ru" ? "Время" : "Time",
                        weight: lang === "ru" ? "Сложность" : "Weight",
                        newest: lang === "ru" ? "Новые" : "Added",
                      }[sortBy]}`}
                  </span>
                  {sortDir === "asc" ? (
                    <ArrowUp className="h-3 w-3 shrink-0" strokeWidth={2} />
                  ) : (
                    <ArrowDown className="h-3 w-3 shrink-0" strokeWidth={2} />
                  )}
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

              {showSortPicker && (
                <div className="w-full rounded-lg border border-border bg-bg p-2.5 flex flex-wrap items-center justify-between gap-2 mt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { key: "title", en: "Title", ru: "Название" },
                        { key: "plays", en: "Plays", ru: "Партии" },
                        { key: "likes", en: "Likes", ru: "Лайки" },
                        { key: "rating", en: "Rating", ru: "Рейтинг" },
                        { key: "time", en: "Time", ru: "Время" },
                        { key: "weight", en: "Weight", ru: "Сложность" },
                        { key: "newest", en: "Added", ru: "Новые" },
                      ] as const
                    ).map((opt) => {
                      const active = sortBy === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleSortClick(opt.key)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                            active
                              ? "border-accent bg-accent-muted text-accent font-medium"
                              : "border-border bg-surface text-fg-muted hover:text-fg hover:border-border-strong"
                          )}
                        >
                          {opt.key === "rating" && <BggLogo className="h-3 w-3 shrink-0" />}
                          {opt.key === "plays" && <Dices className="h-3 w-3 shrink-0" strokeWidth={1.75} />}
                          {opt.key === "likes" && <Heart className="h-3 w-3 shrink-0" strokeWidth={1.75} />}
                          {opt.key === "time" && <Clock className="h-3 w-3 shrink-0" strokeWidth={1.75} />}
                          {opt.key === "weight" && <Gauge className="h-3 w-3 shrink-0" strokeWidth={1.75} />}
                          {opt.key === "title" && <ArrowUpDown className="h-3 w-3 shrink-0" strokeWidth={1.75} />}
                          {opt.key === "newest" && <Plus className="h-3 w-3 shrink-0" strokeWidth={1.75} />}
                          <span>{lang === "ru" ? opt.ru : opt.en}</span>
                          {active &&
                            (sortDir === "asc" ? (
                              <ArrowUp className="h-3 w-3 shrink-0" strokeWidth={2} />
                            ) : (
                              <ArrowDown className="h-3 w-3 shrink-0" strokeWidth={2} />
                            ))}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSortPicker(false)}
                    className="text-fg-muted hover:text-fg cursor-pointer p-1"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {showMechanicsPicker && allMechanics.length > 0 && (
                <div className="w-full rounded-lg border border-border bg-bg p-3 space-y-2 mt-1">
                  <div className="flex items-center justify-between text-[11px] text-fg-subtle">
                    <span>
                      {lang === "ru"
                        ? "1 клик — включить (+), 2 клик — исключить (−), 3 клик — сбросить"
                        : "1st click: include (+) · 2nd click: exclude (−) · 3rd click: clear"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowMechanicsPicker(false)}
                      className="text-fg-muted hover:text-fg cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                    {allMechanics.map((m) => {
                      const inc = includedMechanics.includes(m);
                      const exc = excludedMechanics.includes(m);
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => cycleMechanic(m)}
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-[11px] cursor-pointer transition-colors",
                            inc
                              ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 font-medium"
                              : exc
                                ? "border-rose-500/60 bg-rose-500/15 text-rose-300 font-medium line-through"
                                : "border-border bg-surface text-fg-muted hover:text-fg hover:border-border-strong"
                          )}
                        >
                          {inc ? "+ " : exc ? "− " : ""}
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3">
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
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] uppercase text-fg-subtle">
                                  {item.source}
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
                  ) : inlineLoading ? (
                    <CatalogSkeleton rows={3} />
                  ) : (
                    <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-fg-subtle">
                      {lang === "ru"
                        ? "Не нашлось в быстром поиске. Откройте BGG по ссылке выше, скопируйте URL или ID игры и вставьте в окно «Добавить» (⌘K)."
                        : "No instant matches. Open BGG via the link above, copy the game URL or ID, and paste it into Add Game (⌘K) to pull full metadata & expansions."}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {filteredGames.map((game) => {
                  const ownedExps = game.expansions.filter((e) => e.isOwned);
                  const hasExpansions = ownedExps.length > 0;
                  const {
                    minP: minWithExps,
                    maxP: maxWithExps,
                    expanded: playersExpanded,
                  } = computeEffectivePlayers(game, ownedExps);
                  const exactPlayerTarget =
                    playersFrom === playersTo ? playersFrom : null;
                  const isBestAtFilteredCount =
                    exactPlayerTarget !== null && game.bestPlayers.includes(exactPlayerTarget);
                  const hasRu =
                    game.rulebooks.some((r) => r.language === "ru") ||
                    ownedExps.some((e) => e.rulebooks.some((r) => r.language === "ru"));

                  return (
                    <article
                      key={game.id}
                      onClick={() => setSelectedGameSlug(game.slug)}
                      className={cn(
                        "group flex flex-col overflow-hidden rounded-xl border bg-surface transition-all duration-150 hover:-translate-y-0.5 cursor-pointer",
                        hasExpansions
                          ? "border-accent/60 border-t-2 border-t-accent hover:border-accent"
                          : "border-border hover:border-border-strong"
                      )}
                    >
                      {/* Box Cover Container */}
                      <div className="relative aspect-[3/3.35] w-full overflow-hidden bg-bg-subtle">
                        {game.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={game.coverUrl}
                            alt={game.titleEn}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center px-3 text-center font-mono text-xs text-fg-subtle">
                            {game.titleEn}
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 to-transparent" />

                        {/* Minimal High-Contrast Corner Markers */}
                        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between gap-1.5 pointer-events-none">
                          <div className="flex flex-wrap gap-1.5">
                            {isBestAtFilteredCount && (
                              <span className="inline-flex items-center gap-1 rounded bg-accent px-2 py-0.5 font-mono text-[10px] font-semibold text-accent-fg">
                                <Star className="h-2.5 w-2.5 fill-current" />
                                {t("bestAt")} {exactPlayerTarget}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Compact Expansion Count Strip when owned expansions exist */}
                      {hasExpansions && (
                        <div className="flex items-center gap-1.5 border-y border-accent/25 bg-accent-muted px-3.5 py-1.5 text-accent">
                          <Layers className="h-3 w-3 shrink-0" strokeWidth={2} />
                          <span className="font-mono text-[11px] font-semibold shrink-0 tabular-nums">
                            +{ownedExps.length} {lang === "ru" ? "ДОП." : ownedExps.length === 1 ? "EXP" : "EXPS"}
                          </span>
                        </div>
                      )}

                      {/* Crisp Editorial Card Body */}
                      <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                        <div className="space-y-1">
                          <h3 className="text-[15px] font-semibold tracking-tight text-fg leading-snug line-clamp-1 group-hover:text-accent transition-colors">
                            {displayGameTitle(game.titleEn, game.titleRu)}
                          </h3>
                          {(() => {
                            const summary = formatCardSummary(
                              pick(game.taglineEn, game.taglineRu),
                              pick(game.descEn, game.descRu)
                            );
                            if (!summary) return null;
                            return (
                              <p className="text-xs text-fg-muted line-clamp-3 leading-snug">
                                {summary}
                              </p>
                            );
                          })()}
                        </div>

                        {/* Friends who also own or wishlisted this game */}
                        {game.friendsStatus && game.friendsStatus.length > 0 && (() => {
                          const alsoOwns = game.friendsStatus.filter((f) => f.status === "owns");
                          const alsoWish = game.friendsStatus.filter((f) => f.status === "wishlist");
                          return (
                            <div className="space-y-1.5 border-t border-border pt-2">
                              {alsoOwns.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-medium text-fg-subtle">
                                    {lang === "ru" ? "Также у:" : "Also owns:"}
                                  </span>
                                  {alsoOwns.slice(0, 3).map((fr) => (
                                    <Link
                                      key={fr.userId}
                                      href={`/u/${fr.username}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-bg px-2 py-0.5 text-[10px] text-fg-muted hover:border-accent hover:text-fg transition-colors"
                                    >
                                      {fr.avatarUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          src={fr.avatarUrl}
                                          alt={`@${fr.username}`}
                                          className="h-3.5 w-3.5 rounded-full object-cover"
                                        />
                                      ) : (
                                        <span
                                          className="h-2.5 w-2.5 rounded-full shrink-0"
                                          style={{ backgroundColor: fr.avatarColor }}
                                        />
                                      )}
                                      <span className="truncate max-w-[110px]">@{fr.username}</span>
                                    </Link>
                                  ))}
                                </div>
                              )}
                              {alsoWish.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-medium text-fg-subtle">
                                    {lang === "ru" ? "В вишлисте:" : "Wishlist:"}
                                  </span>
                                  {alsoWish.slice(0, 3).map((fr) => (
                                    <Link
                                      key={fr.userId}
                                      href={`/u/${fr.username}`}
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 text-[10px] text-fg-muted hover:border-accent hover:text-fg transition-colors"
                                    >
                                      {fr.avatarUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                          src={fr.avatarUrl}
                                          alt={`@${fr.username}`}
                                          className="h-3.5 w-3.5 rounded-full object-cover"
                                        />
                                      ) : (
                                        <span
                                          className="h-2.5 w-2.5 rounded-full shrink-0"
                                          style={{ backgroundColor: fr.avatarColor }}
                                        />
                                      )}
                                      <span className="truncate max-w-[110px]">@{fr.username}</span>
                                    </Link>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 font-mono text-[11px] text-fg-muted tabular-nums">
                          {(() => {
                            const avgTime = Math.round(
                              ((game.minPlayTime || game.playTimeMin) +
                                (game.maxPlayTime || game.playTimeMin)) /
                                2
                            );
                            const timeColor =
                              avgTime <= 30
                                ? "text-emerald-400"
                                : avgTime <= 75
                                  ? "text-sky-400"
                                  : avgTime <= 120
                                    ? "text-amber-400"
                                    : "text-rose-400";
                            const weightColor =
                              !game.weight || game.weight <= 0
                                ? "text-fg-subtle"
                                : game.weight < 2.0
                                  ? "text-emerald-400"
                                  : game.weight < 3.0
                                    ? "text-sky-400"
                                    : game.weight < 3.8
                                      ? "text-amber-400"
                                      : "text-rose-400";
                            return (
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1",
                                    (maxWithExps <= 2 || playersExpanded) &&
                                      "text-accent font-medium"
                                  )}
                                  title={
                                    playersExpanded
                                      ? lang === "ru"
                                        ? `База: ${formatPlayers(game.minPlayers, game.maxPlayers, lang)} · С допами: ${formatPlayers(minWithExps, maxWithExps, lang)}`
                                        : `Base: ${formatPlayers(game.minPlayers, game.maxPlayers, lang)} · With expansions: ${formatPlayers(minWithExps, maxWithExps, lang)}`
                                      : lang === "ru"
                                        ? "Игроки"
                                        : "Players"
                                  }
                                >
                                  {maxWithExps <= 2 ? (
                                    <Swords className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                                  ) : (
                                    <Users
                                      className={cn(
                                        "h-3 w-3 shrink-0",
                                        playersExpanded ? "text-accent" : "text-fg-subtle"
                                      )}
                                      strokeWidth={1.75}
                                    />
                                  )}
                                  <span>{formatPlayers(minWithExps, maxWithExps, lang)}</span>
                                </span>
                                <span
                                  className={cn("inline-flex items-center gap-1", timeColor)}
                                  title={
                                    game.minPlayTime &&
                                    game.maxPlayTime &&
                                    game.minPlayTime < game.maxPlayTime
                                      ? lang === "ru"
                                        ? `Время партии: ${game.minPlayTime}–${game.maxPlayTime} мин`
                                        : `Play time: ${game.minPlayTime}–${game.maxPlayTime} min`
                                      : lang === "ru"
                                        ? "Время партии"
                                        : "Play time"
                                  }
                                >
                                  <Clock className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                                  <span>{avgTime}m</span>
                                </span>
                                <span
                                  className={cn("inline-flex items-center gap-1", weightColor)}
                                  title={lang === "ru" ? "Сложность" : "Weight"}
                                >
                                  <Gauge className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                                  <span>{formatWeight(game.weight)}</span>
                                </span>
                                {sortBy === "rating" && game.bggRating && game.bggRating > 0 && (
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 font-semibold",
                                      game.bggRating >= 8.0
                                        ? "text-emerald-400"
                                        : game.bggRating >= 7.0
                                          ? "text-sky-400"
                                          : "text-amber-400"
                                    )}
                                    title={lang === "ru" ? "Рейтинг BGG" : "BGG Rating"}
                                  >
                                    <BggLogo className="h-3 w-3 shrink-0" />
                                    <span>{game.bggRating.toFixed(1)}</span>
                                  </span>
                                )}
                                {game.playsCount > 0 && (
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1",
                                      game.playsCount >= 5 ? "text-accent" : "text-fg"
                                    )}
                                    title={lang === "ru" ? "Сыграно партий" : "Plays"}
                                  >
                                    <Dices className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                                    <span>{game.playsCount}</span>
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          {(() => {
                            const lk = likeOverrides[game.id] ?? {
                              liked: game.likedByMe,
                              count: game.likesCount,
                              usernames: game.likedByUsernames || [],
                            };
                            const likedByLabel =
                              lk.usernames.length > 0
                                ? (lang === "ru" ? "Понравилось: " : "Liked by: ") +
                                  lk.usernames.map((u) => `@${u}`).join(", ")
                                : currentUser
                                  ? lang === "ru"
                                    ? "Нравится"
                                    : "Like"
                                  : lang === "ru"
                                    ? "Войдите, чтобы оценить"
                                    : "Sign in to like";
                            return (
                              <button
                                type="button"
                                disabled={!currentUser}
                                onClick={(e) => handleToggleLike(e, game)}
                                title={likedByLabel}
                                className={cn(
                                  "-my-2.5 -mr-2 inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-md px-2 transition-colors touch-manipulation",
                                  lk.liked
                                    ? "text-rose-400"
                                    : "text-fg-subtle hover:text-rose-400",
                                  currentUser ? "cursor-pointer" : "cursor-default"
                                )}
                              >
                                <Heart
                                  className={cn("h-3.5 w-3.5", lk.liked && "fill-current")}
                                  strokeWidth={1.75}
                                />
                                {lk.count > 0 && <span>{lk.count}</span>}
                              </button>
                            );
                          })()}
                        </div>

                        {/* Add from friend's shelf to your own shelf or wishlist */}
                        {currentUser && !isOwner && (() => {
                          const status = clonedStatus[game.id] ?? game.myStatus;
                          if (status === "owns") {
                            return (
                              <div className="flex items-center gap-1 text-[11px] text-success font-medium">
                                <Check className="h-3 w-3" />
                                <span>{lang === "ru" ? "На вашей полке" : "On your shelf"}</span>
                              </div>
                            );
                          }
                          return (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              <button
                                type="button"
                                disabled={cloningKey === `${game.id}-s`}
                                onClick={(e) => handleCloneGame(e, game.id, false)}
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-accent px-2 py-1 text-[11px] font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
                              >
                                <Plus className="h-3 w-3" />
                                <span>{lang === "ru" ? "На полку" : "My Shelf"}</span>
                              </button>
                              {status === "wishlist" ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] text-fg-muted">
                                  <Check className="h-2.5 w-2.5 text-accent" />
                                  {lang === "ru" ? "В вишлисте" : "Wishlisted"}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={cloningKey === `${game.id}-w`}
                                  onClick={(e) => handleCloneGame(e, game.id, true)}
                                  className="inline-flex items-center justify-center gap-1 rounded-md border border-border-strong bg-bg px-2 py-1 text-[11px] text-fg-muted hover:border-accent hover:text-accent cursor-pointer disabled:opacity-50"
                                >
                                  <span>{lang === "ru" ? "Хочу" : "Wishlist"}</span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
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

      {/* TAB 1.5: DEDICATED WISHLIST SECTION */}
      {activeTab === "wishlist" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-fg-muted">
              {lang === "ru"
                ? "Коробки, которые хочется купить или попробовать."
                : "Boxes on your radar to buy or try next."}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={() => openCmdWithQuery("")}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{lang === "ru" ? "Добавить в вишлист" : "Add to Wishlist"}</span>
              </button>
            )}
          </div>

          {/* Personalized recommendations based on your shelf's mechanics & weight */}
          {recommendations.filter((r) => !addedRecIds[r.id]).length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent shrink-0" strokeWidth={1.75} />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">
                  {lang === "ru"
                    ? "Рекомендации для вас"
                    : "Recommended for you"}
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {recommendations
                  .filter((r) => !addedRecIds[r.id])
                  .map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center gap-3 rounded-lg border border-border bg-bg p-2.5"
                  >
                    {rec.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rec.coverUrl}
                        alt={rec.titleEn}
                        className="h-12 w-12 rounded-md object-cover shrink-0 border border-border"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-md bg-surface shrink-0 border border-border font-mono text-[10px] font-semibold text-accent">
                        {rec.weight > 0 ? rec.weight.toFixed(1) : "BGG"}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate text-xs font-semibold text-fg">
                        {displayGameTitle(rec.titleEn, rec.titleRu)}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-fg-subtle">
                        {rec.fromUsername && (
                          <Link
                            href={`/u/${rec.fromUsername}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center rounded bg-accent-muted px-1.5 py-0.5 font-mono text-[10px] text-accent hover:underline"
                          >
                            {lang === "ru"
                              ? `от @${rec.fromUsername}`
                              : `from @${rec.fromUsername}`}
                          </Link>
                        )}
                        {rec.similarToTitle && (
                          <span className="truncate">
                            {lang === "ru"
                              ? `Похожа на ${rec.similarToTitle}`
                              : `Similar to ${rec.similarToTitle}`}
                          </span>
                        )}
                      </div>
                      {rec.sharedMechanics.length > 0 && (
                        <p className="truncate font-mono text-[10px] text-fg-muted">
                          {rec.sharedMechanics.slice(0, 2).join(" · ")}
                        </p>
                      )}
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        disabled={cloningKey === `rec-${rec.id}`}
                        onClick={(e) => handleAddRecommendation(e, rec)}
                        className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-surface px-2 py-1 text-[11px] font-medium text-fg hover:border-accent hover:text-accent cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <Bookmark className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                        <span>{lang === "ru" ? "Хочу" : "Add"}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {wishlist.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface/50 py-14 text-center space-y-2">
              <p className="text-sm text-fg-muted">
                {lang === "ru" ? "Вишлист пока пуст." : "Your wishlist is empty."}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => openCmdWithQuery("")}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" strokeWidth={2} />
                  {lang === "ru" ? "Найти игру" : "Find a game"}
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
              {wishlist.map((game) => (
                <article
                  key={game.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface hover:border-border-strong transition-all"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedGameSlug(game.slug)}
                    className="relative aspect-[3/3.35] w-full overflow-hidden bg-bg-subtle cursor-pointer text-left"
                  >
                    {game.coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={game.coverUrl}
                        alt={game.titleEn}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center px-3 font-mono text-xs text-fg-subtle">
                        {game.titleEn}
                      </div>
                    )}
                    {game.isExpansion && (
                      <span className="absolute top-2.5 left-2.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent border border-accent/40">
                        {lang === "ru" ? "Дополнение" : "Expansion"}
                      </span>
                    )}
                  </button>

                  <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setSelectedGameSlug(game.slug)}
                        className="text-left text-[15px] font-semibold tracking-tight text-fg leading-snug line-clamp-1 hover:text-accent cursor-pointer"
                      >
                        {displayGameTitle(game.titleEn, game.titleRu)}
                      </button>
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-fg-subtle tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <PlayersLabel min={game.minPlayers} max={game.maxPlayers} />
                          · {game.playTimeMin}m · {formatWeight(game.weight)}
                        </span>
                        {(() => {
                          const lk = likeOverrides[game.id] ?? {
                            liked: game.likedByMe,
                            count: game.likesCount,
                            usernames: game.likedByUsernames || [],
                          };
                          const likedByLabel =
                            lk.usernames.length > 0
                              ? (lang === "ru" ? "Понравилось: " : "Liked by: ") +
                                lk.usernames.map((u) => `@${u}`).join(", ")
                              : lang === "ru"
                                ? "Нравится"
                                : "Like";
                          return (
                            <button
                              type="button"
                              disabled={!currentUser}
                              onClick={(e) => handleToggleLike(e, game)}
                              title={likedByLabel}
                              className={cn(
                                "-my-2.5 -mr-2 inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-md px-2 transition-colors touch-manipulation",
                                lk.liked
                                  ? "text-rose-400"
                                  : "text-fg-subtle hover:text-rose-400",
                                currentUser ? "cursor-pointer" : "cursor-default"
                              )}
                            >
                              <Heart
                                className={cn("h-3.5 w-3.5", lk.liked && "fill-current")}
                                strokeWidth={1.75}
                              />
                              {lk.count > 0 && <span>{lk.count}</span>}
                            </button>
                          );
                        })()}
                      </div>

                      {game.friendsStatus && game.friendsStatus.length > 0 && (() => {
                        const alsoOwns = game.friendsStatus.filter((f) => f.status === "owns");
                        const alsoWishes = game.friendsStatus.filter((f) => f.status === "wishlist");
                        return (
                          <div className="space-y-1 pt-1">
                            {alsoOwns.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[10px] font-medium text-fg-subtle mr-0.5">
                                  {lang === "ru" ? "Также у:" : "Also owns:"}
                                </span>
                                {alsoOwns.slice(0, 3).map((fr) => (
                                  <Link
                                    key={fr.userId}
                                    href={`/u/${fr.username}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 text-[10px] text-fg-muted hover:border-accent hover:text-fg transition-colors"
                                  >
                                    {fr.avatarUrl ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={fr.avatarUrl}
                                        alt={`@${fr.username}`}
                                        className="h-3.5 w-3.5 rounded-full object-cover"
                                      />
                                    ) : (
                                      <span
                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: fr.avatarColor }}
                                      />
                                    )}
                                    <span className="truncate max-w-[110px]">@{fr.username}</span>
                                  </Link>
                                ))}
                              </div>
                            )}
                            {alsoWishes.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[10px] font-medium text-fg-subtle mr-0.5">
                                  {lang === "ru" ? "В вишлисте:" : "Wishlist:"}
                                </span>
                                {alsoWishes.slice(0, 2).map((fr) => (
                                  <Link
                                    key={fr.userId}
                                    href={`/u/${fr.username}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 text-[10px] text-fg-muted hover:border-accent hover:text-fg transition-colors"
                                  >
                                    {fr.avatarUrl ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={fr.avatarUrl}
                                        alt={`@${fr.username}`}
                                        className="h-3.5 w-3.5 rounded-full object-cover"
                                      />
                                    ) : (
                                      <span
                                        className="h-2.5 w-2.5 rounded-full shrink-0"
                                        style={{ backgroundColor: fr.avatarColor }}
                                      />
                                    )}
                                    <span className="truncate max-w-[110px]">@{fr.username}</span>
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    {isOwner ? (
                      <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                        <button
                          type="button"
                          onClick={() => handleMoveWishlistToShelf(game.id)}
                          className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer"
                        >
                          {lang === "ru" ? "На полку" : "Move to Shelf"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWishlistItem(game)}
                          className="rounded-md px-2 py-1 text-xs text-fg-subtle hover:text-danger cursor-pointer"
                        >
                          {lang === "ru" ? "Убрать" : "Remove"}
                        </button>
                      </div>
                    ) : currentUser ? (() => {
                      const status = clonedStatus[game.id] ?? game.myStatus;
                      if (status === "owns") {
                        return (
                          <div className="flex items-center gap-1 border-t border-border pt-2.5 text-[11px] text-success font-medium">
                            <Check className="h-3 w-3" />
                            <span>{lang === "ru" ? "На вашей полке" : "On your shelf"}</span>
                          </div>
                        );
                      }
                      return (
                        <div className="flex items-center gap-1.5 border-t border-border pt-2.5">
                          <button
                            type="button"
                            disabled={cloningKey === `${game.id}-s`}
                            onClick={(e) => handleCloneGame(e, game.id, false)}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-accent px-2 py-1 text-[11px] font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="h-3 w-3" />
                            <span>{lang === "ru" ? "На полку" : "My Shelf"}</span>
                          </button>
                          {status === "wishlist" ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] text-fg-muted">
                              <Check className="h-2.5 w-2.5 text-accent" />
                              {lang === "ru" ? "В вишлисте" : "Wishlisted"}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={cloningKey === `${game.id}-w`}
                              onClick={(e) => handleCloneGame(e, game.id, true)}
                              className="inline-flex items-center justify-center gap-1 rounded-md border border-border-strong bg-bg px-2 py-1 text-[11px] text-fg-muted hover:border-accent hover:text-accent cursor-pointer disabled:opacity-50"
                            >
                              <span>{lang === "ru" ? "Хочу" : "Wishlist"}</span>
                            </button>
                          )}
                        </div>
                      );
                    })() : null}
                  </div>
                </article>
              ))}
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
                          <PlayerAvatar name={p.name} color={p.color} avatarUrl={p.avatarUrl} size={18} />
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
                        {displayGameTitle(g.titleEn, g.titleRu)}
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
            {isOwner && (
              <div className="rounded-lg border border-border bg-surface p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                    {lang === "ru" ? "Журнал партий" : "Play Log"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickingPlayGame((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{lang === "ru" ? "Записать партию" : "Log Play"}</span>
                  </button>
                </div>

                {pickingPlayGame && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-border max-h-56 overflow-y-auto">
                    {games.map((g) => (
                      <Link
                        key={g.id}
                        href={`/games/${g.slug}/score?u=${owner.username}`}
                        className="flex items-center gap-2.5 rounded-lg border border-border bg-bg p-2 hover:border-accent transition-colors"
                      >
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border bg-surface">
                          {g.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={g.coverUrl}
                              alt={g.titleEn}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center font-mono text-[9px] text-fg-subtle">
                              BOX
                            </div>
                          )}
                        </div>
                        <span className="truncate text-xs font-medium text-fg">
                          {displayGameTitle(g.titleEn, g.titleRu)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}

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

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isOwner && (
                      <>
                        <Link
                          href={`/games/${play.gameSlug}/score?u=${owner.username}&playId=${play.id}`}
                          title={lang === "ru" ? "Редактировать партию" : "Edit play"}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-bg text-fg-muted hover:border-accent hover:text-accent"
                        >
                          <Pencil className="h-3 w-3" strokeWidth={1.6} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDeletePlay(play.id)}
                          title={lang === "ru" ? "Удалить партию" : "Delete play"}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-bg text-fg-muted hover:border-danger/60 hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" strokeWidth={1.6} />
                        </button>
                      </>
                    )}
                    <Link
                      href={`/games/${play.gameSlug}/score?u=${owner.username}`}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2.5 py-1 text-[11px] text-fg-muted hover:text-fg"
                    >
                      <Calculator className="h-3 w-3" strokeWidth={1.5} />
                      <span>{t("scoreCalculator")}</span>
                    </Link>
                  </div>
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
                        <span className="flex items-center gap-1.5 min-w-0">
                          <PlayerAvatar
                            name={res.playerName}
                            color={res.avatarColor}
                            avatarUrl={res.avatarUrl}
                            size={18}
                          />
                          <span className="truncate text-xs font-medium text-fg">
                            {res.isWinner ? "♛ " : ""}
                            {res.playerName}
                          </span>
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-fg-muted leading-relaxed">
              {lang === "ru"
                ? "Задайте число игроков (или привяжите опрос в Telegram) — Polka автоматически подберёт подходящие игры."
                : "Set player count (or link a Telegram poll) — Polka automatically filters fitting games for the table."}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  if (creatingNight && !editingNightSlug) {
                    setCreatingNight(false);
                  } else {
                    openNewNightForm();
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg cursor-pointer shrink-0 w-full sm:w-auto"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t("planNight")}</span>
              </button>
            )}
          </div>

          {creatingNight && isOwner && (
            <form
              onSubmit={handleSaveNight}
              className="rounded-xl border border-border-strong bg-surface p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <h3 className="text-sm font-semibold text-fg">
                  {editingNightSlug
                    ? lang === "ru"
                      ? "Редактировать игротеку"
                      : "Edit Game Night"
                    : lang === "ru"
                      ? "Новая игротека"
                      : "New Game Night"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNight(false);
                    setEditingNightSlug(null);
                  }}
                  className="text-fg-subtle hover:text-fg cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Players count selector first (drives smart game filtering) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    {lang === "ru" ? "Сколько игроков за столом" : "Players at the table"}
                  </label>
                  <span className="font-mono text-xs font-semibold text-accent tabular-nums">
                    {nightPlayers} {lang === "ru" ? "игр." : "players"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setNightPlayers(n)}
                      className={cn(
                        "h-9 min-w-[2.5rem] rounded-lg border font-mono text-xs font-medium cursor-pointer transition-colors",
                        nightPlayers === n
                          ? "border-accent bg-accent text-accent-fg"
                          : "border-border bg-bg text-fg-muted hover:border-border-strong hover:text-fg"
                      )}
                    >
                      {n === 8 ? "8+" : n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Visual Game Picker automatically filtered for player count */}
              {(() => {
                const fittingGames = games.filter((g) => {
                  const eff = computeEffectivePlayers(g, g.expansions);
                  return nightPlayers >= eff.minP && nightPlayers <= eff.maxP;
                });
                const pool = nightShowAllGames ? games : fittingGames;
                return (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                        {lang === "ru"
                          ? `Подходящие игры на ${nightPlayers} (${fittingGames.length})`
                          : `Games fitting ${nightPlayers} players (${fittingGames.length})`}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setNightShowAllGames((v) => !v)}
                          className={cn(
                            "rounded-md border px-2 py-1 text-[11px] cursor-pointer transition-colors",
                            nightShowAllGames
                              ? "border-accent bg-accent-muted text-accent"
                              : "border-border bg-bg text-fg-muted hover:text-fg"
                          )}
                        >
                          {nightShowAllGames
                            ? lang === "ru"
                              ? `Только на ${nightPlayers}`
                              : `Only ${nightPlayers}P`
                            : lang === "ru"
                              ? `Все (${games.length})`
                              : `All (${games.length})`}
                        </button>
                        {games.length > 6 && (
                          <input
                            value={nightGameQuery}
                            onChange={(e) => setNightGameQuery(e.target.value)}
                            placeholder={lang === "ru" ? "Фильтр…" : "Filter…"}
                            className="w-28 sm:w-36 rounded-md border border-border bg-bg px-2 py-1 text-[11px] text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong"
                          />
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
                      {/* Open Vote card */}
                      <button
                        type="button"
                        onClick={() => setNightGameId("")}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors cursor-pointer",
                          nightGameId === ""
                            ? "border-accent bg-accent-muted text-fg"
                            : "border-border bg-bg text-fg-muted hover:border-border-strong"
                        )}
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-accent">
                          <Dices className="h-5 w-5" strokeWidth={1.6} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-fg">
                            {lang === "ru" ? "Открытое голосование" : "Open vote"}
                          </div>
                          <div className="truncate text-[10px] text-fg-subtle">
                            {lang === "ru" ? "Гости выберут из подходящих" : "Guests vote on fitting games"}
                          </div>
                        </div>
                      </button>

                      {pool
                        .filter((g) => {
                          const q = nightGameQuery.trim().toLowerCase();
                          if (!q) return true;
                          return `${g.titleEn} ${g.titleRu || ""}`.toLowerCase().includes(q);
                        })
                        .map((g) => {
                          const selected = nightGameId === String(g.id);
                          const eff = computeEffectivePlayers(g, g.expansions);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => {
                                setNightGameId(String(g.id));
                                if (!nightTitle.trim()) {
                                  setNightTitle(`${displayGameTitle(g.titleEn, g.titleRu)} Night`);
                                }
                              }}
                              className={cn(
                                "flex items-center gap-2.5 rounded-lg border p-2 text-left transition-colors cursor-pointer",
                                selected
                                  ? "border-accent bg-accent-muted text-fg"
                                  : "border-border bg-bg text-fg-muted hover:border-border-strong"
                              )}
                            >
                              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border bg-surface">
                                {g.coverUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={g.coverUrl}
                                    alt={g.titleEn}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center font-mono text-[9px] text-fg-subtle">
                                    BOX
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-medium text-fg">
                                  {displayGameTitle(g.titleEn, g.titleRu)}
                                </div>
                                <div className="font-mono text-[10px] text-fg-subtle tabular-nums">
                                  <PlayersLabel min={eff.minP} max={eff.maxP} /> · {g.playTimeMin}m
                                </div>
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                );
              })()}

              {/* Optional Telegram Poll link */}
              <div className="space-y-1">
                <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                  {lang === "ru"
                    ? "Ссылка на опрос в Telegram (опционально — ответьте /polka <slug> в чате)"
                    : "Telegram poll link (optional — reply /polka <slug> to poll in chat to auto-sync players)"}
                </label>
                <input
                  value={nightTelegramPollUrl}
                  onChange={(e) => setNightTelegramPollUrl(e.target.value)}
                  placeholder="https://t.me/c/..."
                  className="w-full rounded-md border border-border bg-bg px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    {lang === "ru" ? "Название вечера" : "Night title"}
                  </label>
                  <input
                    required
                    value={nightTitle}
                    onChange={(e) => setNightTitle(e.target.value)}
                    placeholder={lang === "ru" ? "Пятничная игротека" : "Friday Woodland Night"}
                    className="w-full rounded-md border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    {lang === "ru" ? "Начало" : "Start time"}
                  </label>
                  <input
                    required
                    type="datetime-local"
                    value={nightDate}
                    onChange={(e) => syncStartTime(e.target.value)}
                    className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 font-mono text-xs text-fg outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                      {lang === "ru" ? "Конец" : "End time"}
                    </label>
                    <input
                      type="time"
                      value={nightEndTime}
                      onChange={(e) => syncEndTime(e.target.value)}
                      className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 font-mono text-xs text-fg outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                      {lang === "ru" ? "Всего (мин)" : "Total (min)"}
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={1440}
                      value={nightDurationMin}
                      onChange={(e) => syncOverallDuration(e.target.value)}
                      placeholder="240"
                      className="w-full rounded-md border border-border-strong bg-bg px-2.5 py-2 font-mono text-xs text-fg outline-none tabular-nums"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                      {lang === "ru" ? "Кол-во игроков и заметки" : "Target players & notes"}
                    </label>
                    {Number(nightDurationMin) >= 15 && (
                      <span className="font-mono text-[11px] text-accent tabular-nums">
                        {lang === "ru" ? "Длительность:" : "Duration:"}{" "}
                        {formatDurationLabel(Number(nightDurationMin))}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={nightPlayers}
                      onChange={(e) => setNightPlayers(Number(e.target.value))}
                      className="w-20 rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg outline-none tabular-nums"
                    />
                    <input
                      value={nightNotes}
                      onChange={(e) => setNightNotes(e.target.value)}
                      placeholder={lang === "ru" ? "Комментарий для гостей" : "Notes for guests"}
                      className="flex-1 rounded-md border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Players Picker: Existing Users + Play History + Custom */}
              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                    {lang === "ru" ? "Игроки за столом" : "Players at the table"} ({nightRoster.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      value={nightPlayerDraft}
                      onChange={(e) => setNightPlayerDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addNightPlayer(nightPlayerDraft);
                          setNightPlayerDraft("");
                        }
                      }}
                      placeholder={lang === "ru" ? "Имя игрока…" : "Add player name…"}
                      className="w-40 rounded-md border border-border bg-bg px-2.5 py-1 text-xs text-fg outline-none focus:border-border-strong"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        addNightPlayer(nightPlayerDraft);
                        setNightPlayerDraft("");
                      }}
                      className="rounded-md border border-border bg-bg px-2.5 py-1 text-xs text-fg-muted hover:text-fg cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Selected players */}
                {nightRoster.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {nightRoster.map((name) => (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1 rounded-md border border-accent/50 bg-accent-muted px-2 py-0.5 text-xs text-accent"
                      >
                        <span>{name}</span>
                        <button
                          type="button"
                          onClick={() => removeNightPlayer(name)}
                          className="hover:text-fg cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Quick-pick chips from existing Polka users & play history */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from(
                    new Map([
                      ...existingUsers.map((u) => [u.username.toLowerCase(), `@${u.username}`] as const),
                      ...leaderboard.map((p) => [p.name.toLowerCase(), p.name] as const),
                    ]).values()
                  )
                    .filter((name) => !nightRoster.some((r) => r.toLowerCase() === name.toLowerCase()))
                    .slice(0, 12)
                    .map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => addNightPlayer(name)}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[11px] text-fg-muted hover:border-border-strong hover:text-fg cursor-pointer"
                      >
                        <Plus className="h-2.5 w-2.5" />
                        <span>{name}</span>
                      </button>
                    ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNight(false);
                    setEditingNightSlug(null);
                  }}
                  className="rounded-md border border-border px-3 py-2 text-xs text-fg-muted hover:text-fg cursor-pointer"
                >
                  {lang === "ru" ? "Отмена" : "Cancel"}
                </button>
                <button
                  type="submit"
                  className="rounded-md bg-accent px-4 py-2 text-xs font-medium text-accent-fg cursor-pointer hover:opacity-90"
                >
                  {editingNightSlug
                    ? lang === "ru"
                      ? "Сохранить изменения"
                      : "Save Changes"
                    : lang === "ru"
                      ? "Создать игротеку"
                      : "Create Game Night"}
                </button>
              </div>
            </form>
          )}

          {(() => {
            const nowMs = Date.now();
            const isPastEvent = (ev: PublicEvent) => {
              const endMs = ev.endsAt
                ? new Date(ev.endsAt).getTime()
                : new Date(ev.scheduledAt).getTime() + (ev.maxDurationMin || 180) * 60 * 1000;
              return endMs < nowMs;
            };
            const upcomingEvents = events
              .filter((ev) => !isPastEvent(ev))
              .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
            const pastEvents = events
              .filter((ev) => isPastEvent(ev))
              .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());

            const handleAddEventToCalendar = (ev: PublicEvent, gameTitle?: string) => {
              const startMs = new Date(ev.scheduledAt).getTime();
              const endMs = ev.endsAt
                ? new Date(ev.endsAt).getTime()
                : startMs + (ev.maxDurationMin || 180) * 60 * 1000;
              const details = [
                gameTitle ? `Game: ${gameTitle}` : null,
                ev.notes || null,
                typeof window !== "undefined" ? `${window.location.origin}/night/${ev.slug}` : "",
              ]
                .filter(Boolean)
                .join("\n");

              const androidBridge = (
                window as unknown as {
                  PolkaAndroid?: {
                    addToCalendar?: (
                      title: string,
                      startMs: number,
                      endMs: number,
                      location: string,
                      description: string
                    ) => void;
                  };
                }
              ).PolkaAndroid;

              if (androidBridge?.addToCalendar) {
                androidBridge.addToCalendar(
                  ev.title,
                  startMs,
                  endMs,
                  ev.location || "",
                  details
                );
                return;
              }
              if (/android/i.test(navigator.userAgent)) {
                const intentUrl =
                  `intent:#Intent;action=android.intent.action.INSERT;` +
                  `type=vnd.android.cursor.dir/event;` +
                  `S.title=${encodeURIComponent(ev.title)};` +
                  `l.beginTime=${startMs};` +
                  `l.endTime=${endMs};` +
                  `S.eventLocation=${encodeURIComponent(ev.location || "")};` +
                  `S.description=${encodeURIComponent(details)};end`;
                window.location.href = intentUrl;
                return;
              }
              window.location.href = `/api/events/calendar.ics?slug=${encodeURIComponent(ev.slug)}`;
            };

            const upcomingConfirmed = upcomingEvents.filter((ev) => ev.status === "locked");
            const upcomingPending = upcomingEvents.filter((ev) => ev.status !== "locked");

            const handleToggleNightStatus = async (ev: PublicEvent) => {
              const next: "open" | "locked" = ev.status === "locked" ? "open" : "locked";
              const res = await fetch(`/api/events/${ev.slug}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: next }),
              });
              if (res.ok) router.refresh();
            };

            const renderEventCard = (ev: PublicEvent, passed: boolean) => {
              const linkedGame = ev.gameId ? games.find((g) => g.id === ev.gameId) : null;
              const confirmed = ev.status === "locked";
              return (
                <div
                  key={ev.id}
                  className={cn(
                    "group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 sm:p-4 transition-colors",
                    passed
                      ? "border-border/60 bg-bg-subtle/50 opacity-75 hover:opacity-100 hover:border-border-strong"
                      : confirmed
                        ? "border-success/50 bg-surface hover:border-success"
                        : "border-dashed border-border-strong bg-surface/80 hover:border-accent/70"
                  )}
                >
                  <Link href={`/night/${ev.slug}`} className="flex items-center gap-3 min-w-0 flex-1">
                    {linkedGame?.coverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={linkedGame.coverUrl}
                        alt={linkedGame.titleEn}
                        className={cn(
                          "h-12 w-12 shrink-0 rounded-lg object-cover border border-border",
                          passed && "grayscale-[40%]"
                        )}
                      />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <h3 className="text-sm font-semibold text-fg truncate group-hover:text-accent transition-colors">
                          {ev.title}
                        </h3>
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium",
                            passed
                              ? "bg-surface text-fg-subtle border border-border"
                              : confirmed
                                ? "bg-success/15 text-success border border-success/30"
                                : "bg-bg text-fg-subtle border border-dashed border-border-strong"
                          )}
                        >
                          {passed ? (
                            lang === "ru" ? "Прошла" : "Past"
                          ) : confirmed ? (
                            <>
                              <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                              {lang === "ru" ? "Подтверждена" : "Confirmed"}
                            </>
                          ) : lang === "ru" ? (
                            "Не подтверждена"
                          ) : (
                            "Not confirmed"
                          )}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-fg-subtle tabular-nums">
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
                          {ev.endsAt && (
                            <>
                              {" – "}
                              {new Date(ev.endsAt).toLocaleTimeString(
                                lang === "ru" ? "ru-RU" : "en-US",
                                { hour: "2-digit", minute: "2-digit" }
                              )}
                            </>
                          )}
                        </span>
                        {ev.maxDurationMin && (
                          <span className="inline-flex items-center gap-1 text-accent">
                            <Clock className="h-3 w-3" />
                            {formatDurationLabel(ev.maxDurationMin)}
                          </span>
                        )}
                        <span>· {ev.targetPlayers}P</span>
                      </div>
                    </div>
                  </Link>

                  <div className="flex items-center justify-end gap-1.5 shrink-0 border-t border-border pt-2.5 sm:border-0 sm:pt-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const url = `${window.location.origin}/night/${ev.slug}`;
                        await navigator.clipboard.writeText(url).catch(() => {});
                        setCopiedNightId(ev.id);
                        setTimeout(() => setCopiedNightId(null), 1800);
                      }}
                      title={lang === "ru" ? "Скопировать ссылку" : "Copy link"}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-bg text-fg-muted hover:border-accent hover:text-accent transition-colors cursor-pointer"
                    >
                      {copiedNightId === ev.id ? (
                        <Check className="h-3.5 w-3.5 text-success" strokeWidth={1.75} />
                      ) : (
                        <Share2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                      )}
                    </button>
                    {!passed && (
                      <button
                        type="button"
                        onClick={() =>
                          handleAddEventToCalendar(
                            ev,
                            linkedGame ? displayGameTitle(linkedGame.titleEn, linkedGame.titleRu) : undefined
                          )
                        }
                        title={lang === "ru" ? "Добавить в календарь" : "Add to Calendar"}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-bg text-fg-muted hover:border-accent hover:text-accent transition-colors cursor-pointer"
                      >
                        <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.6} />
                      </button>
                    )}
                    {isOwner && (
                      <>
                        {!passed && (
                          <button
                            type="button"
                            onClick={() => handleToggleNightStatus(ev)}
                            title={
                              confirmed
                                ? lang === "ru"
                                  ? "Снять подтверждение"
                                  : "Reopen"
                                : lang === "ru"
                                  ? "Подтвердить игротеку"
                                  : "Confirm game night"
                            }
                            className={cn(
                              "inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors cursor-pointer",
                              confirmed
                                ? "border border-success/40 bg-success/10 text-success hover:bg-success/20"
                                : "border border-border bg-bg text-fg-muted hover:border-success hover:text-success"
                            )}
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={2} />
                            <span className="hidden sm:inline">
                              {confirmed
                                ? lang === "ru"
                                  ? "Подтв."
                                  : "Confirmed"
                                : lang === "ru"
                                  ? "Подтвердить"
                                  : "Confirm"}
                            </span>
                          </button>
                        )}
                        {linkedGame && (
                          <Link
                            href={`/games/${linkedGame.slug}/score?u=${owner.username}&night=${ev.slug}`}
                            title={lang === "ru" ? "Записать счёт" : "Record Scores"}
                            className="inline-flex h-8 items-center gap-1 rounded-md border border-accent/60 bg-accent-muted px-2.5 text-xs font-medium text-accent hover:bg-accent hover:text-accent-fg transition-colors"
                          >
                            <Calculator className="h-3.5 w-3.5" strokeWidth={1.6} />
                            <span className="hidden sm:inline">
                              {lang === "ru" ? "Счёт" : "Scores"}
                            </span>
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditNightForm(ev)}
                          title={lang === "ru" ? "Редактировать" : "Edit"}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-bg text-fg-muted hover:border-accent hover:text-accent cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.6} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNight(ev.slug)}
                          title={lang === "ru" ? "Удалить" : "Delete"}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-bg text-fg-muted hover:border-danger/60 hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                        </button>
                      </>
                    )}
                    <Link
                      href={`/night/${ev.slug}`}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-bg px-2.5 font-mono text-xs text-fg-muted hover:text-fg"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Link>
                  </div>
                </div>
              );
            };

            return (
              <div className="space-y-6">
                {upcomingConfirmed.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-success">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                      {lang === "ru" ? "Подтверждённые" : "Confirmed"} ({upcomingConfirmed.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {upcomingConfirmed.map((ev) => renderEventCard(ev, false))}
                    </div>
                  </div>
                )}

                {upcomingPending.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                      {lang === "ru" ? "Не подтверждены" : "Not confirmed yet"} ({upcomingPending.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {upcomingPending.map((ev) => renderEventCard(ev, false))}
                    </div>
                  </div>
                )}

                {pastEvents.length > 0 && (
                  <div className="space-y-2.5 pt-4 border-t border-border-strong">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">
                      {lang === "ru" ? "Прошедшие игротеки" : "Past Game Nights"} ({pastEvents.length})
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {pastEvents.map((ev) => renderEventCard(ev, true))}
                    </div>
                  </div>
                )}

                {events.length === 0 && (
                  <p className="text-xs text-fg-subtle py-4">
                    {lang === "ru" ? "Игротек пока нет." : "No game nights scheduled yet."}
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Expandable Avatar Lightbox */}
      {avatarLightboxOpen && owner.avatarUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={() => setAvatarLightboxOpen(false)}
        >
          <div
            className="relative max-w-lg w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setAvatarLightboxOpen(false)}
              className="self-end inline-flex h-9 w-9 items-center justify-center rounded-full border border-border-strong bg-surface text-fg hover:text-accent cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={owner.avatarUrl}
              alt={`@${owner.username}`}
              className="max-h-[78vh] max-w-full rounded-2xl border border-border-strong object-contain shadow-2xl"
            />
            <div className="font-mono text-xs text-fg-muted">
              @{owner.username}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border-strong bg-bg/95 backdrop-blur-md">
        <div className="grid grid-cols-3 h-14">
          <button
            type="button"
            onClick={() => setActiveTab("shelf")}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors",
              activeTab === "shelf" ? "text-accent" : "text-fg-subtle"
            )}
          >
            <Library className="h-4 w-4" strokeWidth={1.8} />
            <span>{t("shelf")}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("wishlist")}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors",
              activeTab === "wishlist" ? "text-accent" : "text-fg-subtle"
            )}
          >
            <Bookmark className="h-4 w-4" strokeWidth={1.8} />
            <span>{lang === "ru" ? "Вишлист" : "Wishlist"}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("nights")}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors",
              activeTab === "nights" ? "text-accent" : "text-fg-subtle"
            )}
          >
            <CalendarDays className="h-4 w-4" strokeWidth={1.8} />
            <span>{t("nights")}</span>
          </button>
        </div>
      </nav>

      {/* Slide-over Game Detail Drawer */}
      <GameDetailDrawer
        game={activeGame}
        allBaseGames={games}
        gamePlays={activeGame ? plays.filter((p) => p.gameId === activeGame.id) : []}
        onSelectGame={(slug) => setSelectedGameSlug(slug)}
        ownerUsername={owner.username}
        isOwner={isOwner}
        canEditPlays={Boolean(currentUser)}
        onClose={() => setSelectedGameSlug(null)}
      />

      {/* Cmd+K One-Click Importer — strictly only enabled when viewing your own shelf */}
      <CmdImportModal enabled={isOwner} />
      </div>
    </div>
  );
}
