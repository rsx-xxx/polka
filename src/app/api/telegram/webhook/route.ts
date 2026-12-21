import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, like } from "drizzle-orm";
import { db } from "@/db";
import { eventRsvps, events, eventVotes, games, rulebooks, users, type Game } from "@/db/schema";
import { slugify } from "@/lib/utils";
import {
  buildGameNightCard,
  buildMainMenuCard,
  buildYouTubeRulesUrl,
  escapeHtml,
  getAppBaseUrl,
  getPooledEligibleGames,
  getTelegramBotUsername,
  resolvePublicCoverUrl,
  syncTelegramCardMessage,
  tgApi,
  timingSafeSecretEqual,
} from "@/lib/telegram";

interface TgUser {
  id: number;
  is_bot?: boolean;
  username?: string;
  first_name?: string;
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

interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: { id: number; type: string; title?: string };
  text?: string;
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
    chat: { id: number; type: string };
  };
  data?: string;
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
    .select({ username: users.username })
    .from(users)
    .where(eq(users.telegramId, String(u.id)))
    .get();
  if (linked) return `@${linked.username}`;
  if (u.username) return `@${u.username}`;
  return u.first_name || `tg_${u.id}`;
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

function buildPickForPlayersResult(count: number, isPrivate: boolean): {
  text: string;
  covers: Array<{ media: string; caption: string }>;
  reply_markup: { inline_keyboard: Array<Array<Record<string, unknown>>> };
} {
  const appUrl = getAppBaseUrl();
  const ownerId = resolveDefaultOwnerId();
  if (!ownerId) {
    return {
      text: "Полка пока пустая.",
      covers: [],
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
      const minP = Math.min(g.minPlayers, ...exps.map((e) => e.minPlayers));
      const maxP = Math.max(g.maxPlayers, ...exps.map((e) => e.maxPlayers));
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

  const label = count >= 6 ? "6+" : String(count);
  const lines = [`🎯 <b>Игры на ${label} игроков (${matching.length}):</b>`, ``];
  const covers: Array<{ media: string; caption: string }> = [];
  for (const m of matching.slice(0, 6)) {
    const title = m.game.titleRu || m.game.titleEn;
    const star = m.isBest ? " ⭐" : "";
    lines.push(
      `• <b>${escapeHtml(title)}</b>${star} — ${m.minP}–${m.maxP}P · ${m.game.playTimeMin}м · W ${m.game.weight.toFixed(1)}`
    );
    const cov = resolvePublicCoverUrl(m.game.coverUrl);
    if (cov) {
      covers.push({
        media: cov,
        caption: `${title}${star} · ${m.minP}–${m.maxP}P · ${m.game.playTimeMin}м`,
      });
    }
  }
  if (matching.length === 0) {
    lines.push(`<i>Подходящих игр на полке не найдено.</i>`);
  }

  const shelfUrl = owner ? `${appUrl}/u/${owner.username}` : appUrl;
  const openBtn: Record<string, unknown> = isPrivate
    ? { text: "🎲 Открыть полку", web_app: { url: shelfUrl } }
    : { text: "🎲 Открыть полку", url: shelfUrl };

  return {
    text: lines.join("\n"),
    covers,
    reply_markup: {
      inline_keyboard: [
        [
          { text: count === 2 ? "• 2P •" : "2P", callback_data: "pick:2" },
          { text: count === 3 ? "• 3P •" : "3P", callback_data: "pick:3" },
          { text: count === 4 ? "• 4P •" : "4P", callback_data: "pick:4" },
          { text: count === 5 ? "• 5P •" : "5P", callback_data: "pick:5" },
          { text: count >= 6 ? "• 6P+ •" : "6P+", callback_data: "pick:6" },
        ],
        [openBtn, { text: "← Меню", callback_data: "menu:home" }],
      ],
    },
  };
}

function searchShelfGames(query: string): Array<{
  game: Game;
  ownerUsername: string;
  rulebookUrl: string | null;
}> {
  const q = query.trim().toLowerCase();
  const baseGames = db
    .select()
    .from(games)
    .where(and(eq(games.isExpansion, false), eq(games.isOwned, true)))
    .orderBy(desc(games.bggRating))
    .all();

  const filtered = q
    ? baseGames.filter(
        (g) =>
          g.titleEn.toLowerCase().includes(q) ||
          (g.titleRu || "").toLowerCase().includes(q) ||
          g.slug.toLowerCase().includes(q)
      )
    : baseGames;

  const ownerMap = new Map(
    db
      .select({ id: users.id, username: users.username })
      .from(users)
      .all()
      .map((u) => [u.id, u.username])
  );
  const allRbs = db.select().from(rulebooks).all();
  const rbByGame = new Map<number, string>();
  for (const rb of allRbs) {
    if (!rb.urlOrPath || /google\.com\/search/i.test(rb.urlOrPath)) continue;
    if (!rbByGame.has(rb.gameId) || rb.language === "ru") {
      rbByGame.set(rb.gameId, rb.urlOrPath);
    }
  }

  return filtered.slice(0, 12).map((g) => ({
    game: g,
    ownerUsername: ownerMap.get(g.ownerId) || "rsx",
    rulebookUrl: rbByGame.get(g.id) || null,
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

  // 1. Inline mode: `@rsx_tg_bot <game>` in any chat — with box cover thumbnails, readable rules & YouTube!
  if (update.inline_query) {
    const iq = update.inline_query;
    const appUrl = getAppBaseUrl();
    const matches = searchShelfGames(iq.query);

    const results = matches.map(({ game, ownerUsername, rulebookUrl }) => {
      const title = game.titleRu || game.titleEn;
      const absRuleUrl = rulebookUrl
        ? rulebookUrl.startsWith("http")
          ? rulebookUrl
          : `${appUrl}${rulebookUrl}`
        : game.telegramUrl || `${appUrl}/u/${ownerUsername}?game=${encodeURIComponent(game.slug)}`;
      const ytUrl = buildYouTubeRulesUrl(title);
      const scoreUrl = `${appUrl}/games/${game.slug}/score?u=${ownerUsername}`;
      const coverUrl = resolvePublicCoverUrl(game.coverUrl);

      const msgLines = [
        `🎲 <b>${escapeHtml(title)}</b>${
          game.titleRu && game.titleEn !== game.titleRu
            ? ` <i>(${escapeHtml(game.titleEn)})</i>`
            : ""
        }`,
        `👥 ${game.minPlayers}–${game.maxPlayers}P · ⏱ ${game.playTimeMin}м · ⚖️ ${game.weight.toFixed(1)}${
          game.bggRating ? ` · ⭐ ${game.bggRating.toFixed(1)}` : ""
        }`,
      ];
      if (game.taglineRu || game.taglineEn) {
        msgLines.push(``, escapeHtml((game.taglineRu || game.taglineEn || "").slice(0, 180)));
      }
      msgLines.push(
        ``,
        `📖 <a href="${escapeHtml(absRuleUrl)}">Читать правила</a> · ▶️ <a href="${escapeHtml(ytUrl)}">Видео-правила на YouTube</a>`
      );

      const row1: Array<Record<string, unknown>> = [
        { text: "📖 Правила", url: absRuleUrl },
        { text: "▶️ YouTube", url: ytUrl },
      ];
      const row2: Array<Record<string, unknown>> = [
        { text: "🧮 Счёт", url: scoreUrl },
        { text: "🎲 Polka", url: `${appUrl}/u/${ownerUsername}` },
      ];

      return {
        type: "article",
        id: `game-${game.id}`,
        title,
        description: `${game.minPlayers}–${game.maxPlayers}P · ${game.playTimeMin}m · W ${game.weight.toFixed(1)}`,
        ...(coverUrl ? { thumbnail_url: coverUrl } : {}),
        input_message_content: {
          message_text: msgLines.join("\n"),
          parse_mode: "HTML",
          disable_web_page_preview: false,
        },
        reply_markup: { inline_keyboard: [row1, row2] },
      };
    });

    await tgApi("answerInlineQuery", {
      inline_query_id: iq.id,
      results,
      cache_time: 15,
    });
    return NextResponse.json({ ok: true });
  }

  // 2. Interactive inline button callbacks (Buttons > slash commands)
  if (update.callback_query) {
    const cq = update.callback_query;
    const data = cq.data || "";
    const chatId = cq.message?.chat.id;
    const msgId = cq.message?.message_id;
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

      const pollOptions = top.map((c) => {
        const name = c.game.titleRu || c.game.titleEn;
        return `${name}${c.isBest ? " ⭐" : ""} (${c.game.playTimeMin}м)`.slice(0, 100);
      });

      const pollRes = await tgApi<{ poll?: TgPoll }>("sendPoll", {
        chat_id: chatId,
        question: `🎲 Во что играем? (${ev.targetPlayers}P · ${ev.title})`.slice(0, 290),
        options: pollOptions,
        is_anonymous: false,
        allows_multiple_answers: true,
      });

      if (pollRes.ok && pollRes.result?.poll?.id) {
        db.update(events)
          .set({ telegramGamePollId: pollRes.result.poll.id })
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
        .set({ telegramChatId: String(chatId), telegramMessageId: msgId })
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
            .set({ telegramMessageId: sent.result.message_id })
            .where(eq(events.id, created.id))
            .run();
        }
      }
    }
    return NextResponse.json({ ok: true });
  }

  // 4. Text commands (optional fallback — buttons are primary UX)
  if (update.message?.text) {
    const msg = update.message;
    const raw = msg.text!.trim();
    const isPrivate = msg.chat.type === "private";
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
              .set({ telegramMessageId: sent.result.message_id })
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

    if (mentionsBot || cmd === "/start" || cmd === "/menu" || cmd === "/polka") {
      const menu = buildMainMenuCard(isPrivate);
      await tgApi("sendMessage", {
        chat_id: msg.chat.id,
        text: menu.text,
        parse_mode: "HTML",
        reply_markup: menu.reply_markup,
      });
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

    if (cmd === "/rules" || cmd === "/score") {
      const query = args.join(" ");
      const appUrl = getAppBaseUrl();
      const matches = searchShelfGames(query).slice(0, 4);
      if (matches.length === 0) {
        await tgApi("sendMessage", {
          chat_id: msg.chat.id,
          text: "Игр по запросу не найдено.",
        });
        return NextResponse.json({ ok: true });
      }
      if (cmd === "/score") {
        const rows = matches.map(({ game, ownerUsername }) => {
          const title = game.titleRu || game.titleEn;
          const url = `${appUrl}/games/${game.slug}/score?u=${ownerUsername}`;
          return [
            isPrivate
              ? { text: `🧮 ${title}`, web_app: { url } }
              : { text: `🧮 ${title}`, url },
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

      const lines = ["📖 <b>Правила и видео-разборы:</b>", ""];
      const rows = matches.map(({ game, ownerUsername, rulebookUrl }) => {
        const title = game.titleRu || game.titleEn;
        const absRule = rulebookUrl
          ? rulebookUrl.startsWith("http")
            ? rulebookUrl
            : `${appUrl}${rulebookUrl}`
          : game.telegramUrl || `${appUrl}/u/${ownerUsername}?game=${encodeURIComponent(game.slug)}`;
        const ytUrl = buildYouTubeRulesUrl(title);
        lines.push(
          `• <b>${escapeHtml(title)}</b> — <a href="${escapeHtml(absRule)}">Читать правила</a> · <a href="${escapeHtml(ytUrl)}">YouTube</a>`
        );
        return [
          { text: `📖 ${title.slice(0, 22)}`, url: absRule },
          { text: "▶️ YouTube", url: ytUrl },
        ];
      });

      await tgApi("sendMessage", {
        chat_id: msg.chat.id,
        text: lines.join("\n"),
        parse_mode: "HTML",
        disable_web_page_preview: false,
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

      const activePlayers = Object.values(nextAnswers).map((a) => a.username);
      const mergedPlayers = Array.from(
        new Map(
          [...(ev.invitedPlayers || []).filter((p) => !p.startsWith("@")), ...activePlayers].map(
            (p) => [p.toLowerCase(), p]
          )
        ).values()
      );
      const nextTargetPlayers = Math.max(2, activePlayers.length || ev.targetPlayers);

      const [updated] = db
        .update(events)
        .set({
          telegramAnswers: nextAnswers,
          invitedPlayers: mergedPlayers,
          targetPlayers: nextTargetPlayers,
        })
        .where(eq(events.id, ev.id))
        .returning()
        .all();

      db.delete(eventRsvps)
        .where(and(eq(eventRsvps.eventId, ev.id), like(eventRsvps.guestToken, "tg-poll-%")))
        .run();
      for (const [uid, info] of Object.entries(nextAnswers)) {
        db.insert(eventRsvps)
          .values({
            eventId: ev.id,
            guestName: info.username,
            guestToken: `tg-poll-${uid}`,
            status: "going",
          })
          .onConflictDoNothing()
          .run();
      }

      await syncTelegramCardMessage(updated);
      return NextResponse.json({ ok: true });
    }

    // 6b. Follow-up game-choice poll answer -> sync eventVotes & live card
    const gamePollEv = db
      .select()
      .from(events)
      .where(eq(events.telegramGamePollId, ans.poll_id))
      .get();

    if (gamePollEv) {
      const { candidates } = getPooledEligibleGames(gamePollEv);
      const top = candidates.slice(0, 6);
      const guestToken = `tg-user-${tgUser.id}`;

      db.delete(eventVotes)
        .where(and(eq(eventVotes.eventId, gamePollEv.id), eq(eventVotes.guestToken, guestToken)))
        .run();

      for (const optIdx of ans.option_ids) {
        const picked = top[optIdx];
        if (picked) {
          db.insert(eventVotes)
            .values({
              eventId: gamePollEv.id,
              gameId: picked.game.id,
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
