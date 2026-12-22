"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  Users,
  Clock,
  Gauge,
  Star,
  Calculator,
  BookOpen,
  ExternalLink,
  Check,
  Plus,
  Upload,
  Sparkles,
  StickyNote,
  Trash2,
  FileText,
  Globe,
  Play,
  Dices,
  ScrollText,
  Layers,
  Image as ImageIcon,
  Bookmark,
  Share2,
  RectangleVertical,
  RefreshCw,
} from "lucide-react";
import { sizedCover } from "@/lib/covers";
import { useUI } from "@/lib/i18n";
import type { ShelfGameDTO } from "@/lib/queries";
import { aggregateSleeves, formatMm, labelSleeveSize, type SleeveSpec } from "@/lib/sleeves";
import {
  displayGameTitle,
  effectiveRulebookLanguage,
  cn,
  computeEffectivePlayers,
  formatPlayers,
  formatWeight,
  weightLabel,
} from "@/lib/utils";
import { MarkdownView } from "./markdown-view";
import { BggLogo, PdfLogo, SourceLogo, TelegramLogo, TeseraLogo, YouTubeLogo } from "./brand-icons";
import { CommentsSection } from "./comments-section";

interface DrawerPlayItem {
  id: number;
  playedAt: Date | string;
  durationMin: number | null;
  notes: string | null;
  results: Array<{
    id: number;
    playerName: string;
    score: number;
    isWinner: boolean;
    avatarColor: string;
    avatarUrl?: string | null;
  }>;
}

export function GameDetailDrawer({
  game,
  allBaseGames = [],
  gamePlays = [],
  onSelectGame,
  ownerUsername,
  isOwner,
  canEditPlays,
  onClose,
}: {
  game: ShelfGameDTO | null;
  allBaseGames?: ShelfGameDTO[];
  gamePlays?: DrawerPlayItem[];
  onSelectGame?: (slug: string) => void;
  ownerUsername: string;
  isOwner: boolean;
  canEditPlays?: boolean;
  onClose: () => void;
}) {
  const allowPlayCountEdit = canEditPlays ?? isOwner;
  const { lang, setLang, t, pick } = useUI();
  const router = useRouter();

  // Active owned expansions toggled at the table to recalculate player count & duration
  const [activeExpIds, setActiveExpIds] = useState<number[]>([]);
  const [ruleTab, setRuleTab] = useState<"base" | "expansion" | "cheatsheet">("cheatsheet");
  const [selectedRuleId, setSelectedRuleId] = useState<number | null>(null);

  // Owner inline controls
  const [showAddRule, setShowAddRule] = useState(false);
  const [ruleMode, setRuleMode] = useState<"pdf-url" | "pdf-upload" | "markdown">("pdf-upload");
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleLang, setRuleLang] = useState<"en" | "ru">(lang);
  const [ruleCat, setRuleCat] = useState<"base" | "expansion" | "cheatsheet">("base");
  const [ruleUrl, setRuleUrl] = useState("");
  const [ruleMd, setRuleMd] = useState("");
  const [ruleFile, setRuleFile] = useState<File | null>(null);
  const [savingRule, setSavingRule] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [editRuleTitle, setEditRuleTitle] = useState("");
  const [editRuleUrl, setEditRuleUrl] = useState("");
  const [editRuleContent, setEditRuleContent] = useState("");
  const [editRuleLang, setEditRuleLang] = useState<"en" | "ru">("ru");
  const [editRuleCat, setEditRuleCat] = useState<"base" | "expansion" | "cheatsheet">("base");
  const [savingRuleEdit, setSavingRuleEdit] = useState(false);

  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [editingTgUrl, setEditingTgUrl] = useState(false);
  const [tgUrlDraft, setTgUrlDraft] = useState("");
  const [bggIdDraft, setBggIdDraft] = useState("");
  const [teseraDraft, setTeseraDraft] = useState("");
  const [extLinksDraft, setExtLinksDraft] = useState<Array<{ label: string; url: string }>>([]);
  const [newExtUrl, setNewExtUrl] = useState("");
  const [newExtLabel, setNewExtLabel] = useState("");
  const [savingTgUrl, setSavingTgUrl] = useState(false);
  const [editingFullGame, setEditingFullGame] = useState(false);
  const [editTitleEn, setEditTitleEn] = useState("");
  const [editTitleRu, setEditTitleRu] = useState("");
  const [editTaglineEn, setEditTaglineEn] = useState("");
  const [editTaglineRu, setEditTaglineRu] = useState("");
  const [editDescEn, setEditDescEn] = useState("");
  const [editDescRu, setEditDescRu] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editMechs, setEditMechs] = useState("");
  const [editCoverUrl, setEditCoverUrl] = useState("");
  const [savingFullGame, setSavingFullGame] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [playInlineVideo, setPlayInlineVideo] = useState(false);
  const [autoGallery, setAutoGallery] = useState<string[] | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [pullingTgPhotos, setPullingTgPhotos] = useState(false);
  const [bggSyncInput, setBggSyncInput] = useState("");
  const [bggSyncStatus, setBggSyncStatus] = useState<string | null>(null);
  const [nestingParentId, setNestingParentId] = useState<string>("");
  const [discoveringRules, setDiscoveringRules] = useState(false);
  const [discoverStatus, setDiscoverStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletingGame, setDeletingGame] = useState(false);
  const [inspectedExpId, setInspectedExpId] = useState<number | null>(null);
  const [sleevesByGameId, setSleevesByGameId] = useState<Record<number, SleeveSpec[]>>({});
  const [loadingSleeves, setLoadingSleeves] = useState(false);
  const [syncingSleeves, setSyncingSleeves] = useState(false);
  const [editingSleevesTargetId, setEditingSleevesTargetId] = useState<number | null>(null);
  const [sleevesDraft, setSleevesDraft] = useState<Array<{ widthMm: string; heightMm: string; count: string; note: string }>>([]);
  const [savingSleeves, setSavingSleeves] = useState(false);

  useEffect(() => {
    if (!game) {
      setSleevesByGameId({});
      setEditingSleevesTargetId(null);
      return;
    }
    const initial: Record<number, SleeveSpec[]> = {
      [game.id]: Array.isArray(game.sleeves) ? game.sleeves : [],
    };
    for (const exp of game.expansions) {
      initial[exp.id] = Array.isArray(exp.sleeves) ? exp.sleeves : [];
    }
    setSleevesByGameId(initial);
    setEditingSleevesTargetId(null);

    const needsAutoFetch =
      (Boolean(game.bggId) && initial[game.id].length === 0) ||
      game.expansions.some((e) => Boolean(e.bggId) && (initial[e.id]?.length ?? 0) === 0);

    if (!needsAutoFetch) return;

    let cancelled = false;
    setLoadingSleeves(true);
    fetch(`/api/games/${game.id}/sleeves`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { byGameId?: Record<string, SleeveSpec[]> } | null) => {
        if (cancelled || !data?.byGameId) return;
        const merged: Record<number, SleeveSpec[]> = { ...initial };
        for (const [k, v] of Object.entries(data.byGameId)) {
          merged[Number(k)] = Array.isArray(v) ? v : [];
        }
        setSleevesByGameId(merged);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSleeves(false);
      });
    return () => {
      cancelled = true;
    };
  }, [game]);

  const handleSyncSleevesFromBgg = async () => {
    if (!game || !isOwner) return;
    setSyncingSleeves(true);
    try {
      const res = await fetch(`/api/games/${game.id}/sleeves?refresh=1`);
      if (res.ok) {
        const data = (await res.json()) as { byGameId?: Record<string, SleeveSpec[]> };
        if (data.byGameId) {
          const next: Record<number, SleeveSpec[]> = {};
          for (const [k, v] of Object.entries(data.byGameId)) {
            next[Number(k)] = Array.isArray(v) ? v : [];
          }
          setSleevesByGameId(next);
          router.refresh();
        }
      }
    } finally {
      setSyncingSleeves(false);
    }
  };

  const openSleevesEditor = (targetId: number) => {
    const current = sleevesByGameId[targetId] || [];
    setEditingSleevesTargetId(targetId);
    setSleevesDraft(
      current.length > 0
        ? current.map((s) => ({
            widthMm: String(s.widthMm),
            heightMm: String(s.heightMm),
            count: String(s.count),
            note: s.note || "",
          }))
        : [{ widthMm: "63.5", heightMm: "88", count: "", note: "" }]
    );
  };

  const handleSaveSleeves = async () => {
    if (!editingSleevesTargetId || !isOwner) return;
    const cleaned: SleeveSpec[] = sleevesDraft
      .map((row) => ({
        widthMm: Number(row.widthMm.replace(",", ".")),
        heightMm: Number(row.heightMm.replace(",", ".")),
        count: Math.round(Number(row.count)),
        note: row.note.trim() || null,
      }))
      .filter(
        (s) =>
          Number.isFinite(s.widthMm) &&
          s.widthMm >= 10 &&
          Number.isFinite(s.heightMm) &&
          s.heightMm >= 10 &&
          Number.isFinite(s.count) &&
          s.count >= 1
      );
    setSavingSleeves(true);
    try {
      const res = await fetch(`/api/games/${editingSleevesTargetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sleeves: cleaned }),
      });
      if (res.ok) {
        setSleevesByGameId((prev) => ({ ...prev, [editingSleevesTargetId]: cleaned }));
        setEditingSleevesTargetId(null);
        router.refresh();
      }
    } finally {
      setSavingSleeves(false);
    }
  };

  const handleDeleteGame = async () => {
    if (!game || !isOwner) return;
    setDeletingGame(true);
    try {
      const res = await fetch(`/api/games/${game.id}`, { method: "DELETE" });
      if (res.ok) {
        setConfirmDelete(false);
        onClose();
        router.refresh();
      }
    } finally {
      setDeletingGame(false);
    }
  };

  const handleDiscoverRules = async () => {
    if (!game || !isOwner) return;
    setDiscoveringRules(true);
    setDiscoverStatus(null);
    try {
      const res = await fetch("/api/rulebooks/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: game.id, includeOwnedExpansions: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDiscoverStatus(
          lang === "ru"
            ? `Найдено +${data.discovered ?? 0}`
            : `Found +${data.discovered ?? 0}`
        );
        router.refresh();
      }
    } finally {
      setDiscoveringRules(false);
    }
  };

  const [playCountLocal, setPlayCountLocal] = useState<number>(game?.playsCount ?? 0);
  const [editingPlays, setEditingPlays] = useState(false);
  const [playsDraft, setPlaysDraft] = useState("");
  const [showSimilar, setShowSimilar] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [editingStats, setEditingStats] = useState(false);
  const [minPDraft, setMinPDraft] = useState("");
  const [maxPDraft, setMaxPDraft] = useState("");
  const [minTimeDraft, setMinTimeDraft] = useState("");
  const [maxTimeDraft, setMaxTimeDraft] = useState("");
  const [weightDraft, setWeightDraft] = useState("");
  const [savingStats, setSavingStats] = useState(false);

  useEffect(() => {
    setPlayCountLocal(game?.playsCount ?? 0);
    setEditingPlays(false);
    setShowSimilar(false);
  }, [game?.id, game?.playsCount]);

  const similarGames = useMemo(() => {
    if (!game || allBaseGames.length <= 1) return [];
    const mechSet = new Set(game.mechanics);
    return allBaseGames
      .filter((other) => other.id !== game.id)
      .map((other) => {
        const sharedMechs = other.mechanics.filter((m) => mechSet.has(m));
        const weightDiff =
          game.weight > 0 && other.weight > 0 ? Math.abs(game.weight - other.weight) : 1.5;
        const timeDiff = Math.abs(game.playTimeMin - other.playTimeMin) / 60;
        const overlapPlayers =
          Math.min(game.maxPlayers, other.maxPlayers) >= Math.max(game.minPlayers, other.minPlayers)
            ? 1
            : 0;
        const score = sharedMechs.length * 3 + Math.max(0, 2 - weightDiff) + Math.max(0, 1.5 - timeDiff) + overlapPlayers;
        return { game: other, sharedMechs, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
  }, [game, allBaseGames]);

  const handleUpdatePlayCount = async (nextCount: number) => {
    if (!game || !allowPlayCountEdit) return;
    const clamped = Math.max(0, Math.min(10000, Math.floor(nextCount)));
    setPlayCountLocal(clamped);
    await fetch(`/api/games/${game.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playCount: clamped }),
    });
    router.refresh();
  };

  const handleSyncBgg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game) return;
    const m = bggSyncInput.trim().match(/(\d{2,8})/);
    if (!m) return;
    setBggSyncStatus(lang === "ru" ? "Синхронизация…" : "Syncing…");
    const res = await fetch(`/api/games/${game.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ syncBggId: Number(m[1]) }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setBggSyncStatus(
        lang === "ru"
          ? `Готово: +${data.syncedExpansions ?? 0} доп.`
          : `Synced +${data.syncedExpansions ?? 0} expansions`
      );
      setBggSyncInput("");
      router.refresh();
    } else {
      setBggSyncStatus(data.error || "Failed");
    }
  };

  const handleNestIntoBase = async () => {
    if (!game || !nestingParentId) return;
    const res = await fetch(`/api/games/${game.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        isExpansion: true,
        parentGameId: Number(nestingParentId),
        isOwned: true,
      }),
    });
    if (res.ok) {
      setNestingParentId("");
      onClose();
      router.refresh();
    }
  };

  useEffect(() => {
    if (!game) return;
    // Owned expansions are always included by default so table stats reflect the full box
    setActiveExpIds(game.expansions.filter((e) => e.isOwned).map((e) => e.id));
    const hasCheat = game.rulebooks.some((r) => r.category === "cheatsheet");
    setRuleTab(hasCheat ? "cheatsheet" : "base");
    setSelectedRuleId(null);
    setShowAddRule(false);
    setEditingNotes(false);
    setConfirmDelete(false);
    setInspectedExpId(null);
    setPlayInlineVideo(false);
    setAutoGallery(null);
    setEditingFullGame(false);
  }, [game]);

  // Automatically fetch component & table setup photos when a game has none cached yet
  useEffect(() => {
    if (!game) return;
    const existing = Array.isArray(game.galleryUrls) ? game.galleryUrls : [];
    if (existing.length > 0) return;
    if (!game.bggId && !game.teseraAlias && !game.telegramUrl) return;
    let active = true;
    fetch(`/api/games/${game.id}/photos/auto`, { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.galleryUrls) && data.galleryUrls.length > 0) {
          setAutoGallery(data.galleryUrls);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [game]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [onClose]);

  const sortExps = (list: ShelfGameDTO["expansions"]) =>
    [...list].sort(
      (a, b) =>
        (a.yearPublished || 9999) - (b.yearPublished || 9999) ||
        a.titleEn.localeCompare(b.titleEn)
    );

  const ownedExpansions = useMemo(
    () => (game ? sortExps(game.expansions.filter((e) => e.isOwned)) : []),
    [game]
  );

  const unownedExpansions = useMemo(
    () => (game ? sortExps(game.expansions.filter((e) => !e.isOwned)) : []),
    [game]
  );

  // Dynamic metadata calculation when expansions are toggled on!
  const computedStats = useMemo(() => {
    if (!game) return { minP: 1, maxP: 4, playMin: 60 };
    const activeExps = ownedExpansions.filter((e) => activeExpIds.includes(e.id));
    const { minP, maxP } = computeEffectivePlayers(game, activeExps);
    const playMin = Math.max(game.playTimeMin, ...activeExps.map((e) => e.playTimeMin));
    return { minP, maxP, playMin };
  }, [game, ownedExpansions, activeExpIds]);

  const allRulebooks = useMemo(() => {
    if (!game) return [];
    const expRules = ownedExpansions.flatMap((e) =>
      e.rulebooks.map((r) => ({
        ...r,
        category: "expansion" as const,
        expId: e.id,
        expTitle: displayGameTitle(e.titleEn, e.titleRu),
        expYear: e.yearPublished ?? null,
        expCoverUrl: e.coverUrl ?? null,
      }))
    );
    const baseRules = game.rulebooks.map((r) => ({
      ...r,
      expId: null as number | null,
      expTitle: null as string | null,
      expYear: null as number | null,
      expCoverUrl: null as string | null,
    }));
    return [...baseRules, ...expRules];
  }, [game, ownedExpansions, pick]);

  const hasEnRules = useMemo(
    () => allRulebooks.some((r) => effectiveRulebookLanguage(r) === "en"),
    [allRulebooks]
  );
  const hasRuRules = useMemo(
    () => allRulebooks.some((r) => effectiveRulebookLanguage(r) === "ru"),
    [allRulebooks]
  );

  // Never put English rules into the Russian section: if only one language exists, show that language;
  // when both exist, strictly filter by the active language tab.
  const effectiveRuleLang: "en" | "ru" =
    hasEnRules && hasRuRules ? lang : hasRuRules ? "ru" : "en";

  const filteredRules = useMemo(() => {
    const rankVisualFirst = (list: typeof allRulebooks) =>
      [...list].sort((a, b) => {
        const score = (r: (typeof allRulebooks)[number]) => {
          const u = r.urlOrPath || "";
          if (/\.(png|jpe?g|webp|svg)([?#].*)?$/i.test(u)) return 0; // visual image aid
          if (u.startsWith("/api/rulebooks/files/") || /\.pdf([?#].*)?$/i.test(u)) return 1; // direct PDF
          if (/youtube\.com\/watch|youtu\.be/i.test(u)) return 2; // embedded YouTube video
          if (r.type === "markdown") return 4; // plain text markdown last
          return 3;
        };
        return score(a) - score(b);
      });

    const byLang = allRulebooks.filter(
      (r) => effectiveRulebookLanguage(r) === effectiveRuleLang
    );
    const byTab = byLang.filter((r) => r.category === ruleTab);
    if (byTab.length > 0) return rankVisualFirst(byTab);
    return rankVisualFirst(byLang);
  }, [allRulebooks, effectiveRuleLang, ruleTab]);

  const currentRule =
    filteredRules.find((r) => r.id === selectedRuleId) || filteredRules[0] || null;

  const toggleExpansionInSession = (id: number) => {
    setActiveExpIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleExpansionOwned = async (expId: number, nextOwned: boolean) => {
    await fetch(`/api/games/${expId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isOwned: nextOwned }),
    });
    if (nextOwned) {
      await fetch("/api/rulebooks/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId: expId, includeOwnedExpansions: false }),
      }).catch(() => {});
    }
    router.refresh();
  };

  const updateExpansionMaxPlayers = async (expId: number, nextMax: number) => {
    const clamped = Math.max(1, Math.min(30, nextMax));
    await fetch(`/api/games/${expId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ maxPlayers: clamped }),
    });
    router.refresh();
  };

  const toggleExpansionWishlisted = async (expId: number, nextWishlisted: boolean) => {
    await fetch(`/api/games/${expId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isWishlisted: nextWishlisted }),
    });
    router.refresh();
  };

  const handleSaveHostNotes = async () => {
    if (!game) return;
    await fetch(`/api/games/${game.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        lang === "ru" ? { hostNotesRu: notesDraft } : { hostNotesEn: notesDraft }
      ),
    });
    setEditingNotes(false);
    router.refresh();
  };

  const handleSaveStats = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game) return;
    const minP = Math.max(1, Math.min(30, Number(minPDraft) || game.minPlayers));
    const maxP = Math.max(minP, Math.min(30, Number(maxPDraft) || game.maxPlayers));
    const minT = Math.max(5, Math.min(1200, Number(minTimeDraft) || game.minPlayTime));
    const maxT = Math.max(minT, Math.min(1200, Number(maxTimeDraft) || game.maxPlayTime));
    const parsedW = Number(weightDraft.replace(",", "."));
    const nextWeight =
      weightDraft.trim() !== "" && Number.isFinite(parsedW) && parsedW >= 0 && parsedW <= 5
        ? Math.round(parsedW * 100) / 100
        : undefined;
    setSavingStats(true);
    try {
      await fetch(`/api/games/${game.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          minPlayers: minP,
          maxPlayers: maxP,
          minPlayTime: minT,
          maxPlayTime: maxT,
          playTimeMin: Math.round((minT + maxT) / 2),
          ...(nextWeight !== undefined ? { weight: nextWeight } : {}),
        }),
      });
      setEditingStats(false);
      router.refresh();
    } finally {
      setSavingStats(false);
    }
  };

  const handleAttachRulebook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game || !ruleTitle.trim()) return;
    setSavingRule(true);
    setRuleError(null);
    try {
      let res: Response;
      if (ruleMode === "pdf-upload" && ruleFile) {
        const fd = new FormData();
        fd.set("gameId", String(game.id));
        fd.set("language", ruleLang);
        fd.set("category", ruleCat);
        fd.set("title", ruleTitle.trim());
        fd.set("file", ruleFile);
        res = await fetch("/api/rulebooks", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/rulebooks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gameId: game.id,
            language: ruleLang,
            category: ruleCat,
            title: ruleTitle.trim(),
            type: ruleMode === "markdown" ? "markdown" : "pdf",
            urlOrPath: ruleMode === "pdf-url" ? ruleUrl.trim() : undefined,
            content: ruleMode === "markdown" ? ruleMd : undefined,
          }),
        });
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setRuleError(data.error || "Could not save rulebook");
        return;
      }
      setShowAddRule(false);
      setRuleTitle("");
      setRuleUrl("");
      setRuleMd("");
      setRuleFile(null);
      router.refresh();
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRulebook = async (rbId: number) => {
    if (!isOwner) return;
    const res = await fetch(`/api/rulebooks?id=${rbId}`, { method: "DELETE" });
    if (res.ok) {
      setSelectedRuleId(null);
      router.refresh();
    }
  };

  return (
    <AnimatePresence>
      {game && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onClose}
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
            className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border-strong bg-bg overflow-y-auto"
          >
            {/* Sticky Drawer Top Bar */}
            <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-bg/92 px-5 py-3.5 backdrop-blur-md">
              <div className="flex items-center gap-2 min-w-0">
                <span className="truncate text-sm font-semibold text-fg">
                  {displayGameTitle(game.titleEn, game.titleRu)}
                </span>
                {game.yearPublished && (
                  <span className="font-mono text-xs text-fg-subtle tabular-nums">
                    {game.yearPublished}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}/u/${ownerUsername}?game=${encodeURIComponent(game.slug)}`;
                    await navigator.clipboard.writeText(url).catch(() => {});
                    setCopiedShare(true);
                    setTimeout(() => setCopiedShare(false), 1800);
                  }}
                  title={lang === "ru" ? "Скопировать ссылку" : "Copy link"}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-fg hover:border-accent hover:text-accent cursor-pointer transition-colors"
                >
                  {copiedShare ? (
                    <Check className="h-3.5 w-3.5 text-success" strokeWidth={1.75} />
                  ) : (
                    <Share2 className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                  )}
                  <span className="hidden sm:inline">
                    {copiedShare
                      ? lang === "ru"
                        ? "Скопировано"
                        : "Copied"
                      : lang === "ru"
                        ? "Поделиться"
                        : "Share"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("drawer-rules-section")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                  <span>{lang === "ru" ? "Правила" : "Rules"}</span>
                </button>

                <Link
                  href={`/games/${game.slug}/score?u=${ownerUsername}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 sm:px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 transition-opacity"
                >
                  <Calculator className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span className="hidden sm:inline">{t("scoreCalculator")}</span>
                  <span className="sm:hidden">{lang === "ru" ? "Счёт" : "Score"}</span>
                </Link>

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:text-fg cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              {/* Hero Box Art + Core Tactile Metadata */}
              <div className="flex flex-col sm:flex-row sm:items-start gap-5">
                <div className="h-36 w-36 sm:h-40 sm:w-40 self-center sm:self-start shrink-0 overflow-hidden rounded-xl border border-border-strong bg-surface shadow-lg">
                  {game.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={game.coverUrl}
                      alt={game.titleEn}
                      onClick={() => setLightboxUrl(sizedCover(game.coverUrl!, "full"))}
                      className="h-full w-full object-cover cursor-zoom-in"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-mono text-xs text-fg-subtle">
                      NO ART
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-xl font-semibold tracking-tight text-fg">
                        {displayGameTitle(game.titleEn, game.titleRu)}
                      </h2>
                      {game.titleRu && game.titleEn !== game.titleRu && (
                        <p className="text-xs text-fg-subtle mt-0.5">
                          {lang === "ru" ? game.titleEn : game.titleRu}
                        </p>
                      )}
                    </div>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditTitleEn(game.titleEn || "");
                          setEditTitleRu(game.titleRu || "");
                          setEditTaglineEn(game.taglineEn || "");
                          setEditTaglineRu(game.taglineRu || "");
                          setEditDescEn(game.descEn || "");
                          setEditDescRu(game.descRu || "");
                          setEditYear(game.yearPublished ? String(game.yearPublished) : "");
                          setEditMechs((game.mechanics || []).join(", "));
                          setEditCoverUrl(game.coverUrl || "");
                          setMinPDraft(String(game.minPlayers));
                          setMaxPDraft(String(game.maxPlayers));
                          setMinTimeDraft(String(game.minPlayTime || game.playTimeMin));
                          setMaxTimeDraft(String(game.maxPlayTime || game.playTimeMin));
                          setWeightDraft(game.weight > 0 ? String(game.weight) : "");
                          setEditingFullGame((v) => !v);
                        }}
                        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-1 text-[11px] text-fg-muted hover:border-accent hover:text-accent cursor-pointer transition-colors"
                      >
                        <span>✎</span>
                        <span>{lang === "ru" ? "Изменить" : "Edit"}</span>
                      </button>
                    )}
                  </div>

                  {isOwner && editingFullGame && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setSavingFullGame(true);
                        try {
                          const minP = Math.max(1, Math.min(30, Number(minPDraft) || game.minPlayers));
                          const maxP = Math.max(minP, Math.min(30, Number(maxPDraft) || game.maxPlayers));
                          const minT = Math.max(5, Math.min(1200, Number(minTimeDraft) || game.minPlayTime));
                          const maxT = Math.max(minT, Math.min(1200, Number(maxTimeDraft) || game.maxPlayTime));
                          const wNum = Number(weightDraft.replace(",", "."));
                          const yNum = Number(editYear.trim());
                          const mechs = editMechs
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .slice(0, 20);
                          const res = await fetch(`/api/games/${game.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              titleEn: editTitleEn.trim() || editTitleRu.trim() || game.titleEn,
                              titleRu: editTitleRu.trim() || null,
                              taglineEn: editTaglineEn.trim() || null,
                              taglineRu: editTaglineRu.trim() || null,
                              descEn: editDescEn.trim() || null,
                              descRu: editDescRu.trim() || null,
                              yearPublished: yNum >= 1800 && yNum <= 2100 ? yNum : null,
                              minPlayers: minP,
                              maxPlayers: maxP,
                              minPlayTime: minT,
                              maxPlayTime: maxT,
                              playTimeMin: maxT,
                              weight: Number.isFinite(wNum) && wNum >= 0 && wNum <= 5 ? Number(wNum.toFixed(2)) : game.weight,
                              mechanics: mechs,
                              coverUrl: editCoverUrl.trim() || null,
                            }),
                          });
                          if (res.ok) {
                            setEditingFullGame(false);
                            router.refresh();
                          }
                        } finally {
                          setSavingFullGame(false);
                        }
                      }}
                      className="rounded-xl border border-border-strong bg-surface p-3.5 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          value={editTitleEn}
                          onChange={(e) => setEditTitleEn(e.target.value)}
                          placeholder="Title (EN)"
                          className="rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          value={editTitleRu}
                          onChange={(e) => setEditTitleRu(e.target.value)}
                          placeholder="Название (RU)"
                          className="rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          value={editTaglineEn}
                          onChange={(e) => setEditTaglineEn(e.target.value)}
                          placeholder="Short tagline (EN)"
                          className="rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          value={editTaglineRu}
                          onChange={(e) => setEditTaglineRu(e.target.value)}
                          placeholder="Короткое описание (RU)"
                          className="rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                        />
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        <input
                          type="number"
                          value={minPDraft}
                          onChange={(e) => setMinPDraft(e.target.value)}
                          placeholder="Min P"
                          className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          type="number"
                          value={maxPDraft}
                          onChange={(e) => setMaxPDraft(e.target.value)}
                          placeholder="Max P"
                          className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          type="number"
                          value={minTimeDraft}
                          onChange={(e) => setMinTimeDraft(e.target.value)}
                          placeholder="Min m"
                          className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          type="number"
                          value={maxTimeDraft}
                          onChange={(e) => setMaxTimeDraft(e.target.value)}
                          placeholder="Max m"
                          className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          value={weightDraft}
                          onChange={(e) => setWeightDraft(e.target.value)}
                          placeholder="Weight"
                          className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                        <input
                          type="number"
                          value={editYear}
                          onChange={(e) => setEditYear(e.target.value)}
                          placeholder="Year"
                          className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          value={editCoverUrl}
                          onChange={(e) => setEditCoverUrl(e.target.value)}
                          placeholder={lang === "ru" ? "URL обложки или загрузите файл →" : "Cover URL or upload file →"}
                          className="min-w-0 flex-1 rounded-md border border-border bg-bg px-2.5 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                        <label className="shrink-0 rounded-md border border-border-strong bg-bg px-2.5 py-1.5 text-[11px] text-fg-muted hover:border-accent hover:text-accent cursor-pointer">
                          {lang === "ru" ? "Обложка ↑" : "Cover ↑"}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              const fd = new FormData();
                              fd.set("photo", file);
                              const r = await fetch(`/api/games/${game.id}/photos`, { method: "POST", body: fd });
                              const d = await r.json();
                              if (r.ok && d.url) setEditCoverUrl(d.url);
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <input
                        value={editMechs}
                        onChange={(e) => setEditMechs(e.target.value)}
                        placeholder={lang === "ru" ? "Механики (через запятую)" : "Mechanics (comma-separated)"}
                        className="w-full rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <textarea
                          rows={4}
                          value={editDescEn}
                          onChange={(e) => setEditDescEn(e.target.value)}
                          placeholder="Full description (EN)"
                          className="rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent resize-y"
                        />
                        <textarea
                          rows={4}
                          value={editDescRu}
                          onChange={(e) => setEditDescRu(e.target.value)}
                          placeholder="Полное описание (RU)"
                          className="rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent resize-y"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingFullGame(false)}
                          className="rounded-md px-2.5 py-1 text-xs text-fg-subtle hover:text-fg cursor-pointer"
                        >
                          {lang === "ru" ? "Отмена" : "Cancel"}
                        </button>
                        <button
                          type="submit"
                          disabled={savingFullGame}
                          className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-fg cursor-pointer disabled:opacity-50"
                        >
                          {savingFullGame ? "..." : lang === "ru" ? "Сохранить всё" : "Save all"}
                        </button>
                      </div>
                    </form>
                  )}

                  {pick(game.taglineEn, game.taglineRu) && (
                    <p className="text-sm text-fg-muted leading-relaxed">
                      {pick(game.taglineEn, game.taglineRu)}
                    </p>
                  )}

                  {/* Tabular Monospace Spec Pills (semantically color-coded) */}
                  {(() => {
                    const avgTime = Math.round(
                      ((game.minPlayTime || game.playTimeMin) +
                        (game.maxPlayTime || game.playTimeMin)) /
                        2
                    );
                    const playersTone =
                      computedStats.maxP <= 2
                        ? "border-sky-500/35 bg-sky-500/10 text-sky-400"
                        : computedStats.maxP > game.maxPlayers ||
                            computedStats.minP < game.minPlayers
                          ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400";
                    const timeTone =
                      avgTime <= 30
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                        : avgTime <= 75
                          ? "border-sky-500/30 bg-sky-500/10 text-sky-400"
                          : avgTime <= 120
                            ? "border-amber-500/35 bg-amber-500/10 text-amber-400"
                            : "border-rose-500/35 bg-rose-500/10 text-rose-400";
                    const weightTone =
                      !game.weight || game.weight <= 0
                        ? "border-border-strong bg-surface text-fg-subtle"
                        : game.weight < 2.0
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : game.weight < 2.9
                            ? "border-sky-500/30 bg-sky-500/10 text-sky-400"
                            : game.weight < 3.8
                              ? "border-amber-500/35 bg-amber-500/10 text-amber-400"
                              : "border-rose-500/35 bg-rose-500/10 text-rose-400";
                    const openStatsEditor = () => {
                      setMinPDraft(String(game.minPlayers));
                      setMaxPDraft(String(game.maxPlayers));
                      setMinTimeDraft(String(game.minPlayTime || game.playTimeMin));
                      setMaxTimeDraft(String(game.maxPlayTime || game.playTimeMin));
                      setWeightDraft(game.weight > 0 ? String(game.weight) : "");
                      setEditingStats((v) => !v);
                    };
                    return (
                      <div className="flex flex-wrap gap-2 pt-1 font-mono text-xs tabular-nums">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium",
                            playersTone
                          )}
                        >
                          <Users className="h-3.5 w-3.5" strokeWidth={1.6} />
                          {formatPlayers(computedStats.minP, computedStats.maxP, lang)}{" "}
                          {computedStats.maxP > 2 ? t("playersSuffix") : ""}
                        </span>

                        {game.bestPlayers.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-amber-400 font-medium">
                            <Star className="h-3 w-3 fill-current" />
                            {t("bestAt")} {game.bestPlayers.join(", ")}
                          </span>
                        )}

                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium",
                            timeTone
                          )}
                        >
                          <Clock className="h-3.5 w-3.5" strokeWidth={1.6} />
                          {game.minPlayTime && game.maxPlayTime && game.minPlayTime < game.maxPlayTime
                            ? `${game.minPlayTime}–${game.maxPlayTime} ${t("min")} (${lang === "ru" ? "ср." : "avg"} ${avgTime})`
                            : `${computedStats.playMin} ${t("min")}`}
                        </span>

                        {isOwner && (!game.weight || game.weight <= 0) ? (
                          <button
                            type="button"
                            onClick={openStatsEditor}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-accent/60 bg-accent-muted/50 px-2.5 py-1 text-accent hover:bg-accent-muted cursor-pointer transition-colors"
                          >
                            <Gauge className="h-3.5 w-3.5" strokeWidth={1.6} />
                            <span>
                              {lang === "ru" ? "Указать сложность" : "Rate weight"}
                            </span>
                          </button>
                        ) : (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium",
                              weightTone
                            )}
                          >
                            <Gauge className="h-3.5 w-3.5" strokeWidth={1.6} />
                            {formatWeight(game.weight)} · {weightLabel(game.weight, lang)}
                          </span>
                        )}

                        {isOwner && (
                          <button
                            type="button"
                            onClick={openStatsEditor}
                            className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 py-1 text-[11px] font-sans text-fg-muted hover:border-accent hover:text-accent cursor-pointer transition-colors"
                          >
                            <span>{lang === "ru" ? "Изм." : "Edit"}</span>
                          </button>
                        )}
                      </div>
                    );
                  })()}

                  {isOwner && editingStats && (
                    <form
                      onSubmit={handleSaveStats}
                      className="rounded-xl border border-border-strong bg-surface p-3.5 space-y-3 shadow-sm"
                    >
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <label className="space-y-1">
                          <span className="block text-[10px] text-fg-subtle">
                            {lang === "ru" ? "Мин. игроков" : "Min players"}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={minPDraft}
                            onChange={(e) => setMinPDraft(e.target.value)}
                            className="w-full rounded-md border border-border-strong bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[10px] text-fg-subtle">
                            {lang === "ru" ? "Макс. игроков" : "Max players"}
                          </span>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            value={maxPDraft}
                            onChange={(e) => setMaxPDraft(e.target.value)}
                            className="w-full rounded-md border border-border-strong bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[10px] text-fg-subtle">
                            {lang === "ru" ? "Мин. время (м)" : "Min time (m)"}
                          </span>
                          <input
                            type="number"
                            min={5}
                            max={1200}
                            value={minTimeDraft}
                            onChange={(e) => setMinTimeDraft(e.target.value)}
                            className="w-full rounded-md border border-border-strong bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[10px] text-fg-subtle">
                            {lang === "ru" ? "Макс. время (м)" : "Max time (m)"}
                          </span>
                          <input
                            type="number"
                            min={5}
                            max={1200}
                            value={maxTimeDraft}
                            onChange={(e) => setMaxTimeDraft(e.target.value)}
                            className="w-full rounded-md border border-border-strong bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="block text-[10px] text-fg-subtle">
                            {lang === "ru" ? "Сложность (1–5)" : "Weight (1–5)"}
                          </span>
                          <input
                            type="number"
                            step="0.05"
                            min={0}
                            max={5}
                            placeholder="2.50"
                            value={weightDraft}
                            onChange={(e) => setWeightDraft(e.target.value)}
                            className="w-full rounded-md border border-border-strong bg-bg px-2 py-1 font-mono text-xs text-fg outline-none focus:border-accent"
                          />
                        </label>
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingStats(false)}
                          className="rounded-md px-2.5 py-1 text-xs text-fg-muted hover:text-fg cursor-pointer"
                        >
                          {lang === "ru" ? "Отмена" : "Cancel"}
                        </button>
                        <button
                          type="submit"
                          disabled={savingStats}
                          className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
                        >
                          {lang === "ru" ? "Сохранить" : "Save"}
                        </button>
                      </div>
                    </form>
                  )}

                  {game.mechanics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {game.mechanics.map((m) => (
                        <span
                          key={m}
                          className="rounded-md border border-border bg-bg-subtle px-2 py-0.5 text-[11px] text-fg-subtle"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Plays Count (quick increment / inline edit for owner) */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="inline-flex items-center gap-1 text-xs text-fg-subtle">
                      <Dices className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                      <span>{lang === "ru" ? "Партий:" : "Plays:"}</span>
                    </span>
                    {allowPlayCountEdit ? (
                      <div className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() => handleUpdatePlayCount(playCountLocal - 1)}
                          disabled={playCountLocal <= 0}
                          className="h-5 w-5 rounded text-xs font-mono text-fg-muted hover:bg-surface-hover hover:text-fg disabled:opacity-30 cursor-pointer"
                          title={lang === "ru" ? "Уменьшить" : "Decrease"}
                        >
                          −
                        </button>
                        {editingPlays ? (
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            autoFocus
                            value={playsDraft}
                            onChange={(e) => setPlaysDraft(e.target.value)}
                            onBlur={() => {
                              setEditingPlays(false);
                              const n = Number(playsDraft);
                              if (Number.isFinite(n) && n >= 0) handleUpdatePlayCount(n);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                setEditingPlays(false);
                                const n = Number(playsDraft);
                                if (Number.isFinite(n) && n >= 0) handleUpdatePlayCount(n);
                              } else if (e.key === "Escape") {
                                setEditingPlays(false);
                              }
                            }}
                            className="w-12 bg-transparent text-center font-mono text-xs text-fg outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setPlaysDraft(String(playCountLocal));
                              setEditingPlays(true);
                            }}
                            className="min-w-[1.75rem] px-1 text-center font-mono text-xs font-medium text-fg hover:text-accent cursor-pointer"
                            title={lang === "ru" ? "Нажмите, чтобы ввести число" : "Click to edit count"}
                          >
                            {playCountLocal}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUpdatePlayCount(playCountLocal + 1)}
                          className="h-5 w-5 rounded text-xs font-mono text-fg-muted hover:bg-surface-hover hover:text-fg cursor-pointer"
                          title={lang === "ru" ? "Добавить партию" : "Increment plays"}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <span className="font-mono text-xs font-medium text-fg">
                        {playCountLocal}
                      </span>
                    )}
                  </div>

                  {/* Data source links (BGG / Tesera) + owner nest control */}
                  {(game.bggId ||
                    game.teseraAlias ||
                    game.telegramUrl ||
                    (Array.isArray(game.externalLinks) && game.externalLinks.length > 0) ||
                    isOwner) && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
                      {game.bggId && (
                        <a
                          href={`https://boardgamegeek.com/boardgame/${game.bggId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-2.5 py-1 text-[11px] font-medium text-fg-muted hover:border-border-strong hover:text-fg transition-colors"
                        >
                          <BggLogo className="h-3.5 w-3.5 shrink-0" />
                          <span>BoardGameGeek</span>
                          <ExternalLink className="h-2.5 w-2.5 text-fg-subtle" strokeWidth={1.75} />
                        </a>
                      )}
                      {game.teseraAlias && (
                        <a
                          href={`https://tesera.ru/game/${game.teseraAlias}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-2.5 py-1 text-[11px] font-medium text-fg-muted hover:border-border-strong hover:text-fg transition-colors"
                        >
                          <TeseraLogo className="h-3.5 w-3.5 shrink-0" />
                          <span>Tesera</span>
                          <ExternalLink className="h-2.5 w-2.5 text-fg-subtle" strokeWidth={1.75} />
                        </a>
                      )}
                      {game.telegramUrl && (
                        <a
                          href={game.telegramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-2.5 py-1 text-[11px] font-medium text-fg-muted hover:border-[#229ED9] hover:text-[#229ED9] transition-colors"
                        >
                          <TelegramLogo className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {game.telegramUrl.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "@")}
                          </span>
                          <ExternalLink className="h-2.5 w-2.5 text-fg-subtle" strokeWidth={1.75} />
                        </a>
                      )}
                      {Array.isArray(game.externalLinks) &&
                        game.externalLinks.map((lnk, idx) => (
                          <a
                            key={`${lnk.url}-${idx}`}
                            href={lnk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-2.5 py-1 text-[11px] font-medium text-fg-muted hover:border-border-strong hover:text-fg transition-colors"
                          >
                            <SourceLogo url={lnk.url} className="h-3.5 w-3.5 shrink-0" />
                            <span>{lnk.label}</span>
                            <ExternalLink className="h-2.5 w-2.5 text-fg-subtle" strokeWidth={1.75} />
                          </a>
                        ))}
                      {isOwner && !editingTgUrl && (
                        <button
                          type="button"
                          title={lang === "ru" ? "Редактировать и добавить ссылки" : "Edit & add source links"}
                          onClick={() => {
                            setBggIdDraft(game.bggId ? String(game.bggId) : "");
                            setTeseraDraft(game.teseraAlias || "");
                            setTgUrlDraft(game.telegramUrl || "");
                            setExtLinksDraft(Array.isArray(game.externalLinks) ? [...game.externalLinks] : []);
                            setNewExtUrl("");
                            setNewExtLabel("");
                            setEditingTgUrl(true);
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-bg text-fg-subtle hover:border-accent hover:text-accent cursor-pointer transition-colors"
                        >
                          <span className="text-[11px]">✎</span>
                        </button>
                      )}
                      {isOwner && editingTgUrl && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setSavingTgUrl(true);
                            try {
                              const rawTg = tgUrlDraft.trim();
                              const normTg = !rawTg
                                ? null
                                : rawTg.startsWith("@")
                                  ? `https://t.me/${rawTg.slice(1)}`
                                  : /^https?:\/\//i.test(rawTg)
                                    ? rawTg
                                    : `https://${rawTg}`;
                              const bggNum = Number(
                                bggIdDraft.trim().replace(/^.*\/boardgame(?:expansion)?\/(\d+).*$/i, "$1")
                              );
                              const tesAlias = teseraDraft
                                .trim()
                                .replace(/^.*tesera(?:\.ru|ru\.com)\/game\/([a-z0-9_-]+).*$/i, "$1");
                              const nextLinks = [...extLinksDraft];
                              if (newExtUrl.trim()) {
                                const u = /^https?:\/\//i.test(newExtUrl.trim())
                                  ? newExtUrl.trim()
                                  : `https://${newExtUrl.trim()}`;
                                let autoLabel = newExtLabel.trim();
                                if (!autoLabel) {
                                  try {
                                    autoLabel = new URL(u).hostname.replace(/^www\./, "");
                                  } catch {
                                    autoLabel = "Link";
                                  }
                                }
                                nextLinks.push({ label: autoLabel, url: u });
                              }
                              const res = await fetch(`/api/games/${game.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  bggId: Number.isInteger(bggNum) && bggNum > 0 ? bggNum : null,
                                  teseraAlias: tesAlias || null,
                                  telegramUrl: normTg,
                                  externalLinks: nextLinks,
                                }),
                              });
                              if (res.ok) {
                                setEditingTgUrl(false);
                                router.refresh();
                              }
                            } finally {
                              setSavingTgUrl(false);
                            }
                          }}
                          className="w-full rounded-lg border border-border-strong bg-surface p-2.5 space-y-2"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              value={bggIdDraft}
                              onChange={(e) => setBggIdDraft(e.target.value)}
                              placeholder="BGG ID / URL"
                              className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-[11px] text-fg outline-none focus:border-accent"
                            />
                            <input
                              value={teseraDraft}
                              onChange={(e) => setTeseraDraft(e.target.value)}
                              placeholder="Tesera alias / URL"
                              className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-[11px] text-fg outline-none focus:border-accent"
                            />
                            <input
                              value={tgUrlDraft}
                              onChange={(e) => setTgUrlDraft(e.target.value)}
                              placeholder="Telegram @handle / t.me/..."
                              className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-[11px] text-fg outline-none focus:border-accent"
                            />
                          </div>
                          {extLinksDraft.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {extLinksDraft.map((lnk, i) => (
                                <span
                                  key={`${lnk.url}-${i}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[11px] text-fg-muted"
                                >
                                  <SourceLogo url={lnk.url} className="h-3 w-3 shrink-0" />
                                  <span>{lnk.label}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExtLinksDraft((prev) => prev.filter((_, idx) => idx !== i))
                                    }
                                    className="text-fg-subtle hover:text-danger cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              value={newExtLabel}
                              onChange={(e) => setNewExtLabel(e.target.value)}
                              placeholder={lang === "ru" ? "Название (VK, сайт...)" : "Label (VK, Publisher...)"}
                              className="w-32 rounded-md border border-border bg-bg px-2 py-1 text-[11px] text-fg outline-none focus:border-accent"
                            />
                            <input
                              value={newExtUrl}
                              onChange={(e) => setNewExtUrl(e.target.value)}
                              placeholder="https://..."
                              className="min-w-0 flex-1 rounded-md border border-border bg-bg px-2 py-1 font-mono text-[11px] text-fg outline-none focus:border-accent"
                            />
                            <button
                              type="submit"
                              disabled={savingTgUrl}
                              className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg cursor-pointer disabled:opacity-50"
                            >
                              {lang === "ru" ? "Сохранить" : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTgUrl(false)}
                              className="rounded-md px-1.5 py-1 text-[11px] text-fg-subtle hover:text-fg cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        </form>
                      )}

                      {allBaseGames.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setShowSimilar((v) => !v)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors",
                            showSimilar
                              ? "border-accent bg-accent-muted text-accent"
                              : "border-border bg-bg text-fg-muted hover:border-border-strong hover:text-fg"
                          )}
                        >
                          <Sparkles className="h-3 w-3 text-accent" strokeWidth={1.75} />
                          <span>{lang === "ru" ? "Похожие игры" : "Find similar"}</span>
                        </button>
                      )}

                      {isOwner &&
                        allBaseGames.length > 1 &&
                        game.expansions.length === 0 &&
                        (game.isExpansion ||
                          /:|–|-|expansion|дополнен|promo|pack/i.test(
                            `${game.titleEn} ${game.titleRu || ""}`
                          )) && (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={nestingParentId}
                            onChange={(e) => setNestingParentId(e.target.value)}
                            className="max-w-[170px] rounded-md border border-border bg-bg px-2 py-1 text-[11px] text-fg-muted outline-none"
                          >
                            <option value="">
                              {lang === "ru" ? "Сделать допом к…" : "Nest under base…"}
                            </option>
                            {allBaseGames
                              .filter((b) => b.id !== game.id)
                              .map((b) => (
                                <option key={b.id} value={b.id}>
                                  {displayGameTitle(b.titleEn, b.titleRu)}
                                </option>
                              ))}
                          </select>
                          {nestingParentId && (
                            <button
                              type="button"
                              onClick={handleNestIntoBase}
                              className="rounded-md bg-accent px-2 py-1 text-[11px] font-medium text-accent-fg cursor-pointer"
                            >
                              {lang === "ru" ? "Вложить" : "Nest"}
                            </button>
                          )}
                        </div>
                      )}

                      {isOwner && (
                        <div className="ml-auto flex items-center gap-1.5">
                          {confirmDelete ? (
                            <>
                              <span className="text-[11px] text-danger">
                                {lang === "ru" ? "Удалить с полки?" : "Remove game?"}
                              </span>
                              <button
                                type="button"
                                disabled={deletingGame}
                                onClick={handleDeleteGame}
                                className="rounded-md bg-danger px-2 py-1 text-[11px] font-medium text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
                              >
                                {lang === "ru" ? "Да, удалить" : "Remove"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete(false)}
                                className="rounded-md border border-border px-2 py-1 text-[11px] text-fg-muted hover:text-fg cursor-pointer"
                              >
                                {lang === "ru" ? "Отмена" : "Cancel"}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(true)}
                              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-fg-subtle hover:border-danger/60 hover:text-danger transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                              <span>{lang === "ru" ? "Удалить" : "Remove"}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {showSimilar && similarGames.length > 0 && (
                    <div className="rounded-lg border border-border bg-bg p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-medium text-fg-muted">
                        <span>
                          {lang === "ru" ? "Похожие игры на этой полке" : "Similar games on this shelf"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSimilar(false)}
                          className="text-fg-subtle hover:text-fg cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {similarGames.map(({ game: sim, sharedMechs }) => (
                          <button
                            key={sim.id}
                            type="button"
                            onClick={() => {
                              setShowSimilar(false);
                              onSelectGame?.(sim.slug);
                            }}
                            className="flex items-center gap-2.5 rounded-md border border-border bg-surface p-2 text-left hover:border-accent transition-colors cursor-pointer"
                          >
                            {sim.coverUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={sim.coverUrl}
                                alt=""
                                className="h-10 w-10 rounded object-cover shrink-0 border border-border"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded bg-bg shrink-0 border border-border" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-fg">
                                {displayGameTitle(sim.titleEn, sim.titleRu)}
                              </p>
                              <p className="truncate font-mono text-[10px] text-fg-subtle">
                                {sharedMechs.length > 0
                                  ? sharedMechs.slice(0, 2).join(" · ")
                                  : `${sim.playTimeMin}m · ${formatWeight(sim.weight)}`}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Photo Gallery (auto-fetched from BGG/Tesera/Telegram + owner uploads) */}
              {(() => {
                const effectiveGallery =
                  Array.isArray(game.galleryUrls) && game.galleryUrls.length > 0
                    ? game.galleryUrls
                    : autoGallery || [];
                if (effectiveGallery.length === 0 && !isOwner) return null;
                return (
                <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg">
                      <ImageIcon className="h-3.5 w-3.5 text-accent" strokeWidth={1.5} />
                      {lang === "ru" ? "Фото и компоненты" : "Photos & components"}
                      {effectiveGallery.length > 0 && (
                        <span className="font-mono text-[11px] text-fg-subtle">
                          ({effectiveGallery.length})
                        </span>
                      )}
                    </span>
                    {isOwner && (
                      <div className="flex items-center gap-1.5">
                        {game.telegramUrl && (
                          <button
                            type="button"
                            disabled={pullingTgPhotos}
                            onClick={async () => {
                              if (!game.telegramUrl) return;
                              setPullingTgPhotos(true);
                              try {
                                const res = await fetch("/api/import/telegram-link", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ input: game.telegramUrl }),
                                });
                                const data = await res.json();
                                if (res.ok && Array.isArray(data.suggestedImages) && data.suggestedImages.length > 0) {
                                  const merged = Array.from(
                                    new Set([
                                      ...effectiveGallery,
                                      ...data.suggestedImages.filter((u: string) => u !== game.coverUrl),
                                    ])
                                  ).slice(0, 16);
                                  await fetch(`/api/games/${game.id}`, {
                                    method: "PATCH",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      galleryUrls: merged,
                                      ...(!game.coverUrl && data.coverUrl ? { coverUrl: data.coverUrl } : {}),
                                    }),
                                  });
                                  router.refresh();
                                }
                              } finally {
                                setPullingTgPhotos(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-1 text-[11px] text-fg-muted hover:border-[#229ED9] hover:text-[#229ED9] cursor-pointer disabled:opacity-50"
                          >
                            <TelegramLogo className="h-3 w-3 shrink-0" />
                            <span>
                              {pullingTgPhotos
                                ? "..."
                                : lang === "ru"
                                  ? "Из Telegram"
                                  : "From TG"}
                            </span>
                          </button>
                        )}
                        <label className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-1 text-[11px] text-fg-muted hover:border-accent hover:text-accent cursor-pointer">
                          <Plus className="h-3 w-3" />
                          <span>
                            {uploadingPhoto
                              ? "..."
                              : lang === "ru"
                                ? "Фото"
                                : "Photo"}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingPhoto}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              setUploadingPhoto(true);
                              try {
                                const fd = new FormData();
                                fd.set("photo", file);
                                const res = await fetch(`/api/games/${game.id}/photos`, {
                                  method: "POST",
                                  body: fd,
                                });
                                if (res.ok) router.refresh();
                              } finally {
                                setUploadingPhoto(false);
                              }
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {effectiveGallery.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {effectiveGallery.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="group relative h-24 w-32 shrink-0 overflow-hidden rounded-lg border border-border bg-bg"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt={`${game.titleEn} photo ${idx + 1}`}
                            onClick={() => setLightboxUrl(url)}
                            className="h-full w-full object-cover cursor-zoom-in transition-transform group-hover:scale-105"
                          />
                          {isOwner && (
                            <button
                              type="button"
                              title={lang === "ru" ? "Удалить фото" : "Remove photo"}
                              onClick={async (e) => {
                                e.stopPropagation();
                                const next = effectiveGallery.filter((u) => u !== url);
                                setAutoGallery(next);
                                await fetch(`/api/games/${game.id}`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ galleryUrls: next }),
                                });
                                router.refresh();
                              }}
                              className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white opacity-0 group-hover:opacity-100 hover:bg-danger transition-opacity cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                );
              })()}

              {lightboxUrl && (
                <div
                  onClick={() => setLightboxUrl(null)}
                  className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 cursor-zoom-out"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={lightboxUrl}
                    alt=""
                    onClick={(e) => e.stopPropagation()}
                    className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain shadow-2xl cursor-default"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(null)}
                    className="fixed top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              )}

              {/* Inline YouTube How-to-Play Snippet right under main details */}
              {(() => {
                const ytRb = allRulebooks.find((r) =>
                  /(?:youtube\.com\/watch\?v=|youtu\.be\/)/i.test(r.urlOrPath || "")
                );
                if (!ytRb?.urlOrPath) return null;
                const m = ytRb.urlOrPath.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
                if (!m?.[1]) return null;
                const videoId = m[1];
                return (
                  <div className="rounded-xl border border-border bg-surface overflow-hidden">
                    {playInlineVideo ? (
                      <div className="aspect-video w-full bg-black">
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`}
                          title={ytRb.title}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="h-full w-full border-0"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlayInlineVideo(true)}
                        className="group flex w-full items-center gap-3 p-2.5 text-left hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-black">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                            alt={ytRb.title}
                            className="h-full w-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#FF0033] text-white shadow">
                              <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                            </span>
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-fg-subtle">
                            <YouTubeLogo className="h-3.5 w-3.5 shrink-0" />
                            <span>{lang === "ru" ? "Видеоправила" : "How to Play"}</span>
                          </div>
                          <p className="text-xs font-medium text-fg truncate mt-0.5">
                            {ytRb.title}
                          </p>
                          <p className="text-[11px] text-fg-subtle mt-0.5">
                            {lang === "ru" ? "Нажмите, чтобы смотреть прямо здесь" : "Click to watch inline"}
                          </p>
                        </div>
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Host Notes */}
              {(pick(game.hostNotesEn, game.hostNotesRu) || isOwner) && (
                <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg">
                      <StickyNote className="h-3.5 w-3.5 text-accent" strokeWidth={1.5} />
                      {t("hostNotes")}
                    </span>
                    {isOwner && !editingNotes && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotesDraft(
                            (lang === "ru" ? game.hostNotesRu : game.hostNotesEn) || ""
                          );
                          setEditingNotes(true);
                        }}
                        className="text-[11px] text-fg-subtle hover:text-fg cursor-pointer"
                      >
                        {lang === "ru" ? "Изменить" : "Edit"}
                      </button>
                    )}
                  </div>

                  {editingNotes ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        className="w-full rounded-lg border border-border-strong bg-bg px-3 py-2 text-xs text-fg outline-none"
                        placeholder={
                          lang === "ru"
                            ? "Например: внутри органайзер и протекторы..."
                            : "e.g. Includes Homeland expansion & 3D insert..."
                        }
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingNotes(false)}
                          className="rounded-md px-2.5 py-1 text-xs text-fg-subtle cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveHostNotes}
                          className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-fg cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-fg-muted leading-relaxed">
                      {pick(game.hostNotesEn, game.hostNotesRu) ||
                        (lang === "ru"
                          ? "Добавьте заметку для гостей (какие допы в коробке, хоумрулы)..."
                          : "Add custom box notes for guests...")}
                    </p>
                  )}
                </div>
              )}

              {/* Nested Expansions Section */}
              {(ownedExpansions.length > 0 || (isOwner && unownedExpansions.length > 0)) && (
                <section className="rounded-2xl border border-accent/30 bg-surface p-4 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
                    <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
                      <Layers className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                      <span>
                        {t("expansionsOwned")} ({ownedExpansions.length})
                      </span>
                    </h3>
                    <span className="text-[11px] text-fg-subtle">
                      {t("toggleExpansionHint")}
                    </span>
                  </div>

                  {ownedExpansions.length > 0 && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {ownedExpansions.map((exp) => {
                          const active = activeExpIds.includes(exp.id);
                          const isInspected = inspectedExpId === exp.id;
                          return (
                            <div
                              key={exp.id}
                              className={cn(
                                "group relative flex items-center gap-2.5 rounded-xl border p-2.5 text-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-8px_rgba(229,169,76,0.3)]",
                                isInspected
                                  ? "border-accent bg-accent-muted text-fg ring-1 ring-accent/70"
                                  : active
                                    ? "border-accent/65 bg-bg text-fg shadow-sm hover:border-accent"
                                    : "border-border-strong bg-bg/70 text-fg-muted hover:border-accent/60 hover:bg-bg"
                              )}
                            >
                              {/* Checkbox toggles included/excluded in table stats */}
                              <button
                                type="button"
                                onClick={() => toggleExpansionInSession(exp.id)}
                                title={active ? (lang === "ru" ? "Исключить из партии" : "Exclude from play") : (lang === "ru" ? "Включить в партию" : "Include in play")}
                                className={cn(
                                  "flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer transition-colors",
                                  active
                                    ? "border-accent bg-accent text-accent-fg"
                                    : "border-border-strong hover:border-accent"
                                )}
                              >
                                {active && <Check className="h-2.5 w-2.5" strokeWidth={2.75} />}
                              </button>

                              {/* Clicking cover/title inspects the expansion */}
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectedExpId((prev) => (prev === exp.id ? null : exp.id))
                                }
                                className="flex flex-1 min-w-0 items-center gap-2.5 text-left cursor-pointer"
                              >
                                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border-strong bg-bg-subtle group-hover:border-accent/80 transition-colors shadow-sm">
                                  {exp.coverUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={sizedCover(exp.coverUrl, "thumb")}
                                      alt={exp.titleEn}
                                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-fg-subtle">
                                      EXP
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="truncate font-medium text-fg group-hover:text-accent transition-colors">
                                    {displayGameTitle(exp.titleEn, exp.titleRu)}
                                  </div>
                                  <div className="flex items-center gap-2 font-mono text-[10px] text-fg-subtle tabular-nums">
                                    <span>{formatPlayers(exp.minPlayers, exp.maxPlayers)}P</span>
                                    {exp.maxPlayers > game.maxPlayers && (
                                      <span className="rounded bg-accent-muted px-1 py-px text-[9px] font-semibold text-accent">
                                        +{exp.maxPlayers - game.maxPlayers}P
                                      </span>
                                    )}
                                    {exp.yearPublished && <span>· {exp.yearPublished}</span>}
                                    <span className={active ? "text-accent" : "text-fg-subtle"}>
                                      · {active ? (lang === "ru" ? "в игре" : "included") : (lang === "ru" ? "выкл." : "off")}
                                    </span>
                                  </div>
                                </div>
                              </button>

                              {isOwner && (
                                <button
                                  type="button"
                                  title={lang === "ru" ? "Убрать из коллекции" : "Mark unowned"}
                                  onClick={() => toggleExpansionOwned(exp.id, false)}
                                  className="shrink-0 rounded p-1 text-fg-subtle hover:text-danger cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Inspected Expansion Detail Panel */}
                      {(() => {
                        const inspected = ownedExpansions.find((e) => e.id === inspectedExpId);
                        if (!inspected) return null;
                        return (
                          <div className="rounded-xl border border-accent/60 bg-bg p-4 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-3.5 min-w-0">
                                {inspected.coverUrl && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={inspected.coverUrl}
                                    alt={inspected.titleEn}
                                    className="h-20 w-20 shrink-0 rounded-lg object-cover border border-border-strong shadow-md"
                                  />
                                )}
                                <div className="space-y-1.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="text-sm font-semibold text-fg">
                                      {displayGameTitle(inspected.titleEn, inspected.titleRu)}
                                    </h4>
                                    {inspected.yearPublished && (
                                      <span className="font-mono text-[11px] text-fg-subtle">
                                        {inspected.yearPublished}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-2 font-mono text-[11px] text-fg-muted tabular-nums">
                                    <span>{formatPlayers(inspected.minPlayers, inspected.maxPlayers)}P</span>
                                    {isOwner && (
                                      <span className="inline-flex items-center gap-1 rounded border border-border bg-surface px-1 py-0.5 ml-1">
                                        <span className="text-[10px] text-fg-subtle">
                                          {lang === "ru" ? "макс:" : "max:"}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateExpansionMaxPlayers(
                                              inspected.id,
                                              Math.max(inspected.minPlayers, inspected.maxPlayers - 1)
                                            )
                                          }
                                          className="h-4 w-4 rounded text-[11px] text-fg-muted hover:bg-surface-hover hover:text-fg cursor-pointer"
                                        >
                                          −
                                        </button>
                                        <span className="min-w-[1.25rem] text-center text-[11px] font-semibold text-fg">
                                          {inspected.maxPlayers}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateExpansionMaxPlayers(
                                              inspected.id,
                                              inspected.maxPlayers + 1
                                            )
                                          }
                                          className="h-4 w-4 rounded text-[11px] text-fg-muted hover:bg-surface-hover hover:text-fg cursor-pointer"
                                        >
                                          +
                                        </button>
                                      </span>
                                    )}
                                    <span>· {inspected.playTimeMin}m</span>
                                    {inspected.weight > 0 && (
                                      <span>· W {formatWeight(inspected.weight)}</span>
                                    )}
                                  </div>
                                  {pick(inspected.descEn, inspected.descRu) && (
                                    <p className="text-xs text-fg-muted leading-relaxed line-clamp-4">
                                      {pick(inspected.descEn, inspected.descRu)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setInspectedExpId(null)}
                                className="rounded p-1 text-fg-subtle hover:text-fg cursor-pointer shrink-0"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>

                            {(() => {
                              const expSleeves = sleevesByGameId[inspected.id] || [];
                              if (expSleeves.length === 0) return null;
                              return (
                                <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
                                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-fg-subtle mr-1">
                                    <RectangleVertical className="h-3 w-3 text-accent" strokeWidth={1.75} />
                                    {lang === "ru" ? "Протекторы:" : "Sleeves:"}
                                  </span>
                                  {expSleeves.map((s, idx) => {
                                    const lbl = labelSleeveSize(s.widthMm, s.heightMm, lang);
                                    return (
                                      <span
                                        key={`${s.widthMm}x${s.heightMm}-${idx}`}
                                        className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-surface px-2 py-0.5 font-mono text-[10px] text-fg tabular-nums"
                                      >
                                        <span>
                                          {formatMm(s.widthMm)}×{formatMm(s.heightMm)} mm
                                        </span>
                                        {lbl && <span className="text-fg-subtle">({lbl})</span>}
                                        <span className="font-semibold text-accent">×{s.count}</span>
                                      </span>
                                    );
                                  })}
                                </div>
                              );
                            })()}

                            {inspected.rulebooks.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2.5">
                                <span className="font-mono text-[10px] uppercase text-fg-subtle mr-1">
                                  {lang === "ru" ? "Правила:" : "Rules:"}
                                </span>
                                {inspected.rulebooks.map((rb) => (
                                  <button
                                    key={rb.id}
                                    type="button"
                                    onClick={() => {
                                      setRuleTab("expansion");
                                      setSelectedRuleId(rb.id);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-accent hover:border-accent cursor-pointer"
                                  >
                                    <BookOpen className="h-3 w-3" />
                                    <span>{rb.title}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* Owner 1-Click Expansion Ownership Catalog */}
                  {isOwner && unownedExpansions.length > 0 && (
                    <details className="rounded-xl border border-border bg-surface/50 px-3.5 py-2.5">
                      <summary className="cursor-pointer text-xs text-fg-muted select-none">
                        {lang === "ru"
                          ? `Доступные дополнения из каталога (${unownedExpansions.length}) — отметить «Есть в коллекции» в 1 клик`
                          : `Catalog expansions (${unownedExpansions.length}) — toggle Owned in 1 click`}
                      </summary>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {unownedExpansions.map((exp) => (
                          <div
                            key={exp.id}
                            className="inline-flex items-center rounded-lg border border-border bg-bg overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() => toggleExpansionOwned(exp.id, true)}
                              className="inline-flex items-center gap-2 px-2 py-1 text-xs text-fg-muted hover:text-fg hover:bg-surface-hover cursor-pointer"
                              title={lang === "ru" ? "Отметить «Есть на полке»" : "Mark as owned"}
                            >
                              {exp.coverUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={sizedCover(exp.coverUrl, "thumb")}
                                  alt={exp.titleEn}
                                  className="h-5 w-5 rounded object-cover border border-border shrink-0"
                                />
                              ) : (
                                <Plus className="h-3 w-3 text-accent shrink-0" />
                              )}
                              <span>{displayGameTitle(exp.titleEn, exp.titleRu)}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                toggleExpansionWishlisted(exp.id, !exp.isWishlisted)
                              }
                              title={
                                exp.isWishlisted
                                  ? lang === "ru"
                                    ? "Убрать из вишлиста"
                                    : "Remove from wishlist"
                                  : lang === "ru"
                                    ? "Добавить в вишлист"
                                    : "Add to wishlist"
                              }
                              className={cn(
                                "border-l border-border px-2 py-1.5 transition-colors cursor-pointer",
                                exp.isWishlisted
                                  ? "bg-accent-muted text-accent"
                                  : "text-fg-subtle hover:text-accent hover:bg-surface-hover"
                              )}
                            >
                              <Bookmark
                                className="h-3 w-3"
                                fill={exp.isWishlisted ? "currentColor" : "none"}
                                strokeWidth={1.75}
                              />
                            </button>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </section>
              )}

              {/* Description */}
              {pick(game.descEn, game.descRu) && (
                <p className="text-xs leading-relaxed text-fg-muted whitespace-pre-line">
                  {pick(game.descEn, game.descRu)}
                </p>
              )}

              {/* Built-in Bilingual Rules & Cheat Sheet Viewer */}
              <section id="drawer-rules-section" className="rounded-xl border border-border-strong bg-surface overflow-hidden scroll-mt-16">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 bg-bg-subtle">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-accent" strokeWidth={1.5} />
                    <span className="text-xs font-semibold text-fg">
                      {t("rulesAndRef")}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Only show EN | RU toggle when this game actually has materials in BOTH languages */}
                    {hasEnRules && hasRuRules && (
                      <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 font-mono text-[11px]">
                        <button
                          type="button"
                          onClick={() => setLang("en")}
                          className={cn(
                            "rounded px-2 py-0.5 cursor-pointer",
                            lang === "en"
                              ? "bg-surface-active text-fg font-medium"
                              : "text-fg-subtle"
                          )}
                        >
                          EN
                        </button>
                        <button
                          type="button"
                          onClick={() => setLang("ru")}
                          className={cn(
                            "rounded px-2 py-0.5 cursor-pointer",
                            lang === "ru"
                              ? "bg-surface-active text-fg font-medium"
                              : "text-fg-subtle"
                          )}
                        >
                          RU
                        </button>
                      </div>
                    )}

                    {isOwner && (
                      <>
                        <button
                          type="button"
                          disabled={discoveringRules}
                          onClick={handleDiscoverRules}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-fg-muted hover:text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="h-3 w-3 text-accent" strokeWidth={1.75} />
                          <span>
                            {discoveringRules
                              ? lang === "ru"
                                ? "Поиск…"
                                : "Finding…"
                              : discoverStatus ||
                                (lang === "ru" ? "Найти правила" : "Find Rules")}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAddRule((v) => !v)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-medium text-fg hover:bg-surface-hover cursor-pointer"
                        >
                          <Plus className="h-3 w-3 text-accent" />
                          <span>{t("addRulebook")}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Category Tabs: Quick Cheat Sheet | Base Rules | Expansions */}
                {ownedExpansions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-accent-muted/35 px-3 py-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-accent shrink-0">
                      <Layers className="h-3 w-3" strokeWidth={1.75} />
                      {lang === "ru"
                        ? `На полке с допами (${ownedExpansions.length}):`
                        : `Owned expansions (${ownedExpansions.length}):`}
                    </span>
                    {ownedExpansions.map((exp) => {
                      const expRule = exp.rulebooks.find((r) => r.language === lang) || exp.rulebooks[0];
                      return (
                        <button
                          key={exp.id}
                          type="button"
                          onClick={() => {
                            setRuleTab("expansion");
                            if (expRule) setSelectedRuleId(expRule.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-bg px-2 py-0.5 text-[11px] text-fg hover:border-accent hover:text-accent cursor-pointer transition-colors"
                        >
                          <span className="truncate max-w-[160px]">{displayGameTitle(exp.titleEn, exp.titleRu)}</span>
                          {expRule && <BookOpen className="h-2.5 w-2.5 text-accent shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="flex items-center gap-1 border-b border-border px-3 py-2 overflow-x-auto">
                  {(
                    [
                      { id: "cheatsheet", label: t("cheatSheet") },
                      { id: "base", label: t("baseRules") },
                      { id: "expansion", label: t("expansionRules") },
                    ] as const
                  ).map((tab) => {
                    const count =
                      tab.id === "expansion"
                        ? allRulebooks.filter((r) => r.category === "expansion").length
                        : allRulebooks.filter(
                            (r) => r.language === lang && r.category === tab.id
                          ).length;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setRuleTab(tab.id);
                          setSelectedRuleId(null);
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer shrink-0",
                          ruleTab === tab.id
                            ? "bg-surface-active text-fg font-medium"
                            : "text-fg-muted hover:text-fg"
                        )}
                      >
                        {tab.id === "cheatsheet" && (
                          <ScrollText className="h-3.5 w-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />
                        )}
                        {tab.id === "base" && (
                          <BookOpen className="h-3.5 w-3.5 text-accent shrink-0" strokeWidth={1.75} />
                        )}
                        {tab.id === "expansion" && (
                          <Layers className="h-3.5 w-3.5 text-sky-400 shrink-0" strokeWidth={1.75} />
                        )}
                        <span>{tab.label}</span>
                        <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Owner Rulebook Uploader / Markdown Editor */}
                {showAddRule && isOwner && (
                  <form
                    onSubmit={handleAttachRulebook}
                    className="border-b border-border bg-bg p-4 space-y-3"
                  >
                    <div className="flex flex-wrap gap-2 text-xs">
                      {(
                        [
                          { id: "pdf-upload", label: "Upload PDF" },
                          { id: "pdf-url", label: "Paste PDF URL" },
                          { id: "markdown", label: "Markdown Cheat Sheet" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setRuleMode(m.id)}
                          className={cn(
                            "rounded-lg border px-2.5 py-1 cursor-pointer",
                            ruleMode === m.id
                              ? "border-accent bg-accent-muted text-accent"
                              : "border-border text-fg-muted"
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        required
                        value={ruleTitle}
                        onChange={(e) => setRuleTitle(e.target.value)}
                        placeholder="Title (e.g. Base Rules / Памятка)"
                        className="sm:col-span-2 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs text-fg outline-none"
                      />
                      <div className="flex gap-2">
                        <select
                          value={ruleLang}
                          onChange={(e) => setRuleLang(e.target.value as "en" | "ru")}
                          className="w-1/2 rounded-lg border border-border-strong bg-surface px-2 py-1.5 text-xs text-fg"
                        >
                          <option value="ru">RU</option>
                          <option value="en">EN</option>
                        </select>
                        <select
                          value={ruleCat}
                          onChange={(e) =>
                            setRuleCat(
                              e.target.value as "base" | "expansion" | "cheatsheet"
                            )
                          }
                          className="w-1/2 rounded-lg border border-border-strong bg-surface px-2 py-1.5 text-xs text-fg"
                        >
                          <option value="base">Base</option>
                          <option value="expansion">Exp</option>
                          <option value="cheatsheet">Cheat</option>
                        </select>
                      </div>
                    </div>

                    {ruleMode === "pdf-upload" && (
                      <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong bg-surface py-4 text-xs text-fg-muted cursor-pointer hover:border-accent">
                        <Upload className="h-4 w-4 text-accent" />
                        <span>
                          {ruleFile ? ruleFile.name : "Choose PDF rulebook (up to 45 MB)"}
                        </span>
                        <input
                          type="file"
                          accept="application/pdf"
                          className="hidden"
                          onChange={(e) => setRuleFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    )}

                    {ruleMode === "pdf-url" && (
                      <input
                        required
                        type="url"
                        value={ruleUrl}
                        onChange={(e) => setRuleUrl(e.target.value)}
                        placeholder="https://.../rulebook.pdf"
                        className="w-full rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs text-fg outline-none font-mono"
                      />
                    )}

                    {ruleMode === "markdown" && (
                      <textarea
                        required
                        rows={5}
                        value={ruleMd}
                        onChange={(e) => setRuleMd(e.target.value)}
                        placeholder="# Quick Setup&#10;- Deal 5 cards..."
                        className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-xs text-fg outline-none font-mono"
                      />
                    )}

                    {ruleError && <p className="text-xs text-danger">{ruleError}</p>}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddRule(false)}
                        className="rounded-lg px-3 py-1.5 text-xs text-fg-subtle cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingRule}
                        className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg cursor-pointer disabled:opacity-50"
                      >
                        {savingRule ? "Saving..." : "Save Rulebook"}
                      </button>
                    </div>
                  </form>
                )}

                {/* Document Selector — grouped by Expansion Cover on Expansions tab, else clean pill strip */}
                {ruleTab === "expansion" && filteredRules.length > 0 ? (
                  <div className="border-b border-border px-4 py-3 bg-bg-subtle/60 space-y-2.5">
                    {Array.from(
                      filteredRules.reduce((acc, doc) => {
                        const key = doc.expId ?? 0;
                        const group = acc.get(key) || {
                          expTitle: doc.expTitle || (lang === "ru" ? "Дополнение" : "Expansion"),
                          expYear: doc.expYear,
                          expCoverUrl: doc.expCoverUrl,
                          docs: [] as typeof filteredRules,
                        };
                        group.docs.push(doc);
                        acc.set(key, group);
                        return acc;
                      }, new Map<number, { expTitle: string; expYear: number | null; expCoverUrl: string | null; docs: typeof filteredRules }>())
                        .values()
                    ).map((group, gIdx) => (
                      <div
                        key={gIdx}
                        className="flex items-start gap-3 rounded-lg border border-border bg-surface p-2.5"
                      >
                        {group.expCoverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={group.expCoverUrl}
                            alt={group.expTitle}
                            className="h-12 w-12 rounded-md object-cover shrink-0 border border-border"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-md bg-bg border border-border shrink-0">
                            <Layers className="h-4 w-4 text-fg-subtle" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-fg">
                              {group.expTitle}
                            </span>
                            {group.expYear && (
                              <span className="font-mono text-[10px] text-fg-subtle shrink-0">
                                {group.expYear}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {group.docs.map((doc) => {
                              const docUrl = doc.urlOrPath || "";
                              const isYt = /youtube\.com|youtu\.be/i.test(docUrl);
                              const isImg = /\.(png|jpe?g|webp|svg)([?#].*)?$/i.test(docUrl);
                              const isPdfDoc =
                                docUrl.startsWith("/api/rulebooks/files/") || /\.pdf([?#].*)?$/i.test(docUrl);
                              return (
                                <button
                                  key={doc.id}
                                  type="button"
                                  onClick={() => setSelectedRuleId(doc.id)}
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] cursor-pointer transition-colors",
                                    currentRule?.id === doc.id
                                      ? "border-accent bg-accent-muted text-fg font-medium"
                                      : "border-border bg-bg text-fg-muted hover:text-fg"
                                  )}
                                >
                                  {isYt ? (
                                    <YouTubeLogo className="h-3.5 w-3.5 shrink-0" />
                                  ) : isImg ? (
                                    <ImageIcon className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                  ) : doc.type === "markdown" ? (
                                    <FileText className="h-3 w-3 text-fg-subtle shrink-0" />
                                  ) : isPdfDoc ? (
                                    <PdfLogo className="h-3.5 w-3.5 shrink-0" />
                                  ) : /boardgamegeek\.com/i.test(docUrl) ? (
                                    <BggLogo className="h-3.5 w-3.5 shrink-0" />
                                  ) : /tesera\.ru/i.test(docUrl) ? (
                                    <TeseraLogo className="h-3.5 w-3.5 shrink-0" />
                                  ) : (
                                    <Globe className="h-3 w-3 text-fg-subtle shrink-0" />
                                  )}
                                  <span className="truncate max-w-[220px]">
                                    {doc.title.replace(/^\[[^\]]+\]\s*/, "")}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredRules.length > 1 ? (
                  <div className="flex flex-wrap gap-1.5 border-b border-border px-4 py-2 bg-bg-subtle/60">
                    {filteredRules.map((doc) => {
                      const docUrl = doc.urlOrPath || "";
                      const isYt = /youtube\.com|youtu\.be/i.test(docUrl);
                      const isImg = /\.(png|jpe?g|webp|svg)([?#].*)?$/i.test(docUrl);
                      const isAid = doc.category === "cheatsheet";
                      const isPdfDoc =
                        docUrl.startsWith("/api/rulebooks/files/") || /\.pdf([?#].*)?$/i.test(docUrl);
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => setSelectedRuleId(doc.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer",
                            currentRule?.id === doc.id
                              ? "border-accent bg-accent-muted text-fg"
                              : "border-border bg-surface text-fg-muted hover:text-fg"
                          )}
                        >
                          {isYt ? (
                            <YouTubeLogo className="h-3.5 w-3.5 shrink-0" />
                          ) : isImg ? (
                            <ImageIcon className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          ) : isAid && doc.type === "markdown" ? (
                            <ScrollText className="h-3.5 w-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />
                          ) : isAid && isPdfDoc ? (
                            <ScrollText className="h-3.5 w-3.5 text-amber-400 shrink-0" strokeWidth={1.75} />
                          ) : doc.type === "markdown" ? (
                            <FileText className="h-3 w-3 text-accent shrink-0" strokeWidth={1.75} />
                          ) : isPdfDoc ? (
                            <PdfLogo className="h-3.5 w-3.5 shrink-0" />
                          ) : /boardgamegeek\.com/i.test(docUrl) ? (
                            <BggLogo className="h-3.5 w-3.5 shrink-0" />
                          ) : /tesera\.ru/i.test(docUrl) ? (
                            <TeseraLogo className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Globe className="h-3 w-3 text-fg-subtle shrink-0" strokeWidth={1.75} />
                          )}
                          <span>{doc.title}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {/* Document Body */}
                <div className="p-4">
                  {!currentRule ? (
                    <div className="py-8 text-center space-y-1">
                      <p className="text-xs text-fg-muted">
                        {game.rulesScannedAt ? t("noRulesYet") : t("rulesSearching")}
                      </p>
                      {hasEnRules && hasRuRules && (
                        <p className="text-[11px] text-fg-subtle">{t("switchLangHint")}</p>
                      )}
                    </div>
                  ) : editingRuleId === currentRule.id ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setSavingRuleEdit(true);
                        setRuleError(null);
                        try {
                          const res = await fetch("/api/rulebooks", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: currentRule.id,
                              title: editRuleTitle.trim(),
                              language: editRuleLang,
                              category: editRuleCat,
                              ...(currentRule.type === "markdown"
                                ? { content: editRuleContent }
                                : { urlOrPath: editRuleUrl.trim() }),
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) {
                            setRuleError(data.error || "Failed to update");
                          } else {
                            setEditingRuleId(null);
                            router.refresh();
                          }
                        } finally {
                          setSavingRuleEdit(false);
                        }
                      }}
                      className="space-y-2.5 rounded-lg border border-border-strong bg-bg p-3"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          required
                          value={editRuleTitle}
                          onChange={(e) => setEditRuleTitle(e.target.value)}
                          placeholder={lang === "ru" ? "Название материала" : "Material title"}
                          className="sm:col-span-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent"
                        />
                        <div className="flex gap-1.5">
                          <select
                            value={editRuleLang}
                            onChange={(e) => setEditRuleLang(e.target.value as "en" | "ru")}
                            className="flex-1 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-fg outline-none"
                          >
                            <option value="ru">RU</option>
                            <option value="en">EN</option>
                          </select>
                          <select
                            value={editRuleCat}
                            onChange={(e) =>
                              setEditRuleCat(e.target.value as "base" | "expansion" | "cheatsheet")
                            }
                            className="flex-1 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-fg outline-none"
                          >
                            <option value="base">{lang === "ru" ? "База" : "Base"}</option>
                            <option value="cheatsheet">{lang === "ru" ? "Памятка" : "Aid"}</option>
                            <option value="expansion">{lang === "ru" ? "Доп" : "Exp"}</option>
                          </select>
                        </div>
                      </div>
                      {currentRule.type === "markdown" ? (
                        <textarea
                          rows={6}
                          value={editRuleContent}
                          onChange={(e) => setEditRuleContent(e.target.value)}
                          className="w-full rounded-md border border-border bg-surface px-2.5 py-2 font-mono text-xs text-fg outline-none focus:border-accent resize-y"
                        />
                      ) : (
                        <input
                          required
                          value={editRuleUrl}
                          onChange={(e) => setEditRuleUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
                        />
                      )}
                      {ruleError && <p className="text-xs text-danger">{ruleError}</p>}
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRuleId(null);
                            setRuleError(null);
                          }}
                          className="rounded-md px-2.5 py-1 text-xs text-fg-subtle hover:text-fg cursor-pointer"
                        >
                          {lang === "ru" ? "Отмена" : "Cancel"}
                        </button>
                        <button
                          type="submit"
                          disabled={savingRuleEdit}
                          className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-fg cursor-pointer disabled:opacity-50"
                        >
                          {savingRuleEdit ? "..." : lang === "ru" ? "Сохранить" : "Save"}
                        </button>
                      </div>
                    </form>
                  ) : currentRule.type === "markdown" && currentRule.content ? (
                    <div className="space-y-3">
                      {isOwner && (
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRuleId(currentRule.id);
                              setEditRuleTitle(currentRule.title);
                              setEditRuleLang(currentRule.language);
                              setEditRuleCat(currentRule.category);
                              setEditRuleContent(currentRule.content || "");
                              setRuleError(null);
                            }}
                            className="rounded-md border border-border px-2 py-1 text-xs text-fg-subtle hover:border-accent hover:text-accent cursor-pointer"
                            title={lang === "ru" ? "Редактировать" : "Edit"}
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRulebook(currentRule.id)}
                            className="rounded-md border border-border px-2 py-1 text-xs text-fg-subtle hover:border-danger hover:text-danger cursor-pointer"
                            title="Delete rulebook"
                          >
                            ×
                          </button>
                        </div>
                      )}
                      <MarkdownView content={currentRule.content} />
                    </div>
                  ) : currentRule.urlOrPath ? (
                    (() => {
                      const url = currentRule.urlOrPath;
                      const ytMatch = url.match(
                        /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
                      );
                      const ytVideoId = ytMatch?.[1] || null;
                      const isDirectImage =
                        /^https?:\/\//i.test(url) &&
                        /\.(png|jpe?g|webp|svg)([?#].*)?$/i.test(url);
                      const isDirectPdf =
                        url.startsWith("/api/rulebooks/files/") ||
                        (/^https:\/\//i.test(url) && /\.pdf([?#].*)?$/i.test(url));
                      let hostLabel = "PDF";
                      try {
                        hostLabel = url.startsWith("/")
                          ? "Polka PDF"
                          : new URL(url).hostname.replace(/^www\./, "");
                      } catch {
                        // ignore
                      }
                      return (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-medium text-fg truncate">
                                {currentRule.title}
                              </span>
                              <span className="rounded bg-bg px-1.5 py-0.5 font-mono text-[10px] text-fg-subtle shrink-0">
                                {hostLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-border-strong bg-bg px-2.5 py-1 text-xs text-accent hover:bg-surface-hover"
                              >
                                <span>{isDirectPdf ? t("openPdf") : lang === "ru" ? "Открыть" : "Open"}</span>
                                <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
                              </a>
                              {isOwner && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingRuleId(currentRule.id);
                                      setEditRuleTitle(currentRule.title);
                                      setEditRuleLang(currentRule.language);
                                      setEditRuleCat(currentRule.category);
                                      setEditRuleUrl(currentRule.urlOrPath || "");
                                      setRuleError(null);
                                    }}
                                    className="rounded-md border border-border px-2 py-1 text-xs text-fg-subtle hover:border-accent hover:text-accent cursor-pointer"
                                    title={lang === "ru" ? "Редактировать" : "Edit"}
                                  >
                                    ✎
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRulebook(currentRule.id)}
                                    className="rounded-md border border-border px-2 py-1 text-xs text-fg-subtle hover:border-danger hover:text-danger cursor-pointer"
                                    title="Delete rulebook"
                                  >
                                    ×
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          {ytVideoId ? (
                            <iframe
                              src={`https://www.youtube-nocookie.com/embed/${ytVideoId}`}
                              title={currentRule.title}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                              className="aspect-video w-full rounded-lg border border-border bg-bg"
                            />
                          ) : isDirectImage ? (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block overflow-hidden rounded-lg border border-border bg-bg"
                              title={lang === "ru" ? "Открыть в полном размере" : "Open full size"}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={url}
                                alt={currentRule.title}
                                className="w-full max-h-[520px] object-contain"
                              />
                            </a>
                          ) : isDirectPdf ? (
                            <div className="space-y-2.5">
                              {/* Desktop native inline PDF */}
                              <iframe
                                src={url}
                                title={currentRule.title}
                                className="hidden sm:block h-[480px] w-full rounded-lg border border-border bg-bg"
                              />
                              {/* Mobile-friendly PDF viewer + native open button */}
                              <div className="sm:hidden space-y-2">
                                {/^https:\/\//i.test(url) && (
                                  <iframe
                                    src={`https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`}
                                    title={currentRule.title}
                                    className="h-[420px] w-full rounded-lg border border-border bg-bg"
                                  />
                                )}
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-accent-fg hover:opacity-90"
                                >
                                  <PdfLogo className="h-4 w-4 shrink-0" />
                                  <span>{lang === "ru" ? "Открыть PDF на весь экран" : "Open PDF Fullscreen"}</span>
                                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                                </a>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-bg p-4">
                              <div className="space-y-1 min-w-0">
                                <p className="text-xs font-medium text-fg">{currentRule.title}</p>
                                <p className="font-mono text-[11px] text-fg-subtle truncate">{url}</p>
                              </div>
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg hover:opacity-90 shrink-0"
                              >
                                <span>{lang === "ru" ? "Открыть правила" : "Open Rules"}</span>
                                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-fg-subtle">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Empty rulebook entry</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Play History for this Game */}
              {gamePlays.length > 0 && (
                <section className="space-y-2.5 pt-2 border-t border-border">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                      {lang === "ru"
                        ? `Партии (${gamePlays.length})`
                        : `Play History (${gamePlays.length})`}
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {gamePlays.map((pl) => (
                      <div
                        key={pl.id}
                        className="rounded-xl border border-border bg-surface p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono text-fg-subtle">
                          <span>
                            {new Date(pl.playedAt).toLocaleDateString(
                              lang === "ru" ? "ru-RU" : "en-US",
                              { month: "short", day: "numeric", year: "numeric" }
                            )}
                            {pl.durationMin ? ` · ${pl.durationMin}m` : ""}
                          </span>
                          {isOwner && (
                            <Link
                              href={`/games/${game.slug}/score?u=${ownerUsername}&playId=${pl.id}`}
                              className="text-fg-muted hover:text-accent"
                            >
                              {lang === "ru" ? "Изменить" : "Edit"}
                            </Link>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {pl.results.map((r) => (
                            <span
                              key={r.id}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs",
                                r.isWinner
                                  ? "border-accent/60 bg-accent-muted text-accent font-medium"
                                  : "border-border bg-bg text-fg-muted"
                              )}
                            >
                              {r.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={r.avatarUrl}
                                  alt={r.playerName}
                                  className="h-4 w-4 rounded-full object-cover"
                                />
                              ) : (
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: r.avatarColor }}
                                />
                              )}
                              <span>{r.playerName}</span>
                              <span className="font-mono tabular-nums">{r.score}</span>
                            </span>
                          ))}
                        </div>
                        {pl.notes && (
                          <p className="text-xs text-fg-muted">{pl.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Card Sleeves (Base Game + Owned Expansions Only) */}
              {(() => {
                const baseSleeves = sleevesByGameId[game.id] || [];
                const expSleeveRows = ownedExpansions.map((exp) => ({
                  exp,
                  sleeves: sleevesByGameId[exp.id] || [],
                  isActive: activeExpIds.includes(exp.id),
                }));
                const expWithSleeves = expSleeveRows.filter((r) => r.sleeves.length > 0);
                const activeExpWithSleeves = expSleeveRows.filter(
                  (r) => r.isActive && r.sleeves.length > 0
                );
                const hasAnySleeves = baseSleeves.length > 0 || expWithSleeves.length > 0;
                const combinedTotals =
                  activeExpWithSleeves.length > 0
                    ? aggregateSleeves([
                        baseSleeves,
                        ...activeExpWithSleeves.map((r) => r.sleeves),
                      ])
                    : [];

                if (!hasAnySleeves && !loadingSleeves && !isOwner) return null;

                return (
                  <section className="rounded-xl border border-border-strong bg-surface p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
                        <RectangleVertical className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
                        {lang === "ru" ? "Протекторы для карт" : "Card Sleeves"}
                      </h3>
                      {isOwner && (
                        <div className="flex items-center gap-1.5">
                          {(game.bggId || game.expansions.some((e) => e.bggId)) && (
                            <button
                              type="button"
                              onClick={handleSyncSleevesFromBgg}
                              disabled={syncingSleeves}
                              className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[11px] text-fg-muted hover:border-accent/60 hover:text-fg disabled:opacity-50 cursor-pointer"
                            >
                              <RefreshCw
                                className={cn("h-3 w-3", syncingSleeves && "animate-spin")}
                                strokeWidth={1.75}
                              />
                              {syncingSleeves
                                ? lang === "ru"
                                  ? "Синхр..."
                                  : "Syncing..."
                                : "BGG"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              editingSleevesTargetId === game.id
                                ? setEditingSleevesTargetId(null)
                                : openSleevesEditor(game.id)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-[11px] text-fg-muted hover:border-accent/60 hover:text-fg cursor-pointer"
                          >
                            {editingSleevesTargetId === game.id
                              ? lang === "ru"
                                ? "Отмена"
                                : "Cancel"
                              : lang === "ru"
                                ? "Ред."
                                : "Edit"}
                          </button>
                        </div>
                      )}
                    </div>

                    {loadingSleeves && !hasAnySleeves && (
                      <p className="text-xs text-fg-subtle font-mono">
                        {lang === "ru"
                          ? "Загружаю размеры карт с BGG..."
                          : "Loading card sleeve specs from BGG..."}
                      </p>
                    )}

                    {/* Combined total when active expansions also have sleeves */}
                    {combinedTotals.length > 0 && (
                      <div className="rounded-lg border border-accent/40 bg-accent-muted/40 px-3 py-2 space-y-1.5">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-accent">
                          {lang === "ru"
                            ? `Итого (база + ${activeExpWithSleeves.length} доп.)`
                            : `Total (base + ${activeExpWithSleeves.length} active exp.)`}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {combinedTotals.map((s) => {
                            const lbl = labelSleeveSize(s.widthMm, s.heightMm, lang);
                            return (
                              <span
                                key={`tot-${s.widthMm}x${s.heightMm}`}
                                className="inline-flex items-center gap-1.5 rounded-md border border-accent/50 bg-bg px-2 py-1 font-mono text-[11px] text-fg tabular-nums"
                              >
                                <span className="font-medium">
                                  {formatMm(s.widthMm)}×{formatMm(s.heightMm)} mm
                                </span>
                                {lbl && <span className="text-fg-subtle">· {lbl}</span>}
                                <span className="rounded bg-accent px-1.5 py-px text-[10px] font-semibold text-accent-fg">
                                  {s.count} {lang === "ru" ? "шт" : "cards"}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Base game sleeves */}
                    {baseSleeves.length > 0 ? (
                      <div className="space-y-1.5">
                        {expWithSleeves.length > 0 && (
                          <div className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                            {lang === "ru" ? "Базовая игра" : "Base game"}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          {baseSleeves.map((s, idx) => {
                            const lbl = labelSleeveSize(s.widthMm, s.heightMm, lang);
                            return (
                              <span
                                key={`base-${s.widthMm}x${s.heightMm}-${idx}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-bg px-2.5 py-1 font-mono text-[11px] text-fg tabular-nums"
                              >
                                <span className="font-medium">
                                  {formatMm(s.widthMm)}×{formatMm(s.heightMm)} mm
                                </span>
                                {lbl && <span className="text-fg-subtle">· {lbl}</span>}
                                {s.note && <span className="text-fg-subtle">({s.note})</span>}
                                <span className="font-semibold text-accent">
                                  {s.count} {lang === "ru" ? "шт" : "cards"}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      !loadingSleeves &&
                      expWithSleeves.length === 0 && (
                        <p className="text-xs text-fg-subtle">
                          {lang === "ru"
                            ? "Данные о протекторах пока не добавлены."
                            : "No card sleeve data yet."}
                        </p>
                      )
                    )}

                    {/* Expansion sleeves breakdown */}
                    {(expWithSleeves.length > 0 || (isOwner && ownedExpansions.length > 0 && editingSleevesTargetId !== null)) && (
                      <div className="space-y-2 border-t border-border pt-2.5">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">
                          {lang === "ru" ? "Дополнения" : "Expansions"}
                        </div>
                        <div className="space-y-1.5">
                          {expSleeveRows
                            .filter((r) => r.sleeves.length > 0 || (isOwner && r.exp.isOwned && editingSleevesTargetId !== null))
                            .map(({ exp, sleeves: eSleeves, isActive }) => (
                              <div
                                key={`exp-slv-${exp.id}`}
                                className={cn(
                                  "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs",
                                  isActive
                                    ? "border-accent/40 bg-bg"
                                    : "border-border bg-bg/50 opacity-80"
                                )}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="truncate font-medium text-fg">
                                    {displayGameTitle(exp.titleEn, exp.titleRu)}
                                  </span>
                                  {!exp.isOwned && (
                                    <span className="font-mono text-[9px] uppercase text-fg-subtle">
                                      ({lang === "ru" ? "нет в коллекции" : "unowned"})
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {eSleeves.map((s, idx) => {
                                    const lbl = labelSleeveSize(s.widthMm, s.heightMm, lang);
                                    return (
                                      <span
                                        key={`es-${exp.id}-${idx}`}
                                        className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-1.5 py-0.5 font-mono text-[10px] text-fg tabular-nums"
                                      >
                                        <span>
                                          {formatMm(s.widthMm)}×{formatMm(s.heightMm)} mm
                                        </span>
                                        {lbl && <span className="text-fg-subtle">({lbl})</span>}
                                        <span className="font-semibold text-accent">×{s.count}</span>
                                      </span>
                                    );
                                  })}
                                  {isOwner && (
                                    <button
                                      type="button"
                                      onClick={() => openSleevesEditor(exp.id)}
                                      className="rounded border border-border px-1.5 py-0.5 text-[10px] text-fg-subtle hover:border-accent/60 hover:text-fg cursor-pointer"
                                    >
                                      {lang === "ru" ? "Ред." : "Edit"}
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Inline Owner Sleeve Editor */}
                    {isOwner && editingSleevesTargetId !== null && (
                      <div className="rounded-lg border border-accent/50 bg-bg p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-accent">
                            {editingSleevesTargetId === game.id
                              ? lang === "ru"
                                ? "Протекторы: базовая игра"
                                : "Edit sleeves: Base game"
                              : `${lang === "ru" ? "Протекторы" : "Edit sleeves"}: ${
                                  pick(
                                    game.expansions.find((e) => e.id === editingSleevesTargetId)?.titleEn || "",
                                    game.expansions.find((e) => e.id === editingSleevesTargetId)?.titleRu || null
                                  )
                                }`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSleevesDraft((prev) => [
                                ...prev,
                                { widthMm: "63.5", heightMm: "88", count: "", note: "" },
                              ])
                            }
                            className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] text-fg-muted hover:text-fg cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            {lang === "ru" ? "Размер" : "Add size"}
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {sleevesDraft.map((row, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="63.5"
                                value={row.widthMm}
                                onChange={(e) =>
                                  setSleevesDraft((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, widthMm: e.target.value } : r))
                                  )
                                }
                                className="col-span-3 rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-fg"
                              />
                              <input
                                type="text"
                                inputMode="decimal"
                                placeholder="88"
                                value={row.heightMm}
                                onChange={(e) =>
                                  setSleevesDraft((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, heightMm: e.target.value } : r))
                                  )
                                }
                                className="col-span-3 rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-fg"
                              />
                              <input
                                type="number"
                                min={1}
                                placeholder={lang === "ru" ? "Шт" : "Qty"}
                                value={row.count}
                                onChange={(e) =>
                                  setSleevesDraft((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, count: e.target.value } : r))
                                  )
                                }
                                className="col-span-2 rounded border border-border bg-surface px-2 py-1 font-mono text-xs text-fg"
                              />
                              <input
                                type="text"
                                placeholder={lang === "ru" ? "Заметка" : "Note"}
                                value={row.note}
                                onChange={(e) =>
                                  setSleevesDraft((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, note: e.target.value } : r))
                                  )
                                }
                                className="col-span-3 rounded border border-border bg-surface px-2 py-1 text-xs text-fg"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setSleevesDraft((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="col-span-1 flex justify-center rounded p-1 text-fg-subtle hover:text-danger cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setEditingSleevesTargetId(null)}
                            className="rounded-md border border-border px-2.5 py-1 text-xs text-fg-muted hover:text-fg cursor-pointer"
                          >
                            {lang === "ru" ? "Отмена" : "Cancel"}
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveSleeves}
                            disabled={savingSleeves}
                            className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-accent-fg hover:bg-accent-hover disabled:opacity-50 cursor-pointer"
                          >
                            {savingSleeves
                              ? lang === "ru"
                                ? "Сохраняю..."
                                : "Saving..."
                              : lang === "ru"
                                ? "Сохранить"
                                : "Save"}
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                );
              })()}

              <CommentsSection targetType="game" targetId={game.id} />
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
