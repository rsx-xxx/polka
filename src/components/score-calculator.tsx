"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Trophy,
  Check,
  Save,
  PlusCircle,
} from "lucide-react";
import { useUI } from "@/lib/i18n";
import { expansionTitle } from "@/lib/materials";
import type { ShelfGameDTO } from "@/lib/queries";
import type { Player } from "@/db/schema";
import { SCORE_TEMPLATES, computePlayerTotal } from "@/lib/score-templates";
import { displayGameTitle, cn } from "@/lib/utils";

interface PlayerColumnState {
  id: string;
  name: string;
  role: string;
  values: Record<string, number | boolean>;
  rounds: number[];
}

interface InitialPlayProp {
  id: number;
  playedAt: string;
  durationMin: number | null;
  expansionsUsed: string[];
  notes: string | null;
  results: Array<{
    playerName: string;
    score: number;
    isWinner: boolean;
    roleOrFaction: string;
    scoreBreakdown: Record<string, number | string | boolean>;
  }>;
}

interface NightPrefillProp {
  players: string[];
  playedAt: string;
  durationMin: number;
  notes: string;
}

interface FriendMentionOption {
  username: string;
  avatarUrl: string | null;
  avatarColor: string;
}

export function ScoreCalculator({
  game,
  ownerUsername,
  canSaveToLog,
  roster,
  friends = [],
  initialPlay = null,
  nightPrefill = null,
}: {
  game: ShelfGameDTO;
  ownerUsername: string;
  canSaveToLog: boolean;
  roster: Player[];
  friends?: FriendMentionOption[];
  initialPlay?: InitialPlayProp | null;
  nightPrefill?: NightPrefillProp | null;
}) {
  const { lang, t, pick } = useUI();
  const router = useRouter();

  const template =
    (game.scoreTemplateKey && SCORE_TEMPLATES[game.scoreTemplateKey]) || null;

  const [playersState, setPlayersState] = useState<PlayerColumnState[]>(() => {
    if (initialPlay && initialPlay.results.length > 0) {
      return initialPlay.results.map((r, idx) => {
        const bd = r.scoreBreakdown || {};
        const roundKeys = Object.keys(bd)
          .filter((k) => /^round_\d+$/.test(k))
          .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
        const rounds =
          roundKeys.length > 0
            ? roundKeys.map((k) => Number(bd[k]) || 0)
            : [r.score];
        const values: Record<string, number | boolean> = {};
        if (template) {
          for (const [k, v] of Object.entries(bd)) {
            if (typeof v === "number" || typeof v === "boolean") values[k] = v;
          }
        }
        return {
          id: `p-${idx}`,
          name: r.playerName,
          role: r.roleOrFaction || "",
          values,
          rounds,
        };
      });
    }
    const initialNames =
      nightPrefill && nightPrefill.players.length > 0
        ? nightPrefill.players
        : roster.length >= 2
          ? roster.slice(0, Math.min(4, game.maxPlayers)).map((r) => r.name)
          : ["Player 1", "Player 2", "Player 3"];
    return initialNames.map((name, idx) => ({
      id: `p-${idx}`,
      name,
      role: template?.roleOptions?.[idx % (template?.roleOptions?.length || 1)] || "",
      values: {},
      rounds: [0],
    }));
  });

  const [roundCount, setRoundCount] = useState(() => {
    if (initialPlay && initialPlay.results.length > 0) {
      const maxR = Math.max(
        1,
        ...initialPlay.results.map(
          (r) =>
            Object.keys(r.scoreBreakdown || {}).filter((k) => /^round_\d+$/.test(k))
              .length
        )
      );
      return maxR;
    }
    return 1;
  });
  const [selectedExpansions, setSelectedExpansions] = useState<string[]>(() =>
    initialPlay
      ? initialPlay.expansionsUsed
      : game.expansions.filter((e) => e.isOwned).map((e) => e.titleEn)
  );
  const [durationMin, setDurationMin] = useState<number>(
    initialPlay?.durationMin ?? nightPrefill?.durationMin ?? game.playTimeMin ?? 60
  );
  const [playedAtIso] = useState<string | undefined>(
    initialPlay?.playedAt ?? nightPrefill?.playedAt
  );
  const [notes, setNotes] = useState(
    initialPlay?.notes ?? nightPrefill?.notes ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeMentionId, setActiveMentionId] = useState<string | null>(null);

  const ownedExpansions = useMemo(
    () => game.expansions.filter((e) => e.isOwned),
    [game.expansions]
  );

  const computedRows = useMemo(() => {
    const totals = playersState.map((p) => ({
      ...p,
      total: computePlayerTotal(template, p.values, p.rounds),
      dominanceWin:
        template?.winCondition === "root-dominance" && Boolean(p.values.dominance),
    }));

    const anyDom = totals.some((t) => t.dominanceWin);
    const maxScore = Math.max(...totals.map((t) => t.total), 0);

    return totals.map((row) => ({
      ...row,
      isWinner: anyDom ? row.dominanceWin : row.total === maxScore && totals.length > 0,
    }));
  }, [playersState, template]);

  const addPlayerColumn = () => {
    const nextIdx = playersState.length;
    setPlayersState((prev) => [
      ...prev,
      {
        id: `p-${Date.now()}`,
        name: roster[nextIdx]?.name || `Player ${nextIdx + 1}`,
        role: template?.roleOptions?.[nextIdx % (template?.roleOptions?.length || 1)] || "",
        values: {},
        rounds: Array.from({ length: roundCount }, () => 0),
      },
    ]);
  };

  const removePlayerColumn = (id: string) => {
    if (playersState.length <= 1) return;
    setPlayersState((prev) => prev.filter((p) => p.id !== id));
  };

  const addRound = () => {
    setRoundCount((c) => c + 1);
    setPlayersState((prev) =>
      prev.map((p) => ({ ...p, rounds: [...p.rounds, 0] }))
    );
  };

  const removeRound = (roundIndex: number) => {
    if (roundCount <= 1) return;
    setRoundCount((c) => Math.max(1, c - 1));
    setPlayersState((prev) =>
      prev.map((p) => ({
        ...p,
        rounds: p.rounds.filter((_, idx) => idx !== roundIndex),
      }))
    );
  };

  const handleSaveSession = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const endpoint = initialPlay ? `/api/plays/${initialPlay.id}` : "/api/plays";
      const method = initialPlay ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: game.id,
          playedAt: playedAtIso,
          durationMin,
          expansionsUsed: selectedExpansions,
          notes,
          results: computedRows.map((row) => ({
            playerName: row.name.trim() || "Guest",
            score: row.total,
            isWinner: row.isWinner,
            roleOrFaction: row.role || undefined,
            scoreBreakdown: template
              ? row.values
              : Object.fromEntries(row.rounds.map((v, i) => [`round_${i + 1}`, v])),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not save play");
        return;
      }
      setSavedOk(true);
      setTimeout(() => {
        router.push(`/u/${ownerUsername}`);
        router.refresh();
      }, 700);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/u/${ownerUsername}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          </Link>
          <div>
            <h1 className="text-lg font-semibold text-fg">
              {displayGameTitle(game.titleEn, game.titleRu)} · {t("scoreCalculator")}
            </h1>
            <p className="font-mono text-xs text-fg-subtle">
              {template
                ? lang === "ru"
                  ? template.nameRu
                  : template.nameEn
                : lang === "ru"
                  ? "Универсальный подсчёт по раундам"
                  : "Universal Round-by-Round Score Sheet"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={addPlayerColumn}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-accent" />
          <span>{t("addPlayer")}</span>
        </button>
      </div>

      {/* Optional Expansion Pills Used in Session */}
      {ownedExpansions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-fg-subtle">
            {lang === "ru" ? "Дополнения в партии:" : "Expansions in play:"}
          </span>
          {ownedExpansions.map((exp) => {
            const label = expansionTitle(exp, game);
            const on = selectedExpansions.includes(exp.titleEn);
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() =>
                  setSelectedExpansions((prev) =>
                    prev.includes(exp.titleEn)
                      ? prev.filter((x) => x !== exp.titleEn)
                      : [...prev, exp.titleEn]
                  )
                }
                className={cn(
                  "rounded-lg border px-2.5 py-1 text-xs cursor-pointer",
                  on
                    ? "border-accent bg-accent-muted text-accent"
                    : "border-border bg-surface text-fg-muted"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Responsive Mobile-First Score Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {computedRows.map((p) => (
          <div
            key={p.id}
            className={cn(
              "flex flex-col justify-between rounded-xl border p-4 space-y-4 transition-colors",
              p.isWinner
                ? "border-accent bg-surface shadow-lg"
                : "border-border bg-surface"
            )}
          >
            <div className="space-y-3">
              {/* Player Name (@-mention friends) + Remove */}
              <div className="relative flex items-center justify-between gap-2">
                <div className="relative w-full">
                  <input
                    list="roster-names"
                    value={p.name}
                    placeholder={lang === "ru" ? "@игрок или имя" : "@username or name"}
                    onFocus={() => setActiveMentionId(p.id)}
                    onBlur={() => setTimeout(() => setActiveMentionId((cur) => (cur === p.id ? null : cur)), 140)}
                    onChange={(e) => {
                      setPlayersState((prev) =>
                        prev.map((x) =>
                          x.id === p.id ? { ...x, name: e.target.value } : x
                        )
                      );
                      setActiveMentionId(p.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setActiveMentionId(null);
                      if (e.key === "Enter" && p.name.trim().startsWith("@")) {
                        const q = p.name.trim().slice(1).toLowerCase();
                        const match = friends.find((f) =>
                          f.username.toLowerCase().includes(q)
                        );
                        if (match) {
                          e.preventDefault();
                          setPlayersState((prev) =>
                            prev.map((x) =>
                              x.id === p.id ? { ...x, name: `@${match.username}` } : x
                            )
                          );
                          setActiveMentionId(null);
                        }
                      }
                    }}
                    className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm font-semibold text-fg outline-none focus:border-accent"
                  />
                  {activeMentionId === p.id &&
                    p.name.trim().startsWith("@") &&
                    friends.length > 0 && (() => {
                      const q = p.name.trim().slice(1).toLowerCase();
                      const matches = friends.filter((f) =>
                        f.username.toLowerCase().includes(q)
                      );
                      if (matches.length === 0) return null;
                      return (
                        <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-lg border border-border-strong bg-surface p-1 shadow-xl">
                          {matches.map((f) => (
                            <button
                              key={f.username}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setPlayersState((prev) =>
                                  prev.map((x) =>
                                    x.id === p.id ? { ...x, name: `@${f.username}` } : x
                                  )
                                );
                                setActiveMentionId(null);
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-fg hover:bg-surface-hover cursor-pointer"
                            >
                              {f.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={f.avatarUrl}
                                  alt={`@${f.username}`}
                                  className="h-4 w-4 rounded-full object-cover shrink-0 border border-border"
                                />
                              ) : (
                                <span
                                  className="h-4 w-4 rounded-full shrink-0 inline-flex items-center justify-center text-[9px] font-semibold text-black/80"
                                  style={{ backgroundColor: f.avatarColor }}
                                >
                                  {f.username.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                              <span className="font-mono truncate">@{f.username}</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                </div>
                {playersState.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePlayerColumn(p.id)}
                    className="text-fg-subtle hover:text-danger cursor-pointer p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>

              {/* Faction / Role Selector */}
              {template ? (
                <div>
                  <label className="block text-[11px] text-fg-subtle mb-1">
                    {lang === "ru" ? template.roleLabelRu : template.roleLabelEn}
                  </label>
                  {template.roleOptions ? (
                    <select
                      value={p.role}
                      onChange={(e) =>
                        setPlayersState((prev) =>
                          prev.map((x) =>
                            x.id === p.id ? { ...x, role: e.target.value } : x
                          )
                        )
                      }
                      className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none"
                    >
                      <option value="">—</option>
                      {template.roleOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={p.role}
                      onChange={(e) =>
                        setPlayersState((prev) =>
                          prev.map((x) =>
                            x.id === p.id ? { ...x, role: e.target.value } : x
                          )
                        )
                      }
                      className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-xs text-fg outline-none"
                    />
                  )}
                </div>
              ) : (
                <input
                  value={p.role}
                  onChange={(e) =>
                    setPlayersState((prev) =>
                      prev.map((x) =>
                        x.id === p.id ? { ...x, role: e.target.value } : x
                      )
                    )
                  }
                  placeholder={lang === "ru" ? "Фракция / роль (опц.)" : "Faction / role (opt.)"}
                  className="w-full rounded-lg border border-border bg-bg px-2.5 py-1 text-xs text-fg-muted outline-none"
                />
              )}

              {/* Modular Fields OR Generic Rounds */}
              <div className="space-y-2 pt-1 border-t border-border">
                {template
                  ? template.fields.map((field) => (
                      <div
                        key={field.key}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="text-xs text-fg-muted">
                          {lang === "ru" ? field.labelRu : field.labelEn}
                        </span>
                        {field.type === "boolean" ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPlayersState((prev) =>
                                prev.map((x) =>
                                  x.id === p.id
                                    ? {
                                        ...x,
                                        values: {
                                          ...x.values,
                                          [field.key]: !x.values[field.key],
                                        },
                                      }
                                    : x
                                )
                              )
                            }
                            className={cn(
                              "h-7 px-2.5 rounded-lg border font-mono text-xs cursor-pointer",
                              p.values[field.key]
                                ? "border-accent bg-accent text-accent-fg font-semibold"
                                : "border-border bg-bg text-fg-subtle"
                            )}
                          >
                            {p.values[field.key] ? "YES" : "NO"}
                          </button>
                        ) : (
                          <input
                            type="number"
                            inputMode="numeric"
                            value={
                              p.values[field.key] === undefined
                                ? ""
                                : Number(p.values[field.key])
                            }
                            placeholder="0"
                            onChange={(e) =>
                              setPlayersState((prev) =>
                                prev.map((x) =>
                                  x.id === p.id
                                    ? {
                                        ...x,
                                        values: {
                                          ...x.values,
                                          [field.key]: Number(e.target.value),
                                        },
                                      }
                                    : x
                                )
                              )
                            }
                            className="w-20 rounded-lg border border-border bg-bg px-2.5 py-1 text-right font-mono text-xs text-fg outline-none focus:border-accent tabular-nums"
                          />
                        )}
                      </div>
                    ))
                  : p.rounds.map((rVal, rIdx) => (
                      <div
                        key={rIdx}
                        className="flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-fg-muted">
                            {t("round")} {rIdx + 1}
                          </span>
                          {roundCount > 1 && (
                            <button
                              type="button"
                              onClick={() => removeRound(rIdx)}
                              title={lang === "ru" ? "Удалить раунд" : "Delete round"}
                              className="text-fg-subtle hover:text-danger transition-colors cursor-pointer p-0.5"
                            >
                              <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={rVal || ""}
                          placeholder="0"
                          onChange={(e) =>
                            setPlayersState((prev) =>
                              prev.map((x) => {
                                if (x.id !== p.id) return x;
                                const copy = [...x.rounds];
                                copy[rIdx] = Number(e.target.value);
                                return { ...x, rounds: copy };
                              })
                            )
                          }
                          className="w-20 rounded-lg border border-border bg-bg px-2.5 py-1 text-right font-mono text-xs text-fg outline-none focus:border-accent tabular-nums"
                        />
                      </div>
                    ))}
              </div>
            </div>

            {/* Live Calculated Total Footer */}
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted">
                {p.isWinner && <Trophy className="h-3.5 w-3.5 text-accent" />}
                <span>{p.isWinner ? t("winner") : t("total")}</span>
              </span>
              <span className="font-mono text-xl font-bold text-fg tabular-nums">
                {p.dominanceWin ? "DOM" : p.total}
              </span>
            </div>
          </div>
        ))}
      </div>

      <datalist id="roster-names">
        {roster.map((r) => (
          <option key={r.id} value={r.name} />
        ))}
      </datalist>

      {!template && (
        <div>
          <button
            type="button"
            onClick={addRound}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-fg-muted hover:text-fg cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5 text-accent" />
            <span>+ {t("round")}</span>
          </button>
        </div>
      )}

      {/* Commit Session to Play Log */}
      <div className="rounded-xl border border-border-strong bg-surface p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] text-fg-subtle mb-1">
              {t("durationMin")}
            </label>
            <input
              type="number"
              min={5}
              max={900}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs text-fg outline-none tabular-nums"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] text-fg-subtle mb-1">
              {t("sessionNotes")}
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                lang === "ru"
                  ? "Хайлайты партии, карта, особые правила..."
                  : "Memorable plays, map, variant..."
              }
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg outline-none"
            />
          </div>
        </div>

        {errorMsg && <p className="text-xs text-danger">{errorMsg}</p>}

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="text-xs text-fg-subtle">
            {canSaveToLog
              ? lang === "ru"
                ? `Сохранится в журнал @${ownerUsername}`
                : `Commits directly to @${ownerUsername}'s play log`
              : lang === "ru"
                ? "Калькулятор доступен гостям бесплатно; войдите владельцем полки для записи в историю."
                : "Calculator works freely for all guests; sign in as shelf owner to commit to history."}
          </span>

          {canSaveToLog && (
            <button
              type="button"
              disabled={saving || savedOk}
              onClick={handleSaveSession}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-60"
            >
              {savedOk ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>{t("savedPlayToast")}</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" strokeWidth={1.75} />
                  <span>{t("savePlay")}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
