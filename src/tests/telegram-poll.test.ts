import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createSqliteDb } from "../db/index";
import { events, games, users } from "../db/schema";
import { POST } from "../app/api/telegram/webhook/route";
import {
  buildDayTimePollOptions,
  formatDayPollQuestion,
  formatPollDays,
  parseSelectedDayOffsets,
  parseSelectedHours,
  pollDayFromOffset,
  resolveScheduledAt,
  summarizeGatheringPoll,
} from "../lib/telegram-poll";

const NOW = Date.parse("2026-12-23T09:00:00Z");
const day = (offset: number) => pollDayFromOffset(offset, NOW);

function poll(options: string[], votes: number[][], title = "Игротека") {
  return summarizeGatheringPoll({
    title,
    createdAt: new Date(NOW),
    telegramPollOptions: options,
    telegramAnswers: Object.fromEntries(
      votes.map((optionIds, i) => [String(i + 1), { username: `@u${i + 1}`, optionIds }])
    ),
  });
}

describe("gathering poll logic", () => {
  it("selects no day by default", () => {
    expect(parseSelectedDayOffsets("")).toEqual([]);
    expect(parseSelectedDayOffsets("0,3,3,x")).toEqual([0, 3]);
  });

  it("puts days and time slots in one poll within Telegram's 12-option limit", () => {
    expect(buildDayTimePollOptions([day(2), day(3)], [15, 18, 20])).toEqual([
      "📅 Пт 25.12", "📅 Сб 26.12", "🕒 15:00", "🕕 18:00", "🕗 20:00", "❌ N/A",
    ]);
    expect(buildDayTimePollOptions([day(2)], [18])).toEqual(["🕕 18:00", "❌ N/A"]);
    const week = [0, 1, 2, 3, 4, 5, 6].map(day);
    const hours = parseSelectedHours("10,11,12,13,14,15", week.length);
    expect(hours).toHaveLength(4);
    expect(buildDayTimePollOptions(week, hours)).toHaveLength(12);
    expect(parseSelectedHours("", 1)).toEqual([]);
  });

  it("collapses consecutive days into ranges", () => {
    // offset 8 = 31.12, 9 = 1.01, 10 = 2.01
    expect(formatPollDays([8, 9].map(day))).toBe("31.12 - 1.01");
    expect(formatPollDays([8, 9, 10].map(day))).toBe("31.12 - 2.01");
    expect(formatPollDays([9, 10].map(day))).toBe("1 - 2.01");
    expect(formatPollDays([2, 4].map(day))).toBe("25.12/27.12");
    expect(formatPollDays([2, 9, 10].map(day))).toBe("25.12, 1 - 2.01");
    expect(formatDayPollQuestion([8, 9].map(day))).toBe("🎲 Настолки 31.12 - 1.01?");
    expect(formatDayPollQuestion([day(9)])).toBe("🎲 Настолки в пятницу, 1.01?");
  });

  const opts = ["📅 Пт 25.12", "📅 Сб 26.12", "🕕 18:00", "🕖 19:00", "❌ N/A"];

  it("needs more than one vote and ignores N/A voters", () => {
    expect(poll(opts, [[0, 2], [4]])).toMatchObject({ dateKey: null, time: null });
    expect(poll(opts, [[0, 2], [4]]).going).toHaveLength(1);
  });

  it("takes the soonest agreed date and the most popular time on it", () => {
    // Saturday has more votes, but Friday is sooner and has two
    const s = poll(opts, [[0, 1, 3], [0, 3], [1, 2], [1, 2], [1, 2]]);
    expect(s).toMatchObject({ dateKey: "2026-12-25", dateLabel: "Пт 25.12", time: "19:00" });
    expect(poll(opts, [[0, 2, 3], [0, 2, 3]]).time).toBe("18:00");
  });

  it("reads a single day from the title and rolls dates into the next year", () => {
    expect(poll(["🕕 18:00", "❌ N/A"], [[0], [0]], "Игротека Пт 25.12")).toMatchObject({
      dateKey: "2026-12-25",
      time: "18:00",
    });
    expect(poll(["📅 Сб 02.01"], [[0], [0]]).dateKey).toBe("2027-01-02");
  });

  it("schedules in Moscow time and keeps the part without agreement", () => {
    const current = new Date("2026-12-25T15:00:00Z");
    const base = { going: [], dateLabel: null };
    expect(resolveScheduledAt(current, { ...base, dateKey: "2026-12-26", time: null }).toISOString()).toBe(
      "2026-12-26T15:00:00.000Z"
    );
  });
});

describe("telegram webhook poll flow", () => {
  let calls: Array<{ method: string; body: Record<string, any> }>;

  beforeEach(() => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
    calls = [];
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
      const method = String(url).split("/").pop()!;
      calls.push({ method, body: JSON.parse(init.body) });
      const result = method === "sendPoll" ? { message_id: 78, poll: { id: "poll-1" } } : { message_id: 79 };
      return new Response(JSON.stringify({ ok: true, result }));
    });
    globalThis.__polkaDb = createSqliteDb(":memory:");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    globalThis.__polkaDb = undefined;
  });

  const send = (update: unknown) =>
    POST(new Request("http://localhost/api/telegram/webhook", { method: "POST", body: JSON.stringify(update) }));
  const press = (data: string) =>
    send({
      callback_query: {
        id: "cq",
        from: { id: 1, username: "ann" },
        message: { message_id: 77, chat: { id: -100, type: "group" } },
        data,
      },
    });
  const vote = (id: number, option_ids: number[]) =>
    send({ poll_answer: { poll_id: "poll-1", user: { id, username: `u${id}` }, option_ids } });
  const lastEdit = () => calls.filter((c) => c.method === "editMessageText").at(-1)!.body;

  it("keeps live status on the poll itself and DMs the creator, with cumulative expansion player counts", async () => {
    const db = globalThis.__polkaDb!;
    const [owner] = db.insert(users).values({ username: "ann", displayName: "Ann", telegramId: "1" }).returning().all();
    const [base] = db
      .insert(games)
      .values({ ownerId: owner.id, slug: "cosmic", titleEn: "Cosmic", minPlayers: 2, maxPlayers: 5 })
      .returning()
      .all();
    for (const n of [1, 2]) {
      db.insert(games)
        .values({
          ownerId: owner.id,
          slug: `exp-${n}`,
          titleEn: `Expansion ${n}`,
          minPlayers: 2,
          maxPlayers: 6,
          isExpansion: true,
          parentGameId: base.id,
        })
        .run();
    }

    const [duel] = db
      .insert(games)
      .values({ ownerId: owner.id, slug: "duel", titleEn: "7 Wonders Duel", minPlayers: 1, maxPlayers: 2, playTimeMin: 30 })
      .returning()
      .all();

    await press("menu:poll");
    expect(JSON.stringify(lastEdit())).not.toMatch(/👥|игроков/);
    expect(JSON.stringify(lastEdit())).not.toContain("✅");
    expect(JSON.stringify(lastEdit())).not.toContain("Вся эта неделя");

    await press("polltime:2,3");
    expect(JSON.stringify(lastEdit())).not.toContain("pollmake");
    await press("polltime:2,3:18,19");
    expect(JSON.stringify(lastEdit())).toContain("pollmake:2,3:18,19");
    // Longest possible selections must stay within Telegram's 64-byte callback limit
    await press("polltime:364,365,366,367,368,369,370:10,11,12,13");
    await press("polltime:369,370:10,11,12,13,14,15,16,17,18");
    await press("pollmake:2,3:18,19,20");
    const sent = calls.find((c) => c.method === "sendPoll")!.body;
    expect(sent.allows_multiple_answers).toBe(true);
    expect(sent.options).toHaveLength(6);
    const dms = () => calls.filter((c) => c.method === "sendMessage" && String(c.body.chat_id) === "1");

    expect(sent.reply_markup.inline_keyboard.flat().map((b: { text: string }) => b.text)).toEqual(["🎲 Polka"]);
    // The wizard message is removed and no separate card is posted to the group
    expect(calls.find((c) => c.method === "deleteMessage")!.body.message_id).toBe(77);
    expect(calls.some((c) => c.method === "sendMessage" && c.body.chat_id === -100)).toBe(false);
    // The creator gets a DM right away, without an assumed player count
    expect(dms()).toHaveLength(1);
    expect(dms()[0].body.text).toContain("Ждём голоса");
    expect(dms()[0].body.text).not.toContain("2P");

    const pollButtons = () => {
      const edit = calls.filter((c) => c.method === "editMessageReplyMarkup").at(-1)!.body;
      expect(edit).toMatchObject({ chat_id: "-100", message_id: 78 });
      return edit.reply_markup.inline_keyboard.flat().map((b: { text: string }) => b.text);
    };
    await vote(1, [0, 3]);
    expect(pollButtons()).toEqual(["🎲 Polka"]);
    await vote(2, [0, 3]);
    await vote(3, [5]);
    expect(pollButtons()).toEqual([
      "👥 Количество игроков: 2",
      `📅 ${pollDayFromOffset(2).short}`,
      "🕖 19:00",
      "🎲 Polka",
    ]);

    // The same DM is then updated with games for the voted player count
    expect(dms()).toHaveLength(1);
    const dm = lastEdit();
    expect(dm).toMatchObject({ chat_id: "1", message_id: 79 });
    expect(dm.text).toContain("Подходят на 2P");
    expect(dm.text).toContain("⚔️ Дуэль");
    expect(dm.text).toContain("2–7P");
    const dmButtons = dm.reply_markup.inline_keyboard.flat().map((b: { text: string }) => b.text);
    expect(dmButtons).toContain("1. 7 Wonders Duel");
    expect(dmButtons.some((b: string) => /^\d+$/.test(b))).toBe(false);
    // Admin filters by time range in DM and sends game poll to group chat
    const ev = db.select().from(events).where(eq(events.telegramPollId, "poll-1")).get()!;
    expect(ev.scheduledAt.toISOString()).toBe(`${pollDayFromOffset(2).key}T16:00:00.000Z`);
    await send({
      callback_query: {
        id: "cq-dm",
        from: { id: 1, username: "ann" },
        message: { message_id: 79, chat: { id: 1, type: "private" } },
        data: `admg:${ev.id}:s:0:${duel.id},${base.id}`,
      },
    });
    const dmEdit = calls.filter((c) => c.method === "editMessageText" && c.body.message_id === 79).at(-1)!.body;
    expect(dmEdit.text).toContain("7 Wonders Duel");
    expect(dmEdit.text).not.toContain("Cosmic");

    await send({
      callback_query: {
        id: "cq-send",
        from: { id: 1, username: "ann" },
        message: { message_id: 79, chat: { id: 1, type: "private" } },
        data: `admpoll:${ev.id}:${duel.id},${base.id}`,
      },
    });
    const gamePoll = calls.filter((c) => c.method === "sendPoll").at(-1)!.body;
    expect(gamePoll.chat_id).toBe("-100");
    expect(gamePoll.options.some((o: string) => o.includes("⚔️ Дуэль"))).toBe(true);

    for (const c of calls) {
      for (const b of (c.body.reply_markup?.inline_keyboard || []).flat()) {
        if (b.callback_data) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
      }
    }
  });
});
