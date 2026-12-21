import type { GameNightEvent } from "@/db/schema";
import type { ShelfGameDTO } from "@/lib/queries";
import { formatPlayers, formatWeight, weightLabel } from "@/lib/utils";

function fmtTime(d: Date, lang: "en" | "ru"): string {
  return d.toLocaleTimeString(lang === "ru" ? "ru-RU" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function fmtDate(d: Date, lang: "en" | "ru"): string {
  return d.toLocaleDateString(lang === "ru" ? "ru-RU" : "en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatGameSnippet(
  game: ShelfGameDTO,
  ownerUsername: string,
  origin: string,
  lang: "en" | "ru"
): string {
  const title =
    lang === "ru" && game.titleRu && game.titleRu !== game.titleEn
      ? `${game.titleRu} (${game.titleEn})`
      : game.titleEn;
  const players = formatPlayers(game.minPlayers, game.maxPlayers);
  const time = `${game.playTimeMin} ${lang === "ru" ? "мин" : "min"}`;
  const weight =
    game.weight > 0
      ? ` · ⚖️ ${formatWeight(game.weight)} (${weightLabel(game.weight, lang)})`
      : "";
  const url = `${origin}/u/${ownerUsername}?game=${encodeURIComponent(game.slug)}`;

  return [`🎲 ${title}`, `👥 ${players} · ⏱ ${time}${weight}`, `🔗 ${url}`].join("\n");
}

export function formatGameNightSnippet(
  ev: GameNightEvent,
  linkedGame: ShelfGameDTO | null,
  origin: string,
  lang: "en" | "ru"
): string {
  const start = new Date(ev.scheduledAt);
  const end = ev.endsAt
    ? new Date(ev.endsAt)
    : ev.maxDurationMin
      ? new Date(start.getTime() + ev.maxDurationMin * 60_000)
      : null;

  const timeRange = end
    ? `${fmtTime(start, lang)}–${fmtTime(end, lang)}`
    : fmtTime(start, lang);
  const dateStr = fmtDate(start, lang);
  const gameName = linkedGame
    ? lang === "ru" && linkedGame.titleRu
      ? linkedGame.titleRu
      : linkedGame.titleEn
    : null;

  const playersList =
    Array.isArray(ev.invitedPlayers) && ev.invitedPlayers.length > 0
      ? ev.invitedPlayers.join(", ")
      : null;

  const lines = [
    `📅 ${ev.title}`,
    `🕒 ${dateStr}, ${timeRange}${ev.maxDurationMin ? ` (${ev.maxDurationMin} ${lang === "ru" ? "мин" : "min"})` : ""}`,
    gameName ? `🎲 ${gameName}` : null,
    playersList
      ? `👥 ${playersList} (${ev.targetPlayers}P)`
      : `👥 ${ev.targetPlayers}P`,
    ev.location ? `📍 ${ev.location}` : null,
    ev.notes ? `💬 ${ev.notes}` : null,
    `🔗 ${origin}/night/${ev.slug}`,
  ].filter(Boolean);

  return lines.join("\n");
}

export function formatScheduleSnippet(
  eventsList: GameNightEvent[],
  gamesById: Map<number, ShelfGameDTO>,
  ownerUsername: string,
  origin: string,
  lang: "en" | "ru"
): string {
  const sorted = [...eventsList].sort(
    (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
  );

  const header =
    lang === "ru"
      ? `📅 Расписание игротек — @${ownerUsername}`
      : `📅 Game Night Schedule — @${ownerUsername}`;

  const blocks = sorted.map((ev, idx) => {
    const start = new Date(ev.scheduledAt);
    const end = ev.endsAt
      ? new Date(ev.endsAt)
      : ev.maxDurationMin
        ? new Date(start.getTime() + ev.maxDurationMin * 60_000)
        : null;
    const timeRange = end
      ? `${fmtTime(start, lang)}–${fmtTime(end, lang)}`
      : fmtTime(start, lang);
    const dateStr = fmtDate(start, lang);
    const linked = ev.gameId ? gamesById.get(ev.gameId) || null : null;
    const gameLabel = linked
      ? lang === "ru" && linked.titleRu
        ? linked.titleRu
        : linked.titleEn
      : null;
    const titleLine =
      gameLabel && !ev.title.toLowerCase().includes(gameLabel.toLowerCase())
        ? `${ev.title} — ${gameLabel}`
        : ev.title;
    const dur = ev.maxDurationMin
      ? ` (${ev.maxDurationMin} ${lang === "ru" ? "мин" : "min"})`
      : "";
    const playersList =
      Array.isArray(ev.invitedPlayers) && ev.invitedPlayers.length > 0
        ? ev.invitedPlayers.join(", ")
        : null;

    return [
      `${idx + 1}. ${dateStr}, ${timeRange} · ${titleLine}${dur}`,
      `   👥 ${playersList ? `${playersList} (${ev.targetPlayers}P)` : `${ev.targetPlayers}P`}${ev.location ? ` · 📍 ${ev.location}` : ""}`,
      `   🔗 ${origin}/night/${ev.slug}`,
    ].join("\n");
  });

  return [header, "", ...blocks].join("\n\n").replace(/\n\n\n+/g, "\n\n");
}

export function buildTelegramShareUrl(text: string, url?: string): string {
  const params = new URLSearchParams();
  if (url) params.set("url", url);
  params.set("text", text);
  return `https://t.me/share/url?${params.toString()}`;
}
