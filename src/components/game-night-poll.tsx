"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Calendar,
  Users,
  Clock,
  Star,
  ThumbsUp,
  Check,
  Share2,
  Calculator,
} from "lucide-react";
import { useUI } from "@/lib/i18n";
import type { PublicUser, PublicEvent } from "@/lib/auth";
import type { ShelfGameDTO } from "@/lib/queries";
import { displayGameTitle, cn, formatWeight } from "@/lib/utils";
import { GameDetailDrawer } from "./game-drawer";
import { CommentsSection } from "./comments-section";
import { NightTable } from "./night-table";
import { PlayersLabel } from "./players-label";
import { triggerTelegramHaptic } from "./telegram-webapp-bridge";

interface VoteRow {
  id: number;
  gameId: number;
  guestName: string;
  isMine: boolean;
}

interface RsvpRow {
  id: number;
  guestName: string;
  status: "going" | "maybe";
  isMine: boolean;
}

type PooledGameDTO = ShelfGameDTO & { shelfOwnerUsername?: string };

export function GameNightPoll({
  event,
  owner,
  currentUser = null,
  pooledOwners = [],
  isOwner = false,
  games,
  initialRsvps,
  initialVotes,
}: {
  event: PublicEvent;
  owner: PublicUser;
  currentUser?: PublicUser | null;
  pooledOwners?: string[];
  isOwner?: boolean;
  games: PooledGameDTO[];
  initialRsvps: RsvpRow[];
  initialVotes: VoteRow[];
}) {
  const { lang, t, pick } = useUI();
  const [guestName, setGuestName] = useState(currentUser ? `@${currentUser.username}` : "");
  const [guestToken, setGuestToken] = useState("");
  const [rsvps, setRsvps] = useState<RsvpRow[]>(initialRsvps);
  const [votes, setVotes] = useState<VoteRow[]>(initialVotes);
  const [status, setStatus] = useState<"open" | "locked">(event.status);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [drawerGame, setDrawerGame] = useState<PooledGameDTO | null>(null);
  const [chosenGameIds, setChosenGameIds] = useState<number[]>(
    event.gameIds && event.gameIds.length > 0
      ? event.gameIds
      : event.gameId
        ? [event.gameId]
        : []
  );
  const [togglingPickId, setTogglingPickId] = useState<number | null>(null);

  useEffect(() => {
    if (currentUser) {
      setGuestName(`@${currentUser.username}`);
      return;
    }
    let tok = window.localStorage.getItem("polka_guest_token");
    if (!tok) {
      tok = `guest-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      window.localStorage.setItem("polka_guest_token", tok);
    }
    setGuestToken(tok);

    const savedName = window.localStorage.getItem("polka_guest_name");
    if (savedName) setGuestName(savedName);
  }, [currentUser]);

  const featuredGame = useMemo(
    () => (chosenGameIds[0] ? games.find((g) => g.id === chosenGameIds[0]) || null : null),
    [games, chosenGameIds]
  );

  const chosenSet = useMemo(() => new Set(chosenGameIds), [chosenGameIds]);

  const handleToggleStatus = async () => {
    if (!isOwner || togglingStatus) return;
    const next: "open" | "locked" = status === "locked" ? "open" : "locked";
    setTogglingStatus(true);
    setStatus(next);
    triggerTelegramHaptic("light");
    try {
      const res = await fetch(`/api/events/${event.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (!res.ok) setStatus(status);
    } catch {
      setStatus(status);
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleToggleChosenGame = async (gameId: number) => {
    if (!isOwner) return;
    setTogglingPickId(gameId);
    const next = chosenSet.has(gameId)
      ? chosenGameIds.filter((id) => id !== gameId)
      : [...chosenGameIds, gameId];
    setChosenGameIds(next);
    triggerTelegramHaptic("light");
    try {
      const res = await fetch(`/api/events/${event.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameIds: next }),
      });
      if (!res.ok) setChosenGameIds(chosenGameIds);
    } catch {
      setChosenGameIds(chosenGameIds);
    } finally {
      setTogglingPickId(null);
    }
  };

  const eligibleGames = useMemo(() => {
    const count = event.targetPlayers;
    return games
      .filter((g) => {
        if (chosenSet.has(g.id)) return true;
        const ownedExps = g.expansions.filter((e) => e.isOwned);
        const minP = Math.min(g.minPlayers, ...ownedExps.map((e) => e.minPlayers));
        const maxP = Math.max(g.maxPlayers, ...ownedExps.map((e) => e.maxPlayers));
        const fitsPlayers = count >= minP && count <= maxP;
        const fitsTime =
          !event.maxDurationMin || g.minPlayTime <= event.maxDurationMin;
        return fitsPlayers && fitsTime;
      })
      .map((g) => {
        const gameVotes = votes.filter((v) => v.gameId === g.id);
        return {
          game: g,
          voteCount: gameVotes.length,
          voters: gameVotes.map((v) => v.guestName),
          hasVoted: gameVotes.some((v) => v.isMine),
          isFeatured: chosenSet.has(g.id),
        };
      })
      .sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return b.voteCount - a.voteCount;
      });
  }, [games, event, votes, chosenSet]);

  const handleVote = async (gameId: number) => {
    const cleanName = currentUser ? `@${currentUser.username}` : guestName.trim();
    if (!cleanName) {
      const el = document.getElementById("guest-name-input");
      el?.focus();
      return;
    }
    if (!currentUser) {
      window.localStorage.setItem("polka_guest_name", cleanName);
    }
    triggerTelegramHaptic("light");

    const res = await fetch(`/api/events/${event.slug}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guestName: cleanName,
        ...(currentUser ? {} : { guestToken }),
        gameId,
      }),
    });
    if (!res.ok) return;
    const data = await res.json();
    setVotes(data.votes);
    setRsvps(data.rsvps);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Event Banner */}
      <div className="rounded-xl border border-border-strong bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-accent">
                @{owner.username} · Game Night
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider",
                  status === "locked"
                    ? "bg-success/15 text-success border border-success/30"
                    : "bg-bg text-fg-subtle border border-dashed border-border-strong"
                )}
              >
                {status === "locked" ? (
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
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-fg">
              {event.title}
            </h1>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-fg-muted tabular-nums pt-0.5">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-accent" strokeWidth={1.5} />
                {new Date(event.scheduledAt).toLocaleString(
                  lang === "ru" ? "ru-RU" : "en-US",
                  {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }
                )}
                {event.endsAt && (
                  <>
                    {" – "}
                    {new Date(event.endsAt).toLocaleTimeString(
                      lang === "ru" ? "ru-RU" : "en-US",
                      { hour: "2-digit", minute: "2-digit" }
                    )}
                  </>
                )}
              </span>
              {event.maxDurationMin && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {event.maxDurationMin >= 60
                    ? `${Math.floor(event.maxDurationMin / 60)}h${event.maxDurationMin % 60 ? ` ${event.maxDurationMin % 60}m` : ""}`
                    : `${event.maxDurationMin}m`}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" strokeWidth={1.5} />
                {event.targetPlayers} {t("playersSuffix")} ({t("fitsGroup")})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isOwner && (
              <button
                type="button"
                disabled={togglingStatus}
                onClick={handleToggleStatus}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50",
                  status === "locked"
                    ? "border border-border-strong bg-bg text-fg-muted hover:text-fg hover:bg-surface-hover"
                    : "bg-success text-white hover:opacity-90"
                )}
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                <span>
                  {status === "locked"
                    ? lang === "ru"
                      ? "Снять подтверждение"
                      : "Reopen"
                    : lang === "ru"
                      ? "Подтвердить"
                      : "Confirm"}
                </span>
              </button>
            )}
            {isOwner && featuredGame && (
              <Link
                href={`/games/${featuredGame.slug}/score?u=${featuredGame.shelfOwnerUsername || owner.username}&night=${event.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 transition-opacity"
              >
                <Calculator className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{lang === "ru" ? "Записать счёт" : "Record Scores"}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-bg px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-success" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Share Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {event.notes && (
          <p className="text-xs text-fg-muted border-t border-border pt-3">
            {event.notes}
          </p>
        )}

        {/* Guest Name Bar (hidden when already signed in via Polka / Telegram Mini App) + RSVP Roster */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex items-center gap-2">
            {currentUser ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-muted px-2.5 py-1 text-xs font-medium text-accent">
                @{currentUser.username}
              </span>
            ) : (
              <input
                id="guest-name-input"
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  window.localStorage.setItem("polka_guest_name", e.target.value);
                }}
                placeholder={t("yourName")}
                className="w-56 rounded-lg border border-border-strong bg-bg px-3 py-1.5 text-xs text-fg placeholder:text-fg-subtle outline-none focus:border-accent"
              />
            )}
            {pooledOwners.length > 1 && (
              <span className="text-[11px] font-mono text-fg-subtle">
                {lang === "ru" ? "Полки:" : "Shelves:"} {pooledOwners.map((u) => `@${u}`).join(" + ")}
              </span>
            )}
          </div>

          <NightTable slug={event.slug} isHost={isOwner} rsvps={rsvps} onChange={setRsvps} />
        </div>
      </div>

      {/* Filtered Candidate Boxes for Group Size */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {eligibleGames.map(({ game, voteCount, voters, hasVoted, isFeatured }) => {
          const isBest = game.bestPlayers.includes(event.targetPlayers);
          return (
            <motion.div
              key={game.id}
              layout
              className={cn(
                "flex gap-3.5 rounded-xl border p-3.5 transition-colors",
                isFeatured
                  ? "border-accent ring-1 ring-accent/30 bg-surface"
                  : hasVoted
                    ? "border-accent/60 bg-surface"
                    : "border-border bg-surface hover:border-border-strong"
              )}
            >
              <button
                type="button"
                onClick={() => setDrawerGame(game)}
                className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-bg-subtle cursor-pointer"
              >
                {game.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={game.coverUrl}
                    alt={game.titleEn}
                    className="h-full w-full object-cover"
                  />
                )}
              </button>

              <div className="flex flex-1 flex-col justify-between min-w-0">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDrawerGame(game)}
                      className="truncate text-sm font-semibold text-fg hover:text-accent text-left cursor-pointer"
                    >
                      {displayGameTitle(game.titleEn, game.titleRu)}
                    </button>
                    {isBest && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-accent-muted px-1.5 py-0.5 font-mono text-[10px] text-accent shrink-0">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        {t("bestAt")} {event.targetPlayers}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-2.5 font-mono text-[11px] text-fg-subtle tabular-nums">
                    <PlayersLabel
                      min={game.minPlayers}
                      max={Math.max(
                        game.maxPlayers,
                        ...game.expansions.filter((e) => e.isOwned).map((e) => e.maxPlayers)
                      )}
                    />
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {game.playTimeMin}m
                    </span>
                    <span>W {formatWeight(game.weight)}</span>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 pt-2 border-t border-border">
                  <span className="truncate text-[11px] text-fg-muted">
                    {voters.length > 0
                      ? voters.join(", ")
                      : lang === "ru"
                        ? "Пока нет голосов"
                        : "No votes yet"}
                  </span>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isOwner && game.ownerId === owner.id && (
                      <button
                        type="button"
                        disabled={togglingPickId === game.id}
                        onClick={() => handleToggleChosenGame(game.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer",
                          isFeatured
                            ? "bg-success/15 border border-success/40 text-success"
                            : "border border-border-strong bg-bg text-fg-muted hover:border-accent hover:text-accent"
                        )}
                      >
                        <Check className="h-3 w-3" strokeWidth={2} />
                        <span>
                          {isFeatured
                            ? lang === "ru"
                              ? "Выбрано"
                              : "Picked"
                            : lang === "ru"
                              ? "Выбрать"
                              : "Pick"}
                        </span>
                      </button>
                    )}
                    {isOwner && (
                      <Link
                        href={`/games/${game.slug}/score?u=${game.shelfOwnerUsername || owner.username}&night=${event.slug}`}
                        title={lang === "ru" ? "Записать счёт" : "Record Scores"}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-strong bg-bg px-2.5 py-1 text-xs font-medium text-fg-muted hover:border-accent hover:text-accent transition-colors"
                      >
                        <Calculator className="h-3 w-3" strokeWidth={1.75} />
                        <span>{lang === "ru" ? "Счёт" : "Score"}</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => handleVote(game.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors cursor-pointer shrink-0",
                        hasVoted
                          ? "bg-accent text-accent-fg"
                          : "border border-border-strong bg-bg text-fg hover:bg-surface-hover"
                      )}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span className="font-mono tabular-nums">{voteCount}</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <CommentsSection targetType="event" targetId={event.id} />

      {/* Guests can tap any box on the Game Night page to inspect rules & expansions without leaving! */}
      <GameDetailDrawer
        game={drawerGame}
        ownerUsername={drawerGame?.shelfOwnerUsername || owner.username}
        isOwner={false}
        onClose={() => setDrawerGame(null)}
      />
    </div>
  );
}
