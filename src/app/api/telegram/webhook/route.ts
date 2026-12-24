import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, like } from "drizzle-orm";
import { db } from "@/db";
import { eventRsvps, events, eventVotes, games, rulebooks, users, type Game } from "@/db/schema";
import { computeEffectivePlayers, slugify, sanitizeEnRuText } from "@/lib/utils";
import { createMobileConnectToken } from "@/lib/mobile-connect";
import { searchGamesCombined } from "@/lib/importers";
import {
  handSeatedNames,
  saveTelegramContact,
  seatPlayers,
  slugFromStartParam,
  telegramSeat,
} from "@/lib/night-players";
import {
  buildAdminGamePickerCard,
  buildGameNightCard,
  buildMiniAppUrl,
  buildMainMenuCard,
  buildYouTubeRulesUrl,
  escapeHtml,
  formatTelegramLinkLabel,
  formatTelegramPlayers,
  getAppBaseUrl,
  getPooledEligibleGames,
  getTelegramBotToken,
  getTelegramBotUsername,
  isTelegramPostUrl,
  resolvePublicCoverUrl,
  syncAdminGamePickerDm,
  syncTelegramCardMessage,
  tgApi,
  timingSafeSecretEqual,
  type AdminTimeRange,
} from "@/lib/telegram";
import {
  MAX_POLL_DAYS,
  POLL_HOURS,
  buildDayTimePollOptions,
  clockEmoji,
  formatDayPollQuestion,
  formatPollDays,
  hoursInRange,
  maxPollHours,
  moscowDateTime,
  parseHourRange,
  parseSelectedDayOffsets,
  pollDayFromOffset,
  resolveScheduledAt,
  summarizeGatheringPoll,
  type HourRange,
} from "@/lib/telegram-poll";

interface TgUser {
  id: number;
  is_bot?: boolean;
  username?: string;
  first_name?: string;
  last_name?: string;
}

interface TgPollOption {
  text: string;
  voter_count: number;
}

interface TgPoll {
  id: string;
  question: string;
  options: TgPollOption[];
  is_anonymous?: boolean;
}

interface TgPollAnswer {
  poll_id: string;
  user?: TgUser;
  option_ids: number[];
}

interface TgDocument {
  file_id: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}

interface TgSharedUser {
  user_id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

interface TgMessage {
  message_id: number;
  message_thread_id?: number;
  is_topic_message?: boolean;
  from?: TgUser;
  chat: { id: number; type: string; title?: string };
  text?: string;
  caption?: string;
  document?: TgDocument;
  /** Result of the contact picker; request_id is the game night id */
  users_shared?: { request_id: number; users: TgSharedUser[] };
  poll?: TgPoll;
  reply_to_message?: {
    message_id?: number;
    poll?: TgPoll;
  };
}

interface TgCallbackQuery {
  id: string;
  from: TgUser;
  message?: {
    message_id: number;
    message_thread_id?: number;
    is_topic_message?: boolean;
    chat: { id: number; type: string };
  };
  data?: string;
}

function topicThreadId(msg?: { is_topic_message?: boolean; message_thread_id?: number }): number | undefined {
  return msg?.is_topic_message && msg.message_thread_id ? msg.message_thread_id : undefined;
}

function threadParam(threadId?: number | null): { message_thread_id: number } | Record<string, never> {
  return threadId ? { message_thread_id: threadId } : {};
}

interface TgInlineQuery {
  id: string;
  from: TgUser;
  query: string;
}

interface TgUpdate {
  poll?: TgPoll;
  poll_answer?: TgPollAnswer;
  message?: TgMessage;
  callback_query?: TgCallbackQuery;
  inline_query?: TgInlineQuery;
}

async function sendAndroidAppQr(chatId: number, tgUserId?: number) {
  const baseUrl = getAppBaseUrl();
  const linkedUser = tgUserId
    ? db.select().from(users).where(eq(users.telegramId, String(tgUserId))).get()
    : null;

  if (linkedUser) {
    const { token } = createMobileConnectToken(linkedUser.id);
    const connectUrl = `${baseUrl}/app/connect/${token}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=12&data=${encodeURIComponent(connectUrl)}`;
    await tgApi("sendPhoto", {
      chat_id: chatId,
      photo: qrUrl,
      caption: [
        `<b>📱 Polka для Android</b>`,
        ``,
        `Отсканируйте QR или нажмите кнопку ниже:`,
        `1. Если приложение не установлено — откроется загрузка APK`,
        `2. Приложение автоматически подключится и войдёт как <b>@${escapeHtml(linkedUser.username)}</b>`,
        ``,
        `<i>Одноразовая ссылка действует 15 минут.</i>`,
      ].join("\n"),
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: `📱 Установить и войти (@${linkedUser.username})`, url: connectUrl }],
        ],
      },
    });
    return;
  }

  const apkUrl = "https://github.com/rsx-xxx/polka/releases/latest";
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=12&data=${encodeURIComponent(apkUrl)}`;
  await tgApi("sendPhoto", {
    chat_id: chatId,
    photo: qrUrl,
    caption: [
      `<b>📱 Polka для Android</b>`,
      ``,
      `Отсканируйте QR или нажмите кнопку ниже, чтобы скачать APK.`,
      `Чтобы подключаться к аккаунту в один тап — привяжите Telegram в настройках Polka.`,
    ].join("\n"),
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "📥 Скачать Polka APK", url: apkUrl }],
        [{ text: "🔗 Войти и привязать аккаунт", url: `${baseUrl}/login` }],
      ],
    },
  });
}

function resolveDefaultOwnerId(tgUserId?: number): number | null {
  if (tgUserId) {
    const linked = db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.telegramId, String(tgUserId)))
      .get();
    if (linked) return linked.id;
  }
  const primaryName = (process.env.PRIMARY_USERNAME || "").toLowerCase();
  if (primaryName) {
    const primary = db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, primaryName))
      .get();
    if (primary) return primary.id;
  }
  const first = db.select({ id: users.id }).from(users).orderBy(asc(users.id)).limit(1).get();
  return first?.id ?? null;
}

function formatTgHandle(u: TgUser): string {
  const linked = db
    .select({ username: users.username, displayName: users.displayName })
    .from(users)
    .where(eq(users.telegramId, String(u.id)))
    .get();
  if (linked) {
    if (!/^tg_\d+$/.test(linked.username)) return `@${linked.username}`;
    if (linked.displayName && !/^tg_\d+$/.test(linked.displayName)) return linked.displayName;
  }
  if (u.username) return `@${u.username}`;
  const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  return fullName || `tg_${u.id}`;
}

/** The game night, but only when this Telegram user is its host. */
function findHostedEvent(tgUserId: number | undefined, by: { slug: string } | { id: number }) {
  if (!tgUserId) return null;
  const row = db
    .select({ event: events })
    .from(events)
    .innerJoin(users, eq(users.id, events.ownerId))
    .where(
      and(
        "slug" in by ? eq(events.slug, by.slug) : eq(events.id, by.id),
        eq(users.telegramId, String(tgUserId))
      )
    )
    .get();
  return row?.event ?? null;
}

async function sendContactPicker(chatId: number, tgUserId: number | undefined, slug: string) {
  const ev = findHostedEvent(tgUserId, { slug });
  if (!ev) {
    await tgApi("sendMessage", {
      chat_id: chatId,
      text: "Добавлять игроков может только хозяин игротеки. Если это вы, привяжите Telegram в настройках Polka.",
    });
    return;
  }
  await tgApi("sendMessage", {
    chat_id: chatId,
    text: `👥 Кого позвать на «${ev.title}»?\n\nНажмите кнопку внизу и выберите людей из контактов. Они не получат сообщений, а ваш список контактов никто не увидит.`,
    reply_markup: {
      keyboard: [
        [
          {
            text: "👥 Выбрать из контактов",
            request_users: {
              request_id: ev.id,
              user_is_bot: false,
              max_quantity: 10,
              request_name: true,
              request_username: true,
            },
          },
        ],
      ],
      resize_keyboard: true,
      one_time_keyboard: true,
    },
  });
}

async function handleSharedUsers(
  chatId: number,
  tgUserId: number | undefined,
  shared: { request_id: number; users: TgSharedUser[] }
) {
  const ev = findHostedEvent(tgUserId, { id: shared.request_id });
  let text = "Игротека не найдена.";
  if (ev) {
    const people = shared.users.map((u) => ({
      telegramId: String(u.user_id),
      name:
        [u.first_name, u.last_name].filter(Boolean).join(" ").slice(0, 40) ||
        u.username ||
        `Player ${String(u.user_id).slice(-4)}`,
      username: u.username ?? null,
    }));
    for (const person of people) saveTelegramContact(ev.ownerId, person);
    const added = seatPlayers(ev, people.map(telegramSeat));
    text = added.length
      ? `✅ За столом «${ev.title}»: ${added.join(", ")}\n\nМожно возвращаться в Polka.`
      : `Все выбранные уже за столом «${ev.title}».`;
    const fresh = db.select().from(events).where(eq(events.id, ev.id)).get();
    if (added.length && fresh) await syncTelegramCardMessage(fresh);
  }
  await tgApi("sendMessage", { chat_id: chatId, text, reply_markup: { remove_keyboard: true } });
}

function buildPickKeyboard(): { inline_keyboard: Array<Array<Record<string, unknown>>> } {
  return {
    inline_keyboard: [
      [
        { text: "2P", callback_data: "pick:2" },
        { text: "3P", callback_data: "pick:3" },
        { text: "4P", callback_data: "pick:4" },
        { text: "5P", callback_data: "pick:5" },
        { text: "6P+", callback_data: "pick:6" },
      ],
      [{ text: "← Меню", callback_data: "menu:home" }],
    ],
  };
}

function findSoonestUpcomingEvent(chatId?: number | string) {
  const cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);
  if (chatId !== undefined) {
    const chatUpcoming = db
      .select()
      .from(events)
      .where(and(eq(events.telegramChatId, String(chatId)), gte(events.scheduledAt, cutoff)))
      .orderBy(asc(events.scheduledAt))
      .limit(1)
      .get();
    if (chatUpcoming) return chatUpcoming;
  }
  return (
    db
      .select()
      .from(events)
      .where(gte(events.scheduledAt, cutoff))
      .orderBy(asc(events.scheduledAt))
      .limit(1)
      .get() || null
  );
}

function timeEmojiFor(min: number): string {
  if (min <= 30) return "⚡";
  if (min <= 90) return "⏱";
  return "🕰";
}

function weightEmojiFor(w: number): string {
  if (w < 2.0) return "🪶";
  if (w < 3.2) return "⚖️";
  return "🧠";
}

function gamePollOptionEmoji(m: { isBest: boolean; game: Game }): string {
  if (m.isBest) return "🏆";
  if (m.game.playTimeMin <= 30) return "⚡";
  if (m.game.weight >= 3.2) return "🧠";
  return "🎲";
}

function buildHourlyPollOptions(startHour: number, endHour: number): string[] {
  const s = Math.max(0, Math.min(23, startHour));
  const e = Math.max(s + 1, Math.min(23, endHour));
  const opts: string[] = [];
  for (let h = s; h <= e && opts.length < 9; h++) {
    opts.push(`${clockEmoji(h)} ${String(h).padStart(2, "0")}:00`);
  }
  opts.push("❌ N/A");
  return opts;
}

function buildPollWizardDateCard(
  weekOffset = 0,
  selected: number[] = []
): {
  text: string;
  reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> };
} {
  const safeWeek = Math.max(0, Math.min(52, Math.trunc(weekOffset) || 0));
  const weekLabel = safeWeek === 0 ? "" : ` · +${safeWeek} нед.`;
  const cb = (week: number, offsets: number[]) => `pollday:${week}:${offsets.join(",")}`;

  const weekOffsets = Array.from({ length: 7 }, (_, i) => safeWeek * 7 + i);
  const dayButtons = weekOffsets.map((offset) => {
    const isSelected = selected.includes(offset);
    const next = isSelected
      ? selected.filter((x) => x !== offset)
      : selected.length < MAX_POLL_DAYS
        ? [...selected, offset].sort((a, b) => a - b)
        : selected;
    return {
      text: `${isSelected ? "✅" : "📅"} ${pollDayFromOffset(offset).label}`,
      callback_data: cb(safeWeek, next),
    };
  });

  const navRow: Array<Record<string, unknown>> = [];
  if (safeWeek > 0) {
    navRow.push({ text: "◀ Пред. неделя", callback_data: cb(safeWeek - 1, selected) });
  }
  if (safeWeek < 52) {
    navRow.push({ text: "След. неделя ▶", callback_data: cb(safeWeek + 1, selected) });
  }

  const rows: Array<Array<Record<string, unknown>>> = [
    dayButtons.slice(0, 2),
    dayButtons.slice(2, 4),
    dayButtons.slice(4, 6),
    dayButtons.slice(6),
    navRow,
  ];
  if (selected.length > 0) {
    rows.push([
      {
        text: `🕐 Далее: время (${selected.length} дн.)`,
        callback_data: `polltime:${selected.join(",")}`,
      },
    ]);
  }
  rows.push([{ text: "← Меню", callback_data: "menu:home" }]);

  return {
    text: [
      `📊 <b>Быстрый опрос на игротеку${weekLabel}</b>`,
      ``,
      `<b>Шаг 1/2</b> — отметьте один или несколько дней (до ${MAX_POLL_DAYS}, можно листать недели).`,
      ...(selected.length > 0
        ? [`✅ Выбрано: ${selected.map((o) => pollDayFromOffset(o).label).join(", ")}`]
        : [
            `<i>Также работает: <code>/poll Пт 18-22</code> или <code>/poll Вопрос | Вар 1 | Вар 2</code></i>`,
          ]),
    ].join("\n"),
    reply_markup: { inline_keyboard: rows },
  };
}

function buildPollWizardTimeCard(
  selected: number[],
  { from, to }: HourRange
): {
  text: string;
  reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> };
} {
  const selStr = selected.join(",");
  const max = maxPollHours(selected.length);
  const timeCb = (...hours: number[]) => ["polltime", selStr, ...hours].join(":");
  // First tap sets the start, second the end; a tap on a finished range starts over
  const onTap = (h: number) => {
    if (from === null || to !== null || h < from) return timeCb(h);
    if (h === from) return timeCb();
    return h - from < max ? timeCb(from, h) : `pollfull:${max}`;
  };
  const hourButtons = POLL_HOURS.map((h) => {
    const isSelected = from !== null && h >= from && h <= (to ?? from);
    return { text: `${isSelected ? "✅" : clockEmoji(h)} ${h}:00`, callback_data: onTap(h) };
  });

  const rows: Array<Array<Record<string, unknown>>> = [];
  for (let i = 0; i < hourButtons.length; i += 4) rows.push(hourButtons.slice(i, i + 4));
  if (from !== null && to !== null) {
    rows.push([
      { text: `📊 Создать опрос (${from}:00 – ${to}:00)`, callback_data: `pollmake:${selStr}:${from}:${to}` },
    ]);
  }
  rows.push([
    { text: "← Дни", callback_data: `pollday:${Math.floor(selected[0] / 7)}:${selStr}` },
  ]);

  return {
    text: [
      `🕐 <b>Шаг 2/2 — время</b>`,
      `📅 ${selected.map((o) => pollDayFromOffset(o).label).join(", ")}`,
      ``,
      from === null
        ? `Выберите <b>начало</b> диапазона.`
        : to === null
          ? `С <b>${from}:00</b> — теперь выберите <b>конец</b> диапазона.`
          : `⏰ <b>${from}:00 – ${to}:00</b>, варианты в опросе через каждый час.`,
    ].join("\n"),
    reply_markup: { inline_keyboard: rows },
  };
}

function shortGamePitch(g: Game): string {
  const raw = sanitizeEnRuText(g.taglineRu || g.taglineEn || g.descRu || g.descEn || "")
    .replace(/\s+/g, " ")
    .trim();
  if (raw) {
    const first = raw.split(/(?<=[.!?])\s+/)[0] || raw;
    if (first.length <= 64) return first;
    const cut = first.slice(0, 62);
    const sp = cut.lastIndexOf(" ");
    return `${(sp > 30 ? cut.slice(0, sp) : cut).replace(/[,:;—–-]+$/, "")}…`;
  }
  const mechs = (g.mechanics || []).map((m) => sanitizeEnRuText(m)).filter(Boolean).slice(0, 3);
  return mechs.length > 0 ? mechs.join(" · ") : "";
}

function buildPickForPlayersResult(
  count: number,
  isPrivate: boolean,
  page = 0,
  selectedIds: number[] = []
): {
  text: string;
  covers: Array<{ media: string; caption: string }>;
  matching: Array<{ game: Game; minP: number; maxP: number; isBest: boolean }>;
  reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> };
} {
  const appUrl = getAppBaseUrl();
  const ownerId = resolveDefaultOwnerId();
  if (!ownerId) {
    return {
      text: "Полка пока пустая.",
      covers: [],
      matching: [],
      reply_markup: buildPickKeyboard(),
    };
  }

  const owner = db.select({ username: users.username }).from(users).where(eq(users.id, ownerId)).get();
  const allGames = db.select().from(games).where(eq(games.ownerId, ownerId)).all();
  const expByParent = new Map<number, Game[]>();
  for (const g of allGames) {
    if (g.isExpansion && g.isOwned && g.parentGameId) {
      const list = expByParent.get(g.parentGameId) || [];
      list.push(g);
      expByParent.set(g.parentGameId, list);
    }
  }

  const matching = allGames
    .filter((g) => !g.isExpansion && g.isOwned)
    .map((g) => {
      const exps = expByParent.get(g.id) || [];
      const { minP, maxP } = computeEffectivePlayers(g, exps);
      return {
        game: g,
        minP,
        maxP,
        isBest: (g.bestPlayers || []).includes(count),
      };
    })
    .filter((x) => (count >= 6 ? x.maxP >= 6 : count >= x.minP && count <= x.maxP))
    .sort((a, b) => {
      if (a.isBest !== b.isBest) return a.isBest ? -1 : 1;
      return (b.game.bggRating || 0) - (a.game.bggRating || 0);
    });

  const PAGE_SIZE = 6;
  const totalPages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const start = safePage * PAGE_SIZE;
  const pageItems = matching.slice(start, start + PAGE_SIZE);
  const selSet = new Set(selectedIds);

  const label = count >= 6 ? "6+" : String(count);
  const lines = [
    `🎯 <b>Игры на ${label} игроков</b> <code>(${matching.length})</code>${
      totalPages > 1 ? ` · <i>стр. ${safePage + 1}/${totalPages}</i>` : ""
    }`,
    ``,
  ];
  const covers: Array<{ media: string; caption: string }> = [];

  pageItems.forEach((m, i) => {
    const num = start + i + 1;
    const title = sanitizeEnRuText(m.game.titleEn || m.game.titleRu);
    const best = m.isBest ? " 🏆" : "";
    const check = selSet.has(m.game.id) ? "✅ " : "";
    const tEm = timeEmojiFor(m.game.playTimeMin);
    const wEm = weightEmojiFor(m.game.weight);
    const pitch = shortGamePitch(m.game);
    const tgLinkLine = m.game.telegramUrl
      ? `✈️ <a href="${escapeHtml(m.game.telegramUrl)}">${escapeHtml(formatTelegramLinkLabel(m.game.telegramUrl))}</a>`
      : null;
    const block = [
      `<b>${num}. ${check}${escapeHtml(title)}</b>${best}`,
      `<code>${formatTelegramPlayers(m.minP, m.maxP)}</code> · <code>${tEm} ${m.game.playTimeMin}м</code> · <code>${wEm} ${m.game.weight.toFixed(1)}</code>`,
      ...(pitch ? [`<i>${escapeHtml(pitch)}</i>`] : []),
      ...(tgLinkLine ? [tgLinkLine] : []),
    ].join("\n");
    lines.push(`<blockquote>${block}</blockquote>`);
    const cov = resolvePublicCoverUrl(m.game.coverUrl);
    if (cov && safePage === 0) {
      covers.push({
        media: cov,
        caption: `${num}. ${title}${best} · ${formatTelegramPlayers(m.minP, m.maxP)} · ${tEm} ${m.game.playTimeMin}м`,
      });
    }
  });

  if (matching.length === 0) {
    lines.push(`<i>Подходящих игр на полке не найдено.</i>`);
  }

  const encodeSel = (ids: number[]) => ids.slice(0, 8).join(",");
  const selCsv = encodeSel(selectedIds);

  const shelfUrl = owner ? `${appUrl}/u/${owner.username}` : appUrl;
  const openBtn: Record<string, unknown> = isPrivate
    ? { text: "🎲 Polka", web_app: { url: shelfUrl } }
    : { text: "🎲 Polka", url: shelfUrl };

  const keyboard: Array<Array<Record<string, unknown>>> = [
    [
      { text: count === 2 ? "• 2P •" : "2P", callback_data: "pick:2" },
      { text: count === 3 ? "• 3P •" : "3P", callback_data: "pick:3" },
      { text: count === 4 ? "• 4P •" : "4P", callback_data: "pick:4" },
      { text: count === 5 ? "• 5P •" : "5P", callback_data: "pick:5" },
      { text: count >= 6 ? "• 6P+ •" : "6P+", callback_data: "pick:6" },
    ],
  ];

  // Toggle buttons so users can pick any games across pages into the poll
  if (pageItems.length > 0) {
    const toggleRow: Array<Record<string, unknown>> = pageItems.map((m, i) => {
      const num = start + i + 1;
      const isSel = selSet.has(m.game.id);
      const nextIds = isSel
        ? selectedIds.filter((id) => id !== m.game.id)
        : [...selectedIds, m.game.id].slice(0, 8);
      return {
        text: isSel ? `✅ ${num}` : `${num}`,
        callback_data: `pickp:${count}:${safePage}:${encodeSel(nextIds)}`,
      };
    });
    keyboard.push(toggleRow);
  }

  // Pagination row to browse ALL matching games in-place
  if (totalPages > 1) {
    const navRow: Array<Record<string, unknown>> = [];
    if (safePage > 0) {
      navRow.push({
        text: "◀️ Назад",
        callback_data: `pickp:${count}:${safePage - 1}:${selCsv}`,
      });
    }
    navRow.push({
      text: `${safePage + 1}/${totalPages}`,
      callback_data: `pickp:${count}:${safePage}:${selCsv}`,
    });
    if (safePage < totalPages - 1) {
      navRow.push({
        text: "Ещё ▶️",
        callback_data: `pickp:${count}:${safePage + 1}:${selCsv}`,
      });
    }
    keyboard.push(navRow);
  }

  if (matching.length >= 2) {
    keyboard.push([
      {
        text:
          selectedIds.length >= 2
            ? `📊 Опрос по выбранным (${selectedIds.length})`
            : `📊 Опрос / Игротека (${label}P)`,
        callback_data: `pickpoll:${count}:${selCsv}`,
      },
    ]);
  }
  keyboard.push([openBtn, { text: "← Меню", callback_data: "menu:home" }]);

  return {
    text: lines.join("\n"),
    covers,
    matching,
    reply_markup: {
      inline_keyboard: keyboard,
    },
  };
}

function searchShelfGames(
  query: string,
  callerTgUserId?: number,
  callerTgUsername?: string
): Array<{
  game: Game;
  minP: number;
  maxP: number;
  ownerUsername: string;
  isCallerShelf: boolean;
  rulebookUrl: string | null;
  youtubeUrl: string | null;
  ownedExpansions: Array<{ title: string; ruleUrl: string }>;
}> {
  const q = query.trim().toLowerCase();
  let callerUser = callerTgUserId
    ? db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.telegramId, String(callerTgUserId)))
        .get()
    : null;
  if (!callerUser && callerTgUsername) {
    const cleanU = callerTgUsername.replace(/^@/, "").toLowerCase();
    callerUser =
      db
        .select({ id: users.id, username: users.username })
        .from(users)
        .all()
        .find((u) => u.username.toLowerCase() === cleanU) ?? null;
  }
  const callerId = callerUser?.id ?? null;

  const baseGames = db
    .select()
    .from(games)
    .where(and(eq(games.isExpansion, false), eq(games.isOwned, true)))
    .orderBy(desc(games.bggRating))
    .all();

  // Prioritize the pinging user's own shelf first
  if (callerId !== null) {
    baseGames.sort((a, b) => {
      const aMine = a.ownerId === callerId ? 0 : 1;
      const bMine = b.ownerId === callerId ? 0 : 1;
      if (aMine !== bMine) return aMine - bMine;
      return (b.bggRating || 0) - (a.bggRating || 0);
    });
  }

  const filtered = q
    ? baseGames.filter(
        (g) =>
          g.titleEn.toLowerCase().includes(q) ||
          (g.titleRu || "").toLowerCase().includes(q) ||
          g.slug.toLowerCase().includes(q) ||
          (g.taglineRu || "").toLowerCase().includes(q) ||
          (g.descRu || "").toLowerCase().includes(q)
      )
    : baseGames;

  // Deduplicate across shelves (keep first match -> caller's own shelf wins!)
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
  const seen = new Set<string>();
  const deduped: Game[] = [];
  for (const g of filtered) {
    const keys = [
      g.bggId ? `bgg:${g.bggId}` : null,
      g.teseraAlias ? `tes:${g.teseraAlias.toLowerCase()}` : null,
      `t:${norm(g.titleEn)}`,
    ].filter((k): k is string => Boolean(k));
    if (keys.some((k) => seen.has(k))) continue;
    for (const k of keys) seen.add(k);
    deduped.push(g);
    if (deduped.length >= 25) break;
  }

  const ownerMap = new Map(
    db
      .select({ id: users.id, username: users.username })
      .from(users)
      .all()
      .map((u) => [u.id, u.username])
  );
  const allRbs = db.select().from(rulebooks).all();
  const rbByGame = new Map<number, string>();
  const ytByGame = new Map<number, string>();
  const isYtUrl = (u: string) => /(?:youtube\.com|youtu\.be)/i.test(u);
  // Direct readable rules ONLY — never generic Tesera/BGG overview pages or Google search
  const isDirectReadableRule = (u: string) => {
    if (!u || /google\.com\/search/i.test(u) || isYtUrl(u)) return false;
    if (/tesera(?:\.ru|ru\.com)\/game\/[^/]+\/?$/i.test(u)) return false;
    if (/boardgamegeek\.com\/boardgame\/\d+\/?$/i.test(u)) return false;
    return (
      u.startsWith("/api/rulebooks/files/") ||
      /\.pdf([?#].*)?$/i.test(u) ||
      /^https?:\/\/(t\.me|telegram\.me)\/[a-z0-9_]+\/\d+/i.test(u) ||
      /(?:rules|pravila|rulebook|files|download|docs)/i.test(u)
    );
  };

  for (const rb of allRbs) {
    const u = rb.urlOrPath || "";
    if (!u) continue;
    if (isYtUrl(u)) {
      if (!ytByGame.has(rb.gameId) || rb.language === "ru") {
        ytByGame.set(rb.gameId, u);
      }
      continue;
    }
    if (!isDirectReadableRule(u)) continue;
    const prev = rbByGame.get(rb.gameId);
    const isPdf = u.startsWith("/api/rulebooks/files/") || /\.pdf([?#].*)?$/i.test(u);
    const prevIsPdf = prev
      ? prev.startsWith("/api/rulebooks/files/") || /\.pdf([?#].*)?$/i.test(prev)
      : false;
    if (!prev || (isPdf && !prevIsPdf) || (rb.language === "ru" && isPdf === prevIsPdf)) {
      rbByGame.set(rb.gameId, u);
    }
  }

  // Collect owned expansions (with exact names + direct rule links) per base game
  const appUrl = getAppBaseUrl();
  const expsByParent = new Map<number, Array<{ title: string; ruleUrl: string }>>();
  const allOwnedExps = db
    .select()
    .from(games)
    .where(and(eq(games.isExpansion, true), eq(games.isOwned, true)))
    .all();
  for (const e of allOwnedExps) {
    if (!e.parentGameId) continue;
    const ownerU = ownerMap.get(e.ownerId) || "rsx";
    const directRb = rbByGame.get(e.id);
    const ruleUrl = directRb
      ? directRb.startsWith("http")
        ? directRb
        : `${appUrl}${directRb}`
      : `${appUrl}/u/${ownerU}?game=${encodeURIComponent(e.slug)}#rules`;
    const list = expsByParent.get(e.parentGameId) || [];
    list.push({
      title: sanitizeEnRuText(e.titleEn || e.titleRu),
      ruleUrl,
    });
    expsByParent.set(e.parentGameId, list);
  }

  const effectivePlayers = (g: Game) => {
    const { minP, maxP } = computeEffectivePlayers(
      g,
      allOwnedExps.filter((e) => e.parentGameId === g.id)
    );
    return { minP, maxP };
  };

  return deduped.map((g) => ({
    game: g,
    ...effectivePlayers(g),
    ownerUsername: ownerMap.get(g.ownerId) || "rsx",
    isCallerShelf: callerId !== null && g.ownerId === callerId,
    rulebookUrl: rbByGame.get(g.id) || null,
    youtubeUrl: ytByGame.get(g.id) || null,
    ownedExpansions: expsByParent.get(g.id) || [],
  }));
}

export async function POST(req: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (expectedSecret) {
    const got = req.headers.get("x-telegram-bot-api-secret-token");
    if (!timingSafeSecretEqual(expectedSecret, got)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Webhook secret not configured" }, { status: 503 });
  }

  let update: TgUpdate;
  try {
    update = (await req.json()) as TgUpdate;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // 1. Inline mode: `@<bot> <game>` in any chat — deduplicated, caller's shelf first + BGG/Tesera catalog!
  if (update.inline_query) {
    const iq = update.inline_query;
    const appUrl = getAppBaseUrl();
    const matches = searchShelfGames(iq.query, iq.from.id, iq.from.username);

    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
    const seenInline = new Set<string>();
    const results: Array<Record<string, unknown>> = [];

    for (const { game, minP, maxP, ownerUsername, isCallerShelf, rulebookUrl, youtubeUrl, ownedExpansions } of matches) {
      if (game.bggId) seenInline.add(`bgg:${game.bggId}`);
      if (game.teseraAlias) seenInline.add(`tes:${game.teseraAlias.toLowerCase()}`);
      seenInline.add(`t:${norm(game.titleEn)}`);

      const title = sanitizeEnRuText(game.titleEn || game.titleRu);
      const webGamePageUrl = `${appUrl}/u/${ownerUsername}?game=${encodeURIComponent(game.slug)}`;
      const gamePageUrl = buildMiniAppUrl(`game_${ownerUsername}__${game.slug}`, webGamePageUrl);
      const absRuleUrl = rulebookUrl
        ? rulebookUrl.startsWith("http")
          ? rulebookUrl
          : `${appUrl}${rulebookUrl}`
        : game.telegramUrl && /^https?:\/\/(t\.me|telegram\.me)\/[a-z0-9_]+\/\d+/i.test(game.telegramUrl)
          ? game.telegramUrl
          : gamePageUrl;
      const ytUrl = youtubeUrl || buildYouTubeRulesUrl(title);
      const scoreUrl = buildMiniAppUrl(
        `score_${ownerUsername}__${game.slug}`,
        `${appUrl}/games/${game.slug}/score?u=${ownerUsername}`
      );
      const coverUrl = resolvePublicCoverUrl(game.coverUrl);

      const tEm = timeEmojiFor(game.playTimeMin);
      const wEm = weightEmojiFor(game.weight);
      const msgLines = [
        `🎲 <b>${escapeHtml(title)}</b>${
          game.titleRu && game.titleEn !== game.titleRu
            ? ` <i>(${escapeHtml(sanitizeEnRuText(game.titleEn))})</i>`
            : ""
        }`,
        `${formatTelegramPlayers(minP, maxP)} · ${tEm} ${game.playTimeMin}м · ${wEm} ${game.weight.toFixed(1)}${
          game.bggRating ? ` · ⭐ ${game.bggRating.toFixed(1)}` : ""
        }`,
      ];
      if (ownedExpansions.length > 0) {
        const expLinks = ownedExpansions
          .slice(0, 6)
          .map((e) => `<a href="${escapeHtml(e.ruleUrl)}">${escapeHtml(e.title)}</a>`)
          .join(", ");
        msgLines.push(`🧩 <b>Дополнения:</b> ${expLinks}`);
      }
      const pitch = shortGamePitch(game);
      if (pitch) {
        msgLines.push(``, `<i>${escapeHtml(pitch)}</i>`);
      }
      const hasTgPost = isTelegramPostUrl(game.telegramUrl);
      if (game.telegramUrl) {
        msgLines.push(
          ``,
          `✈️ Telegram: <a href="${escapeHtml(game.telegramUrl)}">${escapeHtml(formatTelegramLinkLabel(game.telegramUrl))}</a>`
        );
      }
      msgLines.push(``, `▶️ <a href="${escapeHtml(ytUrl)}">Видеоправила на YouTube</a>`);

      const row1: Array<Record<string, unknown>> = [
        { text: "📖 Правила", url: absRuleUrl },
        { text: "🧮 Счёт", url: scoreUrl },
      ];
      const row2: Array<Record<string, unknown>> = [
        { text: "🎲 Polka", url: gamePageUrl },
        ...(game.telegramUrl
          ? [{ text: hasTgPost ? "✈️ Пост в TG" : "✈️ Канал TG", url: game.telegramUrl }]
          : []),
      ];

      // For Telegram-sourced games, use the attached Telegram post as the native link preview
      // (shows Telegram's rich post card & photo above the message even without external media).
      const previewUrl = hasTgPost
        ? game.telegramUrl!
        : game.telegramUrl && !youtubeUrl
          ? game.telegramUrl
          : ytUrl;

      results.push({
        type: "article",
        id: `shelf-${game.id}`,
        title,
        description: `${isCallerShelf ? "★ Моя полка · " : `@${ownerUsername} · `}${formatTelegramPlayers(minP, maxP)} · ${tEm} ${game.playTimeMin}м`,
        ...(coverUrl ? { thumbnail_url: coverUrl } : {}),
        input_message_content: {
          message_text: msgLines.join("\n"),
          parse_mode: "HTML",
          link_preview_options: {
            is_disabled: false,
            url: previewUrl,
            show_above_text: hasTgPost,
          },
        },
        reply_markup: { inline_keyboard: [row1, row2] },
      });
    }

    // Also search global BGG/Tesera catalog when user typed a query so any game can be picked
    if (iq.query.trim().length >= 2 && results.length < 10) {
      try {
        const external = await searchGamesCombined(iq.query.trim());
        for (const ext of external) {
          if (results.length >= 12) break;
          const kBgg = ext.bggId ? `bgg:${ext.bggId}` : null;
          const kTes = ext.teseraAlias ? `tes:${ext.teseraAlias.toLowerCase()}` : null;
          const kTitle = `t:${norm(ext.titleEn)}`;
          if ((kBgg && seenInline.has(kBgg)) || (kTes && seenInline.has(kTes)) || seenInline.has(kTitle)) {
            continue;
          }
          if (kBgg) seenInline.add(kBgg);
          if (kTes) seenInline.add(kTes);
          seenInline.add(kTitle);

          const title = ext.titleEn || ext.titleRu || "Untitled";
          const ytUrl = buildYouTubeRulesUrl(title);
          const extPage = ext.bggId
            ? `https://boardgamegeek.com/boardgame/${ext.bggId}`
            : ext.teseraAlias
              ? `https://tesera.ru/game/${ext.teseraAlias}/`
              : appUrl;
          const coverUrl = resolvePublicCoverUrl(ext.coverUrl);

          const msgLines = [
            `🎲 <b>${escapeHtml(title)}</b>${ext.yearPublished ? ` (${ext.yearPublished})` : ""}`,
            `🌐 ${ext.source.toUpperCase()}`,
            ``,
            `▶️ <a href="${escapeHtml(ytUrl)}">Видеоправила на YouTube</a>`,
          ];

          results.push({
            type: "article",
            id: `ext-${ext.key.replace(/[^a-z0-9_-]/gi, "").slice(0, 48)}`,
            title,
            description: `${ext.yearPublished ? `${ext.yearPublished} · ` : ""}${ext.source.toUpperCase()}`,
            ...(coverUrl ? { thumbnail_url: coverUrl } : {}),
            input_message_content: {
              message_text: msgLines.join("\n"),
              parse_mode: "HTML",
              link_preview_options: {
                is_disabled: true,
              },
            },
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "📖 Страница игры", url: extPage },
                  { text: "▶️ Видеоправила", url: ytUrl },
                ],
              ],
            },
          });
        }
      } catch {
        // Non-fatal: still return shelf matches
      }
    }

    await tgApi("answerInlineQuery", {
      inline_query_id: iq.id,
      results,
      cache_time: 10,
      is_personal: true,
    });
    return NextResponse.json({ ok: true });
  }

  // 2. Interactive inline button callbacks (Buttons > slash commands)
  if (update.callback_query) {
    const cq = update.callback_query;
    const data = cq.data || "";
    const chatId = cq.message?.chat.id;
    const msgId = cq.message?.message_id;
    const threadId = topicThreadId(cq.message);
    const isPrivate = cq.message?.chat.type === "private";

    if (data.startsWith("vote:")) {
      const [, evIdStr, gameIdStr] = data.split(":");
      const evId = Number(evIdStr);
      const gameId = Number(gameIdStr);
      const ev = db.select().from(events).where(eq(events.id, evId)).get();
      if (!ev || !Number.isInteger(gameId)) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Игротека не найдена" });
        return NextResponse.json({ ok: true });
      }

      const guestToken = `tg-user-${cq.from.id}`;
      const guestName = formatTgHandle(cq.from);

      const existing = db
        .select()
        .from(eventVotes)
        .where(
          and(
            eq(eventVotes.eventId, ev.id),
            eq(eventVotes.gameId, gameId),
            eq(eventVotes.guestToken, guestToken)
          )
        )
        .get();

      if (existing) {
        db.delete(eventVotes).where(eq(eventVotes.id, existing.id)).run();
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Голос снят" });
      } else {
        db.insert(eventVotes)
          .values({ eventId: ev.id, gameId, guestName, guestToken })
          .run();
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "👍 Голос учтён!" });
      }

      const card = buildGameNightCard(ev, isPrivate);
      if (chatId && msgId) {
        await tgApi("editMessageText", {
          chat_id: chatId,
          message_id: msgId,
          text: card.text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: card.reply_markup,
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("gamepoll:")) {
      const evId = Number(data.split(":")[1]);
      const ev = db.select().from(events).where(eq(events.id, evId)).get();
      if (!ev || !chatId) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Игротека не найдена" });
        return NextResponse.json({ ok: true });
      }

      const { candidates } = getPooledEligibleGames(ev);
      const top = candidates.slice(0, 6);
      if (top.length < 2) {
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Нужно минимум 2 подходящие игры для опроса",
        });
        return NextResponse.json({ ok: true });
      }

      const pollOptions = [
        ...top.map((c) => {
          const name = c.game.titleEn || c.game.titleRu;
          const em = gamePollOptionEmoji(c);
          const tEm = timeEmojiFor(c.game.playTimeMin);
          const pRange =
            c.effMax <= 2 ? "⚔️ Дуэль" : c.effMin === c.effMax ? `${c.effMin}P` : `${c.effMin}–${c.effMax}P`;
          return `${em} ${name} (${pRange} · ${tEm} ${c.game.playTimeMin}м)`.slice(0, 100);
        }),
        "🤷 Без разницы / N/A",
      ];

      const pollRes = await tgApi<{ poll?: TgPoll }>("sendPoll", {
        chat_id: chatId,
        question: `🎲 Во что играем? (${ev.targetPlayers}P · ${ev.title})`.slice(0, 290),
        options: pollOptions,
        is_anonymous: false,
        allows_multiple_answers: true,
      });

      if (pollRes.ok && pollRes.result?.poll?.id) {
        db.update(events)
          .set({
            telegramGamePollId: pollRes.result.poll.id,
            telegramGamePollGameIds: top.map((c) => c.game.id),
          })
          .where(eq(events.id, ev.id))
          .run();
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "📊 Опрос по играм создан!" });
      } else {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Не удалось создать опрос" });
      }
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("refresh:")) {
      const evId = Number(data.split(":")[1]);
      const ev = db.select().from(events).where(eq(events.id, evId)).get();
      if (ev && chatId && msgId) {
        const card = buildGameNightCard(ev, isPrivate);
        await tgApi("editMessageText", {
          chat_id: chatId,
          message_id: msgId,
          text: card.text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: card.reply_markup,
        });
      }
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Обновлено ✓" });
      return NextResponse.json({ ok: true });
    }

    if (data === "menu:home" && chatId && msgId) {
      const menu = buildMainMenuCard(isPrivate);
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: menu.text,
        parse_mode: "HTML",
        reply_markup: menu.reply_markup,
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data === "menu:tonight" && chatId && msgId) {
      const latest = findSoonestUpcomingEvent(chatId);
      if (!latest) {
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Предстоящих игротек пока нет — создайте опрос в чате!",
        });
        return NextResponse.json({ ok: true });
      }
      const card = buildGameNightCard(latest, isPrivate);
      if (!isPrivate && latest.telegramChatId !== String(chatId)) {
        card.reply_markup.inline_keyboard.push([
          { text: "📌 Привязать к этому чату", callback_data: `bindchat:${latest.id}` },
        ]);
      }
      card.reply_markup.inline_keyboard.push([{ text: "← Меню", callback_data: "menu:home" }]);
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: card.text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: card.reply_markup,
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("bindchat:") && chatId && msgId) {
      const evId = Number(data.split(":")[1]);
      const ev = db.select().from(events).where(eq(events.id, evId)).get();
      if (!ev) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Игротека не найдена" });
        return NextResponse.json({ ok: true });
      }
      const [updated] = db
        .update(events)
        .set({ telegramChatId: String(chatId), telegramMessageId: msgId, telegramCardOnPoll: false })
        .where(eq(events.id, ev.id))
        .returning()
        .all();
      const card = buildGameNightCard(updated, isPrivate);
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: card.text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: card.reply_markup,
      });
      await tgApi("answerCallbackQuery", {
        callback_query_id: cq.id,
        text: "📌 Игротека привязана к этому чату!",
      });
      return NextResponse.json({ ok: true });
    }

    if (data === "menu:pick" && chatId && msgId) {
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: "🎯 <b>Сколько человек за столом?</b>",
        parse_mode: "HTML",
        reply_markup: buildPickKeyboard(),
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data === "menu:app" && chatId) {
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      await sendAndroidAppQr(chatId, cq.from.id);
      return NextResponse.json({ ok: true });
    }

    // "pollwiz:" and "pollgo:" only exist on wizard messages sent by older versions: restart those
    if (/^(menu:poll$|pollwiz:|pollgo:)/.test(data) && chatId && msgId) {
      const card = buildPollWizardDateCard();
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: card.text,
        parse_mode: "HTML",
        reply_markup: card.reply_markup,
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("pollday:") && chatId && msgId) {
      const [, week, days] = data.split(":");
      const card = buildPollWizardDateCard(Number(week) || 0, parseSelectedDayOffsets(days || ""));
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: card.text,
        parse_mode: "HTML",
        reply_markup: card.reply_markup,
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("pollfull:")) {
      await tgApi("answerCallbackQuery", {
        callback_query_id: cq.id,
        text: `Для этих дней помещается не больше ${Number(data.split(":")[1])} вариантов времени`,
      });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("polltime:") && chatId && msgId) {
      const [, dayStr, fromStr, toStr] = data.split(":");
      const selected = parseSelectedDayOffsets(dayStr || "");
      if (selected.length === 0) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Выберите хотя бы один день" });
        return NextResponse.json({ ok: true });
      }
      const card = buildPollWizardTimeCard(
        selected,
        parseHourRange(fromStr, toStr, selected.length)
      );
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: card.text,
        parse_mode: "HTML",
        reply_markup: card.reply_markup,
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("pollmake:") && chatId && msgId) {
      const [, dayStr, fromStr, toStr] = data.split(":");
      const days = parseSelectedDayOffsets(dayStr || "").map((o) => pollDayFromOffset(o));
      const { from, to } = parseHourRange(fromStr, toStr, days.length);
      const ownerId = resolveDefaultOwnerId(cq.from.id);
      if (days.length === 0 || from === null || to === null || !ownerId) {
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Выберите дни, начало и конец диапазона времени",
        });
        return NextResponse.json({ ok: true });
      }

      const title = `Игротека ${days.length === 1 ? days[0].short : formatPollDays(days)}`;
      const slug = `night-${days[0].key}-${crypto.randomBytes(2).toString("hex")}`;
      const opts = buildDayTimePollOptions(days, hoursInRange(from, to));
      // Bots cannot edit a poll's text, so the live status is a message sent right before the poll
      const status = await tgApi<{ message_id: number }>("sendMessage", {
        chat_id: chatId,
        ...threadParam(threadId),
        text: `🎲 <b>${escapeHtml(title)}</b>`,
        parse_mode: "HTML",
      });
      const pollRes = await tgApi<{ poll?: TgPoll }>("sendPoll", {
        chat_id: chatId,
        ...threadParam(threadId),
        question: formatDayPollQuestion(days),
        options: opts,
        is_anonymous: false,
        allows_multiple_answers: true,
        allows_revoting: true,
      });
      if (!pollRes.ok || !pollRes.result?.poll?.id) {
        if (status.result) {
          await tgApi("deleteMessage", { chat_id: chatId, message_id: status.result.message_id });
        }
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Не удалось создать опрос" });
        return NextResponse.json({ ok: true });
      }

      const [created] = db
        .insert(events)
        .values({
          ownerId,
          slug,
          title,
          scheduledAt: moscowDateTime(days[0].key, `${from}:00`),
          targetPlayers: 2, // replaced by the voter count once 2+ people vote
          invitedPlayers: [formatTgHandle(cq.from)],
          telegramPollId: pollRes.result.poll.id,
          telegramChatId: String(chatId),
          telegramThreadId: threadId ?? null,
          telegramMessageId: status.result?.message_id ?? null,
          telegramPollOptions: opts,
          telegramAnswers: {},
        })
        .returning()
        .all();

      await syncTelegramCardMessage(created);
      // The wizard may be far up the chat; the status message above the poll replaces it
      const removed = await tgApi("deleteMessage", { chat_id: chatId, message_id: msgId });
      if (!removed.ok) {
        await tgApi("editMessageText", { chat_id: chatId, message_id: msgId, text: "📊 Опрос создан" });
      }
      const dmSent = await syncAdminGamePickerDm(created);
      await tgApi("answerCallbackQuery", {
        callback_query_id: cq.id,
        text: dmSent
          ? "📊 Опрос создан! Подбор игр — в личке с ботом"
          : "📊 Опрос создан! Напишите боту /start, чтобы получать подбор игр в личку",
      });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("admg:") && chatId && msgId) {
      const [, evIdStr, rawRange, pageStr, selRaw] = data.split(":");
      const ev = db.select().from(events).where(eq(events.id, Number(evIdStr))).get();
      if (!ev) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Игротека не найдена" });
        return NextResponse.json({ ok: true });
      }
      const range: AdminTimeRange =
        rawRange === "s" || rawRange === "m" || rawRange === "l" ? rawRange : "a";
      const page = Math.max(0, Number(pageStr) || 0);
      const selIds = (selRaw || "")
        .split(",")
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0);
      const [updated] = db
        .update(events)
        .set({ telegramAdminPicks: { range, page, ids: selIds } })
        .where(eq(events.id, ev.id))
        .returning()
        .all();
      const card = buildAdminGamePickerCard(updated);
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: card.text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: card.reply_markup,
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("admpoll:")) {
      const [, evIdStr, selRaw] = data.split(":");
      const ev = db.select().from(events).where(eq(events.id, Number(evIdStr))).get();
      if (!ev || !ev.telegramChatId) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Игротека не найдена" });
        return NextResponse.json({ ok: true });
      }
      const selIds = (selRaw || "")
        .split(",")
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0);
      const { candidates } = getPooledEligibleGames(ev, selIds);
      const chosen =
        selIds.length >= 2
          ? candidates.filter((c) => selIds.includes(c.game.id)).slice(0, 8)
          : candidates.slice(0, 6);
      if (chosen.length < 2) {
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Нужно минимум 2 подходящие игры",
        });
        return NextResponse.json({ ok: true });
      }
      const pollOptions = [
        ...chosen.map((c) => {
          const name = c.game.titleEn || c.game.titleRu;
          const em = gamePollOptionEmoji(c);
          const tEm = timeEmojiFor(c.game.playTimeMin);
          const pRange =
            c.effMax <= 2 ? "⚔️ Дуэль" : c.effMin === c.effMax ? `${c.effMin}P` : `${c.effMin}–${c.effMax}P`;
          return `${em} ${name} (${pRange} · ${tEm} ${c.game.playTimeMin}м)`.slice(0, 100);
        }),
        "🤷 Без разницы / N/A",
      ];
      const pollRes = await tgApi<{ poll?: TgPoll }>("sendPoll", {
        chat_id: ev.telegramChatId,
        ...threadParam(ev.telegramThreadId),
        question: `🎲 Во что играем? (${ev.targetPlayers}P · ${ev.title})`.slice(0, 290),
        options: pollOptions,
        is_anonymous: false,
        allows_multiple_answers: true,
      });
      if (pollRes.ok && pollRes.result?.poll?.id) {
        db.update(events)
          .set({
            telegramGamePollId: pollRes.result.poll.id,
            telegramGamePollGameIds: chosen.map((c) => c.game.id),
          })
          .where(eq(events.id, ev.id))
          .run();
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "📊 Опрос по играм отправлен в чат!",
        });
      } else {
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Не удалось отправить опрос",
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("pickp:") && chatId && msgId) {
      const parts = data.split(":");
      const count = Math.max(1, Math.min(12, Number(parts[1]) || 4));
      const page = Math.max(0, Number(parts[2]) || 0);
      const selIds = (parts[3] || "")
        .split(",")
        .map((x) => Number(x))
        .filter((n) => Number.isInteger(n) && n > 0);
      const res = buildPickForPlayersResult(count, isPrivate, page, selIds);
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: res.text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: res.reply_markup,
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("pick:") && chatId && msgId) {
      const count = Math.max(1, Math.min(12, Number(data.split(":")[1]) || 4));
      const res = buildPickForPlayersResult(count, isPrivate);
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: res.text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: res.reply_markup,
      });
      if (res.covers.length >= 2) {
        await tgApi("sendMediaGroup", {
          chat_id: chatId,
          media: res.covers.map((c, idx) => ({
            type: "photo",
            media: c.media,
            caption: idx === 0 ? res.text.slice(0, 1000) : c.caption.slice(0, 200),
            ...(idx === 0 ? { parse_mode: "HTML" } : {}),
          })),
        });
      } else if (res.covers.length === 1) {
        await tgApi("sendPhoto", {
          chat_id: chatId,
          photo: res.covers[0].media,
          caption: res.covers[0].caption,
        });
      }
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("pickpoll:") && chatId) {
      const parts = data.split(":");
      const count = Math.max(1, Math.min(12, Number(parts[1]) || 4));
      const selIds = (parts[2] || "")
        .split(",")
        .map((x) => Number(x))
        .filter((n) => Number.isInteger(n) && n > 0);
      const res = buildPickForPlayersResult(count, isPrivate, 0, selIds);
      const chosenPool =
        selIds.length >= 2
          ? res.matching.filter((m) => selIds.includes(m.game.id))
          : res.matching.slice(0, 6);
      const top = chosenPool.slice(0, 8);
      if (top.length < 2) {
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Нужно минимум 2 подходящие игры для опроса",
        });
        return NextResponse.json({ ok: true });
      }

      // Reuse chat's soonest upcoming Game Night, or auto-initiate a new one from this poll!
      let ev = findSoonestUpcomingEvent(chatId);
      let createdNew = false;
      if (!ev) {
        const ownerId = resolveDefaultOwnerId(cq.from.id);
        if (ownerId) {
          const label = count >= 6 ? "6+" : String(count);
          const cleanTitle = `Игротека на ${label}P`;
          const slug = `night-${count}p-${crypto.randomBytes(3).toString("hex")}`;
          const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
          const [inserted] = db
            .insert(events)
            .values({
              ownerId,
              slug,
              title: cleanTitle,
              scheduledAt,
              targetPlayers: count,
              invitedPlayers: [formatTgHandle(cq.from)],
              telegramChatId: String(chatId),
              telegramPollOptions: [],
              telegramAnswers: {},
            })
            .returning()
            .all();
          ev = inserted;
          createdNew = true;
        }
      }

      const pollOptions = [
        ...top.map((m) => {
          const name = m.game.titleEn || m.game.titleRu;
          const em = gamePollOptionEmoji(m);
          const tEm = timeEmojiFor(m.game.playTimeMin);
          const pRange =
            m.maxP <= 2
              ? "⚔️ Дуэль"
              : m.minP === m.maxP
                ? `${m.minP}P`
                : `${m.minP}–${m.maxP}P`;
          return `${em} ${name} (${pRange} · ${tEm} ${m.game.playTimeMin}м)`.slice(0, 100);
        }),
        "🤷 Без разницы / N/A",
      ];

      const pollRes = await tgApi<{ poll?: TgPoll }>("sendPoll", {
        chat_id: chatId,
        question: `🎲 Во что играем? (${count >= 6 ? "6+" : count}P${ev ? ` · ${ev.title}` : ""})`.slice(0, 290),
        options: pollOptions,
        is_anonymous: false,
        allows_multiple_answers: true,
      });

      if (pollRes.ok && pollRes.result?.poll?.id && ev) {
        const [updated] = db
          .update(events)
          .set({
            telegramGamePollId: pollRes.result.poll.id,
            telegramGamePollGameIds: top.map((m) => m.game.id),
            telegramChatId: String(chatId),
          })
          .where(eq(events.id, ev.id))
          .returning()
          .all();

        if (createdNew) {
          const card = buildGameNightCard(updated, isPrivate);
          const sent = await tgApi<{ message_id: number }>("sendMessage", {
            chat_id: chatId,
            text: card.text,
            parse_mode: "HTML",
            disable_web_page_preview: true,
            reply_markup: card.reply_markup,
          });
          if (sent.ok && sent.result?.message_id) {
            db.update(events)
              .set({ telegramMessageId: sent.result.message_id, telegramCardOnPoll: false })
              .where(eq(events.id, updated.id))
              .run();
          }
        }
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: createdNew
            ? "🎲 Игротека и опрос созданы!"
            : "📊 Опрос привязан к ближайшей игротеке!",
        });
      } else {
        await tgApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Не удалось создать опрос",
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (data.startsWith("attachpdf:") && chatId && msgId) {
      const [, gameIdStr, safeFile] = data.split(":");
      const gameId = Number(gameIdStr);
      if (!Number.isInteger(gameId) || !safeFile || !/^[a-z0-9._-]+\.pdf$/i.test(safeFile)) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Некорректный файл" });
        return NextResponse.json({ ok: true });
      }
      const g = db.select().from(games).where(eq(games.id, gameId)).get();
      if (!g) {
        await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "Игра не найдена" });
        return NextResponse.json({ ok: true });
      }
      const pdfUrl = `/api/rulebooks/files/${safeFile}`;
      const already = db
        .select({ id: rulebooks.id })
        .from(rulebooks)
        .where(and(eq(rulebooks.gameId, g.id), eq(rulebooks.urlOrPath, pdfUrl)))
        .get();
      if (!already) {
        db.insert(rulebooks)
          .values({
            gameId: g.id,
            language: g.titleRu ? "ru" : "en",
            category: "base",
            title: g.titleRu ? "Правила (PDF из Telegram)" : "Rulebook (PDF from Telegram)",
            type: "pdf",
            urlOrPath: pdfUrl,
          })
          .run();
      }
      await tgApi("editMessageText", {
        chat_id: chatId,
        message_id: msgId,
        text: `✅ PDF-правила прикреплены к игре <b>${escapeHtml(g.titleEn || g.titleRu || "Untitled")}</b>!`,
        parse_mode: "HTML",
      });
      await tgApi("answerCallbackQuery", { callback_query_id: cq.id, text: "PDF сохранён!" });
      return NextResponse.json({ ok: true });
    }

    await tgApi("answerCallbackQuery", { callback_query_id: cq.id });
    return NextResponse.json({ ok: true });
  }

  // 3. Zero-command poll auto-tracking!
  // Whenever anyone posts a non-bot poll in a chat, Polka auto-creates a Game Night & replies with a live card.
  if (update.message?.poll && !update.message.from?.is_bot) {
    const msg = update.message;
    const poll = msg.poll!;
    const alreadyBound = db
      .select({ id: events.id })
      .from(events)
      .where(eq(events.telegramPollId, poll.id))
      .get();

    if (!alreadyBound) {
      const ownerId = resolveDefaultOwnerId(msg.from?.id);
      if (ownerId) {
        const cleanTitle = (poll.question || "Game Night").trim().slice(0, 88);
        const slug = `${slugify(cleanTitle).slice(0, 26) || "night"}-${crypto
          .randomBytes(3)
          .toString("hex")}`;
        const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const [created] = db
          .insert(events)
          .values({
            ownerId,
            slug,
            title: cleanTitle,
            scheduledAt,
            targetPlayers: 2,
            invitedPlayers: [],
            telegramPollId: poll.id,
            telegramChatId: String(msg.chat.id),
            telegramPollOptions: poll.options.map((o) => o.text),
            telegramAnswers: {},
          })
          .returning()
          .all();

        // React 🎲 to the poll (best-effort)
        await tgApi("setMessageReaction", {
          chat_id: msg.chat.id,
          message_id: msg.message_id,
          reaction: [{ type: "emoji", emoji: "🎲" }],
        });

        const isPrivate = msg.chat.type === "private";
        const card = buildGameNightCard(created, isPrivate);
        const sent = await tgApi<{ message_id: number }>("sendMessage", {
          chat_id: msg.chat.id,
          reply_parameters: { message_id: msg.message_id },
          text: card.text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: card.reply_markup,
        });

        if (sent.ok && sent.result?.message_id) {
          db.update(events)
            .set({ telegramMessageId: sent.result.message_id, telegramCardOnPoll: false })
            .where(eq(events.id, created.id))
            .run();
        }
        await syncAdminGamePickerDm(created);
      }
    }
    return NextResponse.json({ ok: true });
  }

  // 3b. Forwarded or uploaded PDF document in private chat -> download real PDF & attach to a game!
  if (
    update.message?.document &&
    update.message.chat.type === "private" &&
    !update.message.from?.is_bot
  ) {
    const doc = update.message.document;
    const isPdf =
      (doc.mime_type || "").toLowerCase() === "application/pdf" ||
      (doc.file_name || "").toLowerCase().endsWith(".pdf");
    if (isPdf && (!doc.file_size || doc.file_size <= 20 * 1024 * 1024)) {
      const ownerId = resolveDefaultOwnerId(update.message.from?.id);
      const token = getTelegramBotToken() || "";
      if (ownerId && token) {
        const fileRes = await tgApi<{ file_path?: string }>("getFile", { file_id: doc.file_id });
        const filePath = fileRes.result?.file_path;
        if (fileRes.ok && filePath) {
          try {
            const dl = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`, {
              signal: AbortSignal.timeout(15000),
            });
            if (dl.ok) {
              const bytes = Buffer.from(await dl.arrayBuffer());
              if (bytes.length >= 4 && bytes.subarray(0, 4).toString("ascii") === "%PDF") {
                const uploadsDir = path.resolve(
                  /*turbopackIgnore: true*/ process.env.UPLOADS_DIR || "./data/uploads"
                );
                await fs.mkdir(/*turbopackIgnore: true*/ uploadsDir, { recursive: true });
                const safeFile = `tg-${crypto.randomBytes(6).toString("hex")}.pdf`;
                await fs.writeFile(
                  /*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ uploadsDir, safeFile),
                  bytes
                );

                const userGames = db
                  .select()
                  .from(games)
                  .where(and(eq(games.ownerId, ownerId), eq(games.isExpansion, false)))
                  .orderBy(desc(games.createdAt))
                  .all();

                const hay = `${doc.file_name || ""} ${update.message.caption || ""}`.toLowerCase();
                const ranked = [...userGames].sort((a, b) => {
                  const aHit =
                    hay.includes((a.titleRu || "").toLowerCase().slice(0, 6)) ||
                    hay.includes(a.titleEn.toLowerCase().slice(0, 6))
                      ? 0
                      : 1;
                  const bHit =
                    hay.includes((b.titleRu || "").toLowerCase().slice(0, 6)) ||
                    hay.includes(b.titleEn.toLowerCase().slice(0, 6))
                      ? 0
                      : 1;
                  return aHit - bHit;
                });

                const buttons = ranked.slice(0, 6).map((g) => [
                  {
                    text: `📎 ${(g.titleEn || g.titleRu || "Untitled").slice(0, 34)}`,
                    callback_data: `attachpdf:${g.id}:${safeFile}`,
                  },
                ]);

                await tgApi("sendMessage", {
                  chat_id: update.message.chat.id,
                  text: `📄 PDF <b>${escapeHtml(doc.file_name || "rules.pdf")}</b> загружен в Polka!\nВыберите игру, к которой прикрепить правила:`,
                  parse_mode: "HTML",
                  reply_markup: { inline_keyboard: buttons },
                });
                return NextResponse.json({ ok: true });
              }
            }
          } catch {
            // Fall through gracefully
          }
        }
      }
    }
  }

  // 3c. People chosen in the contact picker -> seat them at the game night
  if (update.message?.users_shared && update.message.chat.type === "private") {
    await handleSharedUsers(update.message.chat.id, update.message.from?.id, update.message.users_shared);
    return NextResponse.json({ ok: true });
  }

  // 4. Text commands (optional fallback — buttons are primary UX)
  if (update.message?.text) {
    const msg = update.message;
    const raw = msg.text!.trim();
    const isPrivate = msg.chat.type === "private";
    const msgThreadId = topicThreadId(msg);
    const [rawCmd, ...args] = raw.split(/\s+/);
    const cmd = rawCmd.toLowerCase().replace(/@[a-z0-9_]+$/i, "");

    // Manual override: reply `/polka <slug>` to bind a poll to an existing Game Night
    const replyPoll = msg.reply_to_message?.poll;
    if (replyPoll && cmd === "/polka") {
      const slug = args[0]?.replace(/^.*\/night\//, "").trim();
      if (slug) {
        const ev = db.select().from(events).where(eq(events.slug, slug)).get();
        if (ev) {
          const [updated] = db
            .update(events)
            .set({
              telegramPollId: replyPoll.id,
              telegramChatId: String(msg.chat.id),
              telegramPollOptions: replyPoll.options.map((o) => o.text),
            })
            .where(eq(events.id, ev.id))
            .returning()
            .all();
          const card = buildGameNightCard(updated, isPrivate);
          const sent = await tgApi<{ message_id: number }>("sendMessage", {
            chat_id: msg.chat.id,
            reply_parameters: { message_id: msg.message_id },
            text: card.text,
            parse_mode: "HTML",
            disable_web_page_preview: true,
            reply_markup: card.reply_markup,
          });
          if (sent.ok && sent.result?.message_id) {
            db.update(events)
              .set({ telegramMessageId: sent.result.message_id, telegramCardOnPoll: false })
              .where(eq(events.id, updated.id))
              .run();
          }
        }
      }
      return NextResponse.json({ ok: true });
    }

    const botUsername = getTelegramBotUsername().toLowerCase();
    const mentionsBot =
      Boolean(botUsername) &&
      !raw.startsWith("/") &&
      raw.toLowerCase().includes(`@${botUsername}`);

    const seatSlug = cmd === "/start" && isPrivate ? slugFromStartParam(args[0]) : null;
    if (seatSlug) {
      await sendContactPicker(msg.chat.id, msg.from?.id, seatSlug);
      return NextResponse.json({ ok: true });
    }

    if (mentionsBot || cmd === "/start" || cmd === "/menu" || cmd === "/polka") {
      const menu = buildMainMenuCard(isPrivate);
      await tgApi("sendMessage", {
        chat_id: msg.chat.id,
        ...threadParam(msgThreadId),
        text: menu.text,
        parse_mode: "HTML",
        reply_markup: menu.reply_markup,
      });
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/app" || cmd === "/android") {
      await sendAndroidAppQr(msg.chat.id, msg.from?.id);
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/tonight") {
      const latest = findSoonestUpcomingEvent(msg.chat.id);
      if (!latest) {
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text: "📅 Предстоящих игротек пока нет. Просто создайте опрос в чате — я сам его подхвачу!",
        });
      } else {
        const card = buildGameNightCard(latest, isPrivate);
        if (!isPrivate && latest.telegramChatId !== String(msg.chat.id)) {
          card.reply_markup.inline_keyboard.push([
            { text: "📌 Привязать к этому чату", callback_data: `bindchat:${latest.id}` },
          ]);
        }
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text: card.text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: card.reply_markup,
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/pick") {
      const n = Number(args[0]);
      if (Number.isInteger(n) && n >= 1 && n <= 12) {
        const res = buildPickForPlayersResult(n, isPrivate);
        if (res.covers.length >= 2) {
          await tgApi("sendMediaGroup", {
            chat_id: msg.chat.id,
            media: res.covers.map((c, idx) => ({
              type: "photo",
              media: c.media,
              caption: idx === 0 ? res.text.slice(0, 1000) : c.caption.slice(0, 200),
              ...(idx === 0 ? { parse_mode: "HTML" } : {}),
            })),
          });
        } else if (res.covers.length === 1) {
          await tgApi("sendPhoto", {
            chat_id: msg.chat.id,
            photo: res.covers[0].media,
            caption: res.covers[0].caption,
          });
        }
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text: res.text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: res.reply_markup,
        });
      } else {
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text: "🎯 <b>Сколько человек за столом?</b>",
          parse_mode: "HTML",
          reply_markup: buildPickKeyboard(),
        });
      }
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/poll") {
      const rest = args.join(" ").trim();
      if (!rest) {
        const card = buildPollWizardDateCard();
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          ...threadParam(msgThreadId),
          text: card.text,
          parse_mode: "HTML",
          reply_markup: card.reply_markup,
        });
        return NextResponse.json({ ok: true });
      }

      // Pattern 1: `/poll Question | Option 1 | Option 2` -> auto-adds N/A + emojis
      if (rest.includes("|")) {
        const parts = rest
          .split("|")
          .map((s) => s.trim())
          .filter(Boolean);
        if (parts.length >= 3) {
          const [question, ...rawOpts] = parts;
          const hasNa = rawOpts.some((o) => /(?:n\/a|не смогу|пас|нет)/i.test(o));
          const numEmojis = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣"];
          const opts = rawOpts
            .slice(0, hasNa ? 10 : 9)
            .map((o, idx) =>
              /^\p{Emoji}/u.test(o) ? o.slice(0, 100) : `${numEmojis[idx] || "🔹"} ${o}`.slice(0, 100)
            );
          if (!hasNa) opts.push("❌ N/A");
          await tgApi("sendPoll", {
            chat_id: msg.chat.id,
            ...threadParam(msgThreadId),
            question: `🎲 ${question}`.slice(0, 290),
            options: opts,
            is_anonymous: false,
            allows_multiple_answers: true,
          });
          return NextResponse.json({ ok: true });
        }
      }

      // Pattern 2: `/poll <date/day> 18-22` -> hourly time slots + N/A!
      const rangeMatch = rest.match(/(\d{1,2})(?::00)?\s*[-–—]\s*(\d{1,2})(?::00)?/);
      if (rangeMatch) {
        const startH = Number(rangeMatch[1]);
        const endH = Number(rangeMatch[2]);
        const titlePart = rest.replace(rangeMatch[0], "").trim() || "Игротека";
        const opts = buildHourlyPollOptions(startH, endH);
        await tgApi("sendPoll", {
          chat_id: msg.chat.id,
          ...threadParam(msgThreadId),
          question: `🎲 ${titlePart} — во сколько удобно?`.slice(0, 290),
          options: opts,
          is_anonymous: false,
          allows_multiple_answers: true,
        });
        return NextResponse.json({ ok: true });
      }

      // Fallback: open interactive poll wizard
      const card = buildPollWizardDateCard();
      await tgApi("sendMessage", {
        chat_id: msg.chat.id,
        text: card.text,
        parse_mode: "HTML",
        reply_markup: card.reply_markup,
      });
      return NextResponse.json({ ok: true });
    }

    if (cmd === "/rules" || cmd === "/score") {
      const query = args.join(" ").trim();
      const appUrl = getAppBaseUrl();
      if (!query) {
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text:
            cmd === "/rules"
              ? "📖 <b>Укажите название игры</b> (например: <code>/rules Root</code>) или выберите через поиск:"
              : "🧮 <b>Укажите название игры</b> (например: <code>/score Wingspan</code>) или выберите через поиск:",
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [
              [{ text: "🔎 Выбрать игру", switch_inline_query_current_chat: "" }],
            ],
          },
        });
        return NextResponse.json({ ok: true });
      }
      const matches = searchShelfGames(query, msg.from?.id, msg.from?.username).slice(0, 4);
      if (matches.length === 0) {
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text: `По запросу «${escapeHtml(query)}» игр на полке не найдено.`,
          parse_mode: "HTML",
        });
        return NextResponse.json({ ok: true });
      }
      if (cmd === "/score") {
        const rows = matches.map(({ game, ownerUsername }) => {
          const title = game.titleEn || game.titleRu;
          const url = `${appUrl}/games/${game.slug}/score?u=${ownerUsername}`;
          return [
            isPrivate
              ? { text: `🧮 ${title}`, web_app: { url } }
              : {
                  text: `🧮 ${title}`,
                  url: buildMiniAppUrl(`score_${ownerUsername}__${game.slug}`, url),
                },
          ];
        });
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text: "🧮 <b>Калькулятор счёта:</b>",
          parse_mode: "HTML",
          reply_markup: { inline_keyboard: rows },
        });
        return NextResponse.json({ ok: true });
      }

      const lines = ["📖 <b>Правила и видео-разборы:</b>"];
      const rows = matches.map(({ game, ownerUsername, rulebookUrl, youtubeUrl, ownedExpansions }, idx) => {
        const title = sanitizeEnRuText(game.titleEn || game.titleRu);
        const webGamePageUrl = `${appUrl}/u/${ownerUsername}?game=${encodeURIComponent(game.slug)}`;
        const gamePageUrl = buildMiniAppUrl(`game_${ownerUsername}__${game.slug}`, webGamePageUrl);
        const absRule = rulebookUrl
          ? rulebookUrl.startsWith("http")
            ? rulebookUrl
            : `${appUrl}${rulebookUrl}`
          : game.telegramUrl && /^https?:\/\/(t\.me|telegram\.me)\/[a-z0-9_]+\/\d+/i.test(game.telegramUrl)
            ? game.telegramUrl
            : gamePageUrl;
        const ytUrl = youtubeUrl || buildYouTubeRulesUrl(title);
        const expLine =
          ownedExpansions.length > 0
            ? `\n   🧩 Допы: ${ownedExpansions
                .slice(0, 5)
                .map((e) => `<a href="${escapeHtml(e.ruleUrl)}">${escapeHtml(e.title)}</a>`)
                .join(", ")}`
            : "";
        const tgLine = game.telegramUrl
          ? `\n   ✈️ <a href="${escapeHtml(game.telegramUrl)}">${escapeHtml(formatTelegramLinkLabel(game.telegramUrl))}</a>`
          : "";
        lines.push(`${idx + 1}. <b>${escapeHtml(title)}</b>${expLine}${tgLine}\n   ▶️ ${ytUrl}`);
        const row: Array<Record<string, unknown>> = [{ text: `📖 ${title.slice(0, 32)}`, url: absRule }];
        if (game.telegramUrl && game.telegramUrl !== absRule) {
          row.push({
            text: isTelegramPostUrl(game.telegramUrl) ? "✈️ Пост TG" : "✈️ TG",
            url: game.telegramUrl,
          });
        }
        return row;
      });

      const firstMatch = matches[0];
      const firstHasTgPost = isTelegramPostUrl(firstMatch.game.telegramUrl);
      const firstPreviewUrl =
        firstHasTgPost && !firstMatch.youtubeUrl
          ? firstMatch.game.telegramUrl!
          : firstMatch.youtubeUrl || buildYouTubeRulesUrl(firstMatch.game.titleRu || firstMatch.game.titleEn);
      await tgApi("sendMessage", {
        chat_id: msg.chat.id,
        text: lines.join("\n"),
        parse_mode: "HTML",
        link_preview_options: {
          is_disabled: false,
          url: firstPreviewUrl,
          show_above_text: firstHasTgPost && !firstMatch.youtubeUrl,
        },
        reply_markup: { inline_keyboard: rows },
      });
      return NextResponse.json({ ok: true });
    }
  }

  // 5. Sync poll option texts when poll state updates
  if (update.poll) {
    const ev = db
      .select()
      .from(events)
      .where(eq(events.telegramPollId, update.poll.id))
      .get();
    if (ev) {
      db.update(events)
        .set({ telegramPollOptions: update.poll.options.map((o) => o.text) })
        .where(eq(events.id, ev.id))
        .run();
    }
    return NextResponse.json({ ok: true });
  }

  // 6. Live poll_answer updates (gathering poll OR follow-up game poll)
  if (update.poll_answer && update.poll_answer.user) {
    const ans = update.poll_answer;
    const tgUser = ans.user!;
    const handle = formatTgHandle(tgUser);

    // 6a. Gathering poll answer -> sync attendees, targetPlayers, RSVPs & live card
    const ev = db
      .select()
      .from(events)
      .where(eq(events.telegramPollId, ans.poll_id))
      .get();

    if (ev) {
      const nextAnswers: Record<string, { username: string; optionIds: number[] }> = {
        ...(ev.telegramAnswers || {}),
      };
      if (ans.option_ids.length === 0) {
        delete nextAnswers[String(tgUser.id)];
      } else {
        nextAnswers[String(tgUser.id)] = {
          username: handle,
          optionIds: ans.option_ids,
        };
      }

      const before = summarizeGatheringPoll(ev);
      const summary = summarizeGatheringPoll({ ...ev, telegramAnswers: nextAnswers });
      const activePlayers = summary.going.map((v) => v.username);
      const seated = handSeatedNames(ev.id);
      const mergedPlayers = Array.from(
        new Map(
          [
            ...(ev.invitedPlayers || []).filter(
              (p) => !p.startsWith("@") || seated.has(p.toLowerCase())
            ),
            ...activePlayers,
          ].map((p) => [p.toLowerCase(), p])
        ).values()
      );
      const nextTargetPlayers = activePlayers.length > 1 ? activePlayers.length : ev.targetPlayers;

      // Move the event only when the poll result changed, so manual edits on the site survive
      const pollMoved =
        ev.status === "open" &&
        ((summary.dateKey && summary.dateKey !== before.dateKey) ||
          (summary.time && summary.time !== before.time));
      const scheduledAt = pollMoved ? resolveScheduledAt(ev.scheduledAt, summary) : ev.scheduledAt;
      const shiftMs = scheduledAt.getTime() - ev.scheduledAt.getTime();

      const [updated] = db
        .update(events)
        .set({
          telegramAnswers: nextAnswers,
          invitedPlayers: mergedPlayers,
          targetPlayers: nextTargetPlayers,
          scheduledAt,
          endsAt: ev.endsAt ? new Date(ev.endsAt.getTime() + shiftMs) : null,
        })
        .where(eq(events.id, ev.id))
        .returning()
        .all();

      db.delete(eventRsvps)
        .where(and(eq(eventRsvps.eventId, ev.id), like(eventRsvps.guestToken, "tg-poll-%")))
        .run();
      for (const voter of summary.going) {
        if (seated.has(voter.username.toLowerCase())) continue;
        db.insert(eventRsvps)
          .values({
            eventId: ev.id,
            guestName: voter.username,
            guestToken: `tg-poll-${voter.id}`,
            status: "going",
          })
          .onConflictDoNothing()
          .run();
      }

      await syncTelegramCardMessage(updated);
      await syncAdminGamePickerDm(updated);
      return NextResponse.json({ ok: true });
    }

    // 6b. Follow-up game-choice poll answer -> sync eventVotes & live card
    const gamePollEv = db
      .select()
      .from(events)
      .where(eq(events.telegramGamePollId, ans.poll_id))
      .get();

    if (gamePollEv) {
      // Polls sent before the option order was stored fall back to the current ranking
      const optionGameIds =
        gamePollEv.telegramGamePollGameIds.length > 0
          ? gamePollEv.telegramGamePollGameIds
          : getPooledEligibleGames(gamePollEv)
              .candidates.slice(0, 6)
              .map((c) => c.game.id);
      const guestToken = `tg-user-${tgUser.id}`;

      db.delete(eventVotes)
        .where(and(eq(eventVotes.eventId, gamePollEv.id), eq(eventVotes.guestToken, guestToken)))
        .run();

      for (const optIdx of ans.option_ids) {
        const gameId = optionGameIds[optIdx];
        const exists =
          gameId && db.select({ id: games.id }).from(games).where(eq(games.id, gameId)).get();
        if (exists) {
          db.insert(eventVotes)
            .values({
              eventId: gamePollEv.id,
              gameId,
              guestName: handle,
              guestToken,
            })
            .onConflictDoNothing()
            .run();
        }
      }

      await syncTelegramCardMessage(gamePollEv);
    }
  }

  return NextResponse.json({ ok: true });
}
