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
import type { PublicUser } from "@/lib/auth";
import type { ShelfGameDTO } from "@/lib/queries";
import type { GameNightEvent } from "@/db/schema";
import { cn, formatPlayers, formatWeight } from "@/lib/utils";
import { buildTelegramShareUrl, formatGameNightSnippet } from "@/lib/telegram-share";
import { GameDetailDrawer } from "./game-drawer";

interface VoteRow {
  id: number;
  gameId: number;
  guestName: string;
  guestToken: string;
}

interface RsvpRow {
  id: number;
  guestName: string;
  guestToken: string;
  status: "going" | "maybe";
}

export function GameNightPoll({
  event,
  owner,
  isOwner = false,
  games,
  initialRsvps,
  initialVotes,
}: {
  event: GameNightEvent;
  owner: PublicUser;
  isOwner?: boolean;
  games: ShelfGameDTO[];
  initialRsvps: RsvpRow[];
  initialVotes: VoteRow[];
}) {
  const { lang, t, pick } = useUI();
  const [guestName, setGuestName] = useState("");
  const [guestToken, setGuestToken] = useState("");
  const [rsvps, setRsvps] = useState<RsvpRow[]>(initialRsvps);
  const [votes, setVotes] = useState<VoteRow[]>(initialVotes);
  const [copiedLink, setCopiedLink] = useState(false);
  const [drawerGame, setDrawerGame] = useState<ShelfGameDTO | null>(null);

  useEffect(() => {
    let tok = window.localStorage.getItem("polka_guest_token");
    if (!tok) {
      tok = `guest-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      window.localStorage.setItem("polka_guest_token", tok);
    }
    setGuestToken(tok);

    const savedName = window.localStorage.getItem("polka_guest_name");
    if (savedName) setGuestName(savedName);
  }, []);

  const featuredGame = useMemo(
    () => (event.gameId ? games.find((g) => g.id === event.gameId) || null : null),
    [games, event.gameId]
  );

  const eligibleGames = useMemo(() => {
    const count = event.targetPlayers;
    return games
      .filter((g) => {
        if (event.gameId && g.id === event.gameId) return true;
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
          hasVoted: Boolean(
            guestToken && gameVotes.some((v) => v.guestToken === guestToken)
          ),
          isFeatured: Boolean(event.gameId && g.id === event.gameId),
        };
      })
      .sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return b.voteCount - a.voteCount;
      });
  }, [games, event, votes, guestToken]);

  const handleVote = async (gameId: number) => {
    const cleanName = guestName.trim();
    if (!cleanName) {
      const el = document.getElementById("guest-name-input");
      el?.focus();
      return;
    }
    window.localStorage.setItem("polka_guest_name", cleanName);

    const res = await fetch(`/api/events/${event.slug}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guestName: cleanName,
        guestToken,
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
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-accent">
              @{owner.username} · Game Night
            </span>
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

          <div className="flex items-center gap-2 shrink-0">
            {isOwner && featuredGame && (
              <Link
                href={`/games/${featuredGame.slug}/score?u=${owner.username}&night=${event.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 transition-opacity"
              >
                <Calculator className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{lang === "ru" ? "Записать счёт" : "Record Scores"}</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                const snippet = formatGameNightSnippet(
                  event,
                  featuredGame || null,
                  window.location.origin,
                  lang
                );
                navigator.clipboard.writeText(snippet);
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

        {/* Zero-login Guest Name Bar + RSVP Roster */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex items-center gap-2">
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
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-fg-subtle mr-1">
              {lang === "ru" ? "За столом:" : "At the table:"}
            </span>
            {rsvps.map((r) => (
              <span
                key={r.id}
                className="rounded-md border border-border bg-bg px-2 py-0.5 text-xs text-fg"
              >
                {r.guestName}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Filtered Candidate Boxes for Group Size */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {eligibleGames.map(({ game, voteCount, voters, hasVoted }) => {
          const isBest = game.bestPlayers.includes(event.targetPlayers);
          return (
            <motion.div
              key={game.id}
              layout
              className={cn(
                "flex gap-3.5 rounded-xl border p-3.5 transition-colors",
                hasVoted
                  ? "border-accent bg-surface"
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
                      {pick(game.titleEn, game.titleRu)}
                    </button>
                    {isBest && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-accent-muted px-1.5 py-0.5 font-mono text-[10px] text-accent shrink-0">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        {t("bestAt")} {event.targetPlayers}
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-2.5 font-mono text-[11px] text-fg-subtle tabular-nums">
                    <span>
                      {formatPlayers(
                        game.minPlayers,
                        Math.max(
                          game.maxPlayers,
                          ...game.expansions.filter((e) => e.isOwned).map((e) => e.maxPlayers)
                        )
                      )}
                      P
                    </span>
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
                    {isOwner && (
                      <Link
                        href={`/games/${game.slug}/score?u=${owner.username}&night=${event.slug}`}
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
                      <ThumbsUp className="h-3 w-3" strokeWidth={1.75} />
                      <span>{hasVoted ? t("voted") : t("vote")}</span>
                      <span className="font-mono tabular-nums">({voteCount})</span>
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Guests can tap any box on the Game Night page to inspect rules & expansions without leaving! */}
      <GameDetailDrawer
        game={drawerGame}
        ownerUsername={owner.username}
        isOwner={false}
        onClose={() => setDrawerGame(null)}
      />
    </div>
  );
}
