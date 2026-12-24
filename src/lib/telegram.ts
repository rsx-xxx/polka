import crypto from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { events, eventVotes, games, rulebooks, users, type Game, type GameNightEvent } from "@/db/schema";
import { proxyCover } from "@/lib/covers";
import { clockEmoji, summarizeGatheringPoll, type PollSummary } from "@/lib/telegram-poll";
import { computeEffectivePlayers } from "@/lib/utils";

export interface TelegramAuthPayload {
  id: number | string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number | string;
  hash: string;
}

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

const MAX_AUTH_AGE_SEC = 3600; // 1 hour freshness window

export function getTelegramBotToken(): string | null {
  return (
    process.env.TELEGRAM_POLKA_AUTOBOT_API_KEY ||
    process.env.TELEGRAM_BOT_TOKEN ||
    process.env.TG_BOT_TOKEN ||
    null
  );
}

export function getTelegramBotUsername(): string {
  return (
    process.env.TG_BOT_USERNAME ||
    process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ||
    ""
  )
    .trim()
    .replace(/^@/, "");
}

export function buildMiniAppUrl(startParam: string, fallbackUrl: string): string {
  const bot = getTelegramBotUsername();
  if (bot && /^[A-Za-z0-9_-]{1,512}$/.test(startParam)) {
    return `https://t.me/${bot}?startapp=${startParam}`;
  }
  return fallbackUrl;
}

export function getAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function resolvePublicCoverUrl(coverUrl: string | null | undefined): string | null {
  if (!coverUrl) return null;
  const proxied = proxyCover(coverUrl);
  if (!proxied) return null;
  if (proxied.startsWith("https://") || proxied.startsWith("http://")) return proxied;
  if (proxied.startsWith("/")) return `${getAppBaseUrl()}${proxied}`;
  return null;
}

export function isTelegramPostUrl(url: string | null | undefined): boolean {
  return Boolean(url && /^https?:\/\/(t\.me|telegram\.me)\/[a-z0-9_]+\/\d+/i.test(url.trim()));
}

export function formatTelegramLinkLabel(url: string): string {
  const cleaned = url.trim().replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "").replace(/\/+$/, "");
  if (!cleaned) return "Telegram";
  return cleaned.includes("/") ? `t.me/${cleaned}` : `@${cleaned}`;
}

export function buildYouTubeRulesUrl(title: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${title} правила как играть`
  )}`;
}

export function formatEventDateTimeRu(d: Date | number | string): string {
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleString("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  });
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isSafeTelegramPhotoUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    if (
      host === "t.me" ||
      host.endsWith(".telegram.org") ||
      host.endsWith(".telesco.pe") ||
      host.endsWith(".cdn-telegram.org")
    ) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeTelegramUsername(raw: string | undefined, fallbackId: string): string {
  const clean = (raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 24);
  return clean.length >= 2 ? clean : `tg_${fallbackId}`;
}

export function verifyTelegramLoginHash(data: TelegramAuthPayload, botToken: string): boolean {
  const { hash, ...rest } = data;
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return false;

  const authDate = Number(data.auth_date);
  if (!Number.isFinite(authDate) || Math.abs(Date.now() / 1000 - authDate) > MAX_AUTH_AGE_SEC) {
    return false;
  }

  const checkString = Object.entries(rest)
    .filter(([, v]) => v !== undefined && v !== null && String(v).length > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secretKey = crypto.createHash("sha256").update(botToken).digest();
  const computed = crypto.createHmac("sha256", secretKey).update(checkString).digest();
  const provided = Buffer.from(hash, "hex");
  return computed.length === provided.length && crypto.timingSafeEqual(computed, provided);
}

export function verifyTelegramWebAppInitData(
  initData: string,
  botToken: string
): { user: TelegramWebAppUser; startParam?: string; authDate: number } | null {
  if (!initData || initData.length > 8192) return null;

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) return null;

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || Math.abs(Date.now() / 1000 - authDate) > MAX_AUTH_AGE_SEC) {
    return null;
  }

  const pairs: string[] = [];
  for (const [k, v] of params.entries()) {
    if (k === "hash") continue;
    pairs.push(`${k}=${v}`);
  }
  pairs.sort((a, b) => a.localeCompare(b));
  const dataCheckString = pairs.join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const computed = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest();
  const provided = Buffer.from(hash, "hex");
  if (computed.length !== provided.length || !crypto.timingSafeEqual(computed, provided)) {
    return null;
  }

  const userRaw = params.get("user");
  if (!userRaw) return null;
  try {
    const user = JSON.parse(userRaw) as TelegramWebAppUser;
    if (!user || typeof user.id !== "number") return null;
    return {
      user,
      startParam: params.get("start_param") || undefined,
      authDate,
    };
  } catch {
    return null;
  }
}

export function timingSafeSecretEqual(expected: string, actual: string | null): boolean {
  if (!actual) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(actual, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function tgApi<T = unknown>(
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; result?: T; description?: string }> {
  const token = getTelegramBotToken();
  if (!token) return { ok: false, description: "Missing bot token" };

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { ok: boolean; result?: T; description?: string };
    return data;
  } catch (err) {
    return { ok: false, description: err instanceof Error ? err.message : "Network error" };
  }
}

export interface PooledCandidateGame {
  game: Game;
  ownerUsername: string;
  effMin: number;
  effMax: number;
  votes: number;
  isBest: boolean;
  rulebookUrl: string | null;
}

function normTitle(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
}

/** Games in `keepIds` stay eligible until the player count exceeds their maximum with expansions. */
export function getPooledEligibleGames(
  event: GameNightEvent,
  keepIds: number[] = []
): {
  candidates: PooledCandidateGame[];
  pooledOwners: string[];
} {
  const tgIds = summarizeGatheringPoll(event).going.map((v) => v.id);
  const ownerIds = new Set<number>([event.ownerId]);

  if (tgIds.length > 0) {
    const linkedUsers = db
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.telegramId, tgIds))
      .all();
    for (const u of linkedUsers) ownerIds.add(u.id);
  }

  const ownerIdList = Array.from(ownerIds);
  const ownersRows = db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(inArray(users.id, ownerIdList))
    .all();
  const ownerNameById = new Map(ownersRows.map((u) => [u.id, u.username]));

  const allGames = db
    .select()
    .from(games)
    .where(inArray(games.ownerId, ownerIdList))
    .all();

  const expByParent = new Map<number, Game[]>();
  for (const g of allGames) {
    if (g.isExpansion && g.isOwned && g.parentGameId) {
      const list = expByParent.get(g.parentGameId) || [];
      list.push(g);
      expByParent.set(g.parentGameId, list);
    }
  }

  const votesRows = db
    .select({ gameId: eventVotes.gameId })
    .from(eventVotes)
    .where(eq(eventVotes.eventId, event.id))
    .all();
  const voteCounts = new Map<number, number>();
  for (const v of votesRows) {
    voteCounts.set(v.gameId, (voteCounts.get(v.gameId) || 0) + 1);
  }

  const baseGames = allGames.filter((g) => !g.isExpansion && g.isOwned);
  const baseIds = baseGames.map((g) => g.id);
  const rbs =
    baseIds.length > 0
      ? db.select().from(rulebooks).where(inArray(rulebooks.gameId, baseIds)).all()
      : [];
  const rbByGame = new Map<number, string>();
  for (const rb of rbs) {
    if (!rb.urlOrPath || /google\.com\/search/i.test(rb.urlOrPath)) continue;
    if (!rbByGame.has(rb.gameId) || rb.language === "ru") {
      rbByGame.set(rb.gameId, rb.urlOrPath);
    }
  }

  // Deduplicate across pooled shelves (prefer the kept copy, then the host's)
  baseGames.sort((a, b) => {
    const keptDiff = Number(keepIds.includes(b.id)) - Number(keepIds.includes(a.id));
    if (keptDiff !== 0) return keptDiff;
    const aHost = a.ownerId === event.ownerId ? 0 : 1;
    const bHost = b.ownerId === event.ownerId ? 0 : 1;
    return aHost - bHost;
  });

  const gameKey = (g: Game) => (g.bggId ? `bgg:${g.bggId}` : `t:${normTitle(g.titleEn)}`);

  // Pool expansions from every attendee's copy of a game, counting each expansion once
  const expsByGameKey = new Map<string, Map<string, Game>>();
  for (const g of baseGames) {
    const pooled = expsByGameKey.get(gameKey(g)) || new Map<string, Game>();
    for (const e of expByParent.get(g.id) || []) {
      if (!pooled.has(gameKey(e))) pooled.set(gameKey(e), e);
    }
    expsByGameKey.set(gameKey(g), pooled);
  }

  const seen = new Set<string>();
  const count = event.targetPlayers;
  const candidates: PooledCandidateGame[] = [];

  for (const g of baseGames) {
    const dedupeKey = gameKey(g);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const exps = Array.from(expsByGameKey.get(dedupeKey)?.values() || []);
    const { minP: effMin, maxP: effMax } = computeEffectivePlayers(g, exps);
    const fitsPlayers = count >= effMin && count <= effMax;
    const fitsTime = !event.maxDurationMin || g.minPlayTime <= event.maxDurationMin;
    const isFeatured = Boolean(event.gameId && g.id === event.gameId);

    const isKept = keepIds.includes(g.id) && count <= effMax;

    if (!isFeatured && !isKept && (!fitsPlayers || !fitsTime)) continue;

    candidates.push({
      game: g,
      ownerUsername: ownerNameById.get(g.ownerId) || "host",
      effMin,
      effMax,
      votes: voteCounts.get(g.id) || 0,
      isBest: (g.bestPlayers || []).includes(count),
      rulebookUrl: rbByGame.get(g.id) || null,
    });
  }

  candidates.sort((a, b) => {
    const aFeat = event.gameId && a.game.id === event.gameId ? 1 : 0;
    const bFeat = event.gameId && b.game.id === event.gameId ? 1 : 0;
    if (aFeat !== bFeat) return bFeat - aFeat;
    if (a.votes !== b.votes) return b.votes - a.votes;
    if (a.isBest !== b.isBest) return a.isBest ? -1 : 1;
    return (b.game.bggRating || 0) - (a.game.bggRating || 0);
  });

  const pooledOwners = ownersRows.map((o) => `@${o.username}`);
  return { candidates, pooledOwners };
}

function buildPollStatusLines(event: GameNightEvent): string[] {
  const { going, dateLabel, time } = summarizeGatheringPoll(event);
  if (going.length < 2) return ["⏳ <i>Ждём голоса в опросе</i>"];
  return [
    `👥 Количество игроков: <b>${going.length}</b>`,
    ...(dateLabel ? [`📅 Дата: <b>${dateLabel}</b>`] : []),
    ...(time ? [`${clockEmoji(Number(time.slice(0, 2)))} Время: <b>${time}</b>`] : []),
  ];
}

/** Status buttons for legacy polls, see events.telegramCardOnPoll. */
export function buildPollKeyboard(
  slug: string,
  isPrivateChat: boolean,
  summary?: PollSummary
): { inline_keyboard: Array<Array<Record<string, unknown>>> } {
  const nightUrl = `${getAppBaseUrl()}/night/${slug}`;
  const button = (text: string): Record<string, unknown> =>
    isPrivateChat
      ? { text, web_app: { url: nightUrl } }
      : { text, url: buildMiniAppUrl(`night_${slug}`, nightUrl) };

  const rows: Array<Array<Record<string, unknown>>> = [];
  if (summary && summary.going.length > 1) {
    rows.push([button(`👥 Количество игроков: ${summary.going.length}`)]);
    const when: Array<Record<string, unknown>> = [];
    if (summary.dateLabel) when.push(button(`📅 ${summary.dateLabel}`));
    if (summary.time) {
      when.push(button(`${clockEmoji(Number(summary.time.slice(0, 2)))} ${summary.time}`));
    }
    if (when.length > 0) rows.push(when);
  }
  rows.push([button("🎲 Polka")]);
  return { inline_keyboard: rows };
}

export function formatTelegramPlayers(minP: number, maxP: number): string {
  if (maxP <= 2) return "⚔️ Дуэль";
  return minP === maxP ? `👥 ${minP}P` : `👥 ${minP}–${maxP}P`;
}

export type AdminTimeRange = "a" | "s" | "m" | "l";

function matchesTimeRange(playTimeMin: number, range: AdminTimeRange): boolean {
  if (range === "s") return playTimeMin <= 30;
  if (range === "m") return playTimeMin > 30 && playTimeMin <= 90;
  if (range === "l") return playTimeMin > 90;
  return true;
}

export function buildGameNightCard(
  event: GameNightEvent,
  isPrivateChat = false
): {
  text: string;
  reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> };
} {
  const appUrl = getAppBaseUrl();
  const { pooledOwners } = getPooledEligibleGames(event);

  const lines: string[] = [`🎲 <b>${escapeHtml(event.title)}</b>`];
  if (event.telegramPollId) {
    lines.push(...buildPollStatusLines(event));
  } else {
    const whenStr = formatEventDateTimeRu(event.scheduledAt);
    const invited = (event.invitedPlayers || []).slice(0, 10).join(", ");
    if (whenStr) lines.push(`🗓 <b>${escapeHtml(whenStr)}</b>`);
    lines.push(`👥 <b>${event.targetPlayers}P</b>${invited ? ` · ${escapeHtml(invited)}` : ""}`);
  }

  if (pooledOwners.length > 1) {
    lines.push(`📚 Полки: ${escapeHtml(pooledOwners.join(" + "))}`);
  }

  const nightUrl = `${appUrl}/night/${event.slug}`;
  const openButton: Record<string, unknown> = isPrivateChat
    ? { text: "🎲 Polka", web_app: { url: nightUrl } }
    : { text: "🎲 Polka", url: buildMiniAppUrl(`night_${event.slug}`, nightUrl) };

  return {
    text: lines.join("\n"),
    reply_markup: { inline_keyboard: [[openButton]] },
  };
}

export function buildAdminGamePickerCard(event: GameNightEvent): {
  text: string;
  candidates: PooledCandidateGame[];
  reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> };
} {
  if (event.telegramPollId && summarizeGatheringPoll(event).going.length < 2) {
    return {
      text: [
        `🎲 <b>${escapeHtml(event.title)}</b>`,
        ...buildPollStatusLines(event),
        `🎯 <i>Игры для выбора появятся здесь, когда проголосуют хотя бы двое.</i>`,
      ].join("\n"),
      candidates: [],
      reply_markup: { inline_keyboard: [] },
    };
  }

  const { range, page, ids } = event.telegramAdminPicks ?? { range: "a" as const, page: 0, ids: [] };
  const { candidates, pooledOwners } = getPooledEligibleGames(event, ids);
  const selectedIds = ids.filter((id) => candidates.some((c) => c.game.id === id));
  const filtered = candidates
    .filter((c) => matchesTimeRange(c.game.playTimeMin, range))
    .sort((a, b) => {
      if (a.game.playTimeMin !== b.game.playTimeMin) {
        return a.game.playTimeMin - b.game.playTimeMin;
      }
      if (a.isBest !== b.isBest) return a.isBest ? -1 : 1;
      return (b.game.bggRating || 0) - (a.game.bggRating || 0);
    });

  const PAGE_SIZE = 6;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const start = safePage * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);
  const selSet = new Set(selectedIds);
  const encodeSel = (ids: number[]) => ids.slice(0, 8).join(",");
  const selCsv = encodeSel(selectedIds);

  const rangeLabel =
    range === "s" ? "⚡ ≤30м" : range === "m" ? "⏱ 31–90м" : range === "l" ? "🕰 >90м" : "Все";

  const lines: string[] = [
    `🎲 <b>${escapeHtml(event.title)}</b>`,
    ...(event.telegramPollId
      ? buildPollStatusLines(event)
      : [`👥 <b>${event.targetPlayers}P</b>`]),
    ...(pooledOwners.length > 1 ? [`📚 Полки: ${escapeHtml(pooledOwners.join(" + "))}`] : []),
    ``,
    `<b>Подходят на ${event.targetPlayers}P (${filtered.length}) · ${rangeLabel}${
      totalPages > 1 ? ` · стр. ${safePage + 1}/${totalPages}` : ""
    }:</b>`,
  ];

  if (pageItems.length > 0) {
    pageItems.forEach((c, idx) => {
      const num = start + idx + 1;
      const title = escapeHtml(c.game.titleEn || c.game.titleRu || "Untitled");
      const check = selSet.has(c.game.id) ? "✅ " : "";
      const best = c.isBest ? " 🏆" : "";
      const timeEmoji = c.game.playTimeMin <= 30 ? "⚡" : c.game.playTimeMin <= 90 ? "⏱" : "🕰";
      const weightEmoji = c.game.weight < 2.0 ? "🪶" : c.game.weight < 3.2 ? "⚖️" : "🧠";
      lines.push(
        `${num}. ${check}<b>${title}</b>${best} — ${formatTelegramPlayers(c.effMin, c.effMax)} · ${timeEmoji} ${c.game.playTimeMin}м · ${weightEmoji} ${c.game.weight.toFixed(1)}`
      );
    });
  } else {
    lines.push(`<i>В этом диапазоне времени подходящих игр нет.</i>`);
  }

  const rangeBtn = (r: AdminTimeRange, label: string) => ({
    text: range === r ? `• ${label} •` : label,
    callback_data: `admg:${event.id}:${r}:0:${selCsv}`,
  });

  const keyboard: Array<Array<Record<string, unknown>>> = [
    [
      rangeBtn("a", "Все"),
      rangeBtn("s", "⚡ ≤30м"),
      rangeBtn("m", "⏱ 31–90м"),
      rangeBtn("l", "🕰 >90м"),
    ],
  ];

  // Named buttons: bare numbers read as player counts
  const gameButtons = pageItems.map((c, idx) => {
    const isSel = selSet.has(c.game.id);
    const nextIds = isSel
      ? selectedIds.filter((id) => id !== c.game.id)
      : [...selectedIds, c.game.id].slice(0, 8);
    const name = c.game.titleEn || c.game.titleRu || "Untitled";
    return {
      text: `${isSel ? "✅" : `${start + idx + 1}.`} ${name.length > 24 ? `${name.slice(0, 23)}…` : name}`,
      callback_data: `admg:${event.id}:${range}:${safePage}:${encodeSel(nextIds)}`,
    };
  });
  for (let i = 0; i < gameButtons.length; i += 2) keyboard.push(gameButtons.slice(i, i + 2));

  if (totalPages > 1) {
    const navRow: Array<Record<string, unknown>> = [];
    if (safePage > 0) {
      navRow.push({
        text: "◀️",
        callback_data: `admg:${event.id}:${range}:${safePage - 1}:${selCsv}`,
      });
    }
    navRow.push({
      text: `${safePage + 1}/${totalPages}`,
      callback_data: `admg:${event.id}:${range}:${safePage}:${selCsv}`,
    });
    if (safePage < totalPages - 1) {
      navRow.push({
        text: "▶️",
        callback_data: `admg:${event.id}:${range}:${safePage + 1}:${selCsv}`,
      });
    }
    keyboard.push(navRow);
  }

  if (candidates.length >= 2 && event.telegramChatId) {
    keyboard.push([
      {
        text:
          selectedIds.length >= 2
            ? `📊 Отправить опрос в чат (${selectedIds.length})`
            : `📊 Отправить опрос в чат (топ-6)`,
        callback_data: `admpoll:${event.id}:${selCsv}`,
      },
    ]);
  }

  return {
    text: lines.join("\n"),
    candidates,
    reply_markup: { inline_keyboard: keyboard },
  };
}

function resolveAdminTelegramId(event: GameNightEvent): string | null {
  const owner = db
    .select({ telegramId: users.telegramId })
    .from(users)
    .where(eq(users.id, event.ownerId))
    .get();
  if (owner?.telegramId) return owner.telegramId;
  const admin = db
    .select({ telegramId: users.telegramId })
    .from(users)
    .where(eq(users.isAdmin, true))
    .get();
  return admin?.telegramId || null;
}

export async function syncAdminGamePickerDm(event: GameNightEvent): Promise<boolean> {
  const adminChatId = resolveAdminTelegramId(event);
  if (!adminChatId) return false;
  const card = buildAdminGamePickerCard(event);
  if (event.telegramAdminDmMessageId) {
    await tgApi("editMessageText", {
      chat_id: adminChatId,
      message_id: event.telegramAdminDmMessageId,
      text: card.text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: card.reply_markup,
    });
    return true;
  }
  const sent = await tgApi<{ message_id: number }>("sendMessage", {
    chat_id: adminChatId,
    text: card.text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: card.reply_markup,
  });
  if (sent.ok && sent.result?.message_id) {
    db.update(events)
      .set({ telegramAdminDmMessageId: sent.result.message_id })
      .where(eq(events.id, event.id))
      .run();
  }
  return sent.ok;
}

export async function syncTelegramCardMessage(event: GameNightEvent): Promise<void> {
  if (!event.telegramChatId || !event.telegramMessageId) return;
  const isPrivate = !event.telegramChatId.startsWith("-");
  if (event.telegramCardOnPoll) {
    await tgApi("editMessageReplyMarkup", {
      chat_id: event.telegramChatId,
      message_id: event.telegramMessageId,
      reply_markup: buildPollKeyboard(event.slug, isPrivate, summarizeGatheringPoll(event)),
    });
    return;
  }
  const card = buildGameNightCard(event, isPrivate);
  await tgApi("editMessageText", {
    chat_id: event.telegramChatId,
    message_id: event.telegramMessageId,
    text: card.text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: card.reply_markup,
  });
}

export function buildMainMenuCard(isPrivateChat: boolean): {
  text: string;
  reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> };
} {
  const appUrl = getAppBaseUrl();
  const openBtn: Record<string, unknown> = isPrivateChat
    ? { text: "🎲 Polka", web_app: { url: appUrl } }
    : { text: "🎲 Polka", url: appUrl };

  return {
    text: [
      `<b>🎲 Polka — полка настолок и игротеки</b>`,
      ``,
      `Создайте обычный опрос в чате — бот сам подхватит его, посчитает участников и подберёт игры.`,
      `Или выберите действие кнопкой ниже:`,
    ].join("\n"),
    reply_markup: {
      inline_keyboard: [
        [openBtn],
        [
          { text: "📅 Ближайшая игротека", callback_data: "menu:tonight" },
          { text: "🎯 Подобрать игру", callback_data: "menu:pick" },
        ],
        [
          { text: "📊 Быстрый опрос", callback_data: "menu:poll" },
          {
            text: "🔎 Поиск игры",
            switch_inline_query_current_chat: "",
          },
        ],
        [{ text: "📱 Android-приложение (QR)", callback_data: "menu:app" }],
      ],
    },
  };
}
