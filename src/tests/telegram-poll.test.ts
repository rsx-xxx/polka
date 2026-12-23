import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createSqliteDb } from "../db/index";
import { eventVotes, events, games, users } from "../db/schema";
import { POST } from "../app/api/telegram/webhook/route";
import {
  buildDayTimePollOptions,
  formatDayPollQuestion,
  formatPollDays,
  hoursInRange,
  parseHourRange,
  parseSelectedDayOffsets,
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
    expect(buildDayTimePollOptions(week, hoursInRange(18, 21))).toHaveLength(12);
  });

  it("accepts only complete time ranges that fit in the poll", () => {
    expect(hoursInRange(18, 21)).toEqual([18, 19, 20, 21]);
    expect(parseHourRange()).toEqual({ from: null, to: null });
    expect(parseHourRange("18", "20")).toEqual({ from: 18, to: 20 });
    expect(parseHourRange("18", "18")).toEqual({ from: 18, to: null });
    expect(parseHourRange("18", "22", 7)).toEqual({ from: 18, to: null });
    expect(parseHourRange("18,19")).toEqual({ from: null, to: null });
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
      const nth = calls.filter((c) => c.method === method).length;
      const isDm = String(calls.at(-1)!.body.chat_id) === "1";
      const result =
        method === "sendPoll"
          ? { message_id: 90 + nth, poll: { id: `poll-${nth}` } }
          : { message_id: isDm ? 79 : 78 };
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
        message: { message_id: 77, message_thread_id: 42, is_topic_message: true, chat: { id: -100, type: "supergroup" } },
        data,
      },
    });
  const vote = (id: number, option_ids: number[]) =>
    send({ poll_answer: { poll_id: "poll-1", user: { id, username: `u${id}` }, option_ids } });
  const lastEdit = () => calls.filter((c) => c.method === "editMessageText").at(-1)!.body;

  it("keeps live status above the poll and DMs the creator, with cumulative expansion player counts", async () => {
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

    const [big] = db
      .insert(games)
      .values({ ownerId: owner.id, slug: "big", titleEn: "Big Three", minPlayers: 3, maxPlayers: 6 })
      .returning()
      .all();

    await press("menu:poll");
    expect(JSON.stringify(lastEdit())).not.toMatch(/👥|игроков/);
    expect(JSON.stringify(lastEdit())).not.toContain("✅");
    expect(JSON.stringify(lastEdit())).not.toContain("Вся эта неделя");

    await press("polltime:2,3");
    expect(JSON.stringify(lastEdit())).not.toContain("pollmake");
    const button = (text: string) =>
      lastEdit().reply_markup.inline_keyboard.flat().find((b: { text: string }) => b.text.endsWith(text));
    await press(button("18:00").callback_data);
    expect(JSON.stringify(lastEdit())).not.toContain("pollmake");
    await press(button("20:00").callback_data);
    expect(button("19:00").text).toBe("✅ 19:00");
    const create = button("(18:00 – 20:00)").callback_data;
    // Longest possible selection must stay within Telegram's 64-byte callback limit
    await press("polltime:364,365,366,367,368,369,370:18:21");
    await press("polltime:364,365,366,367,368,369,370:18");
    expect(button("22:00").callback_data).toBe("pollfull:4");
    await press(create);
    const sent = calls.find((c) => c.method === "sendPoll")!.body;
    expect(sent.allows_multiple_answers).toBe(true);
    expect(sent.options.slice(2)).toEqual(["🕕 18:00", "🕖 19:00", "🕗 20:00", "❌ N/A"]);
    const dms = () => calls.filter((c) => c.method === "sendMessage" && String(c.body.chat_id) === "1");

    // The status message goes right above the poll, both in the same forum topic, and the wizard message is removed
    const order = calls.filter((c) => c.method.startsWith("send")).map((c) => [c.method, String(c.body.chat_id), c.body.message_thread_id]);
    expect(order).toEqual([["sendMessage", "-100", 42], ["sendPoll", "-100", 42], ["sendMessage", "1", undefined]]);
    expect(calls.find((c) => c.method === "deleteMessage")!.body.message_id).toBe(77);
    // The creator gets a DM right away, without an assumed player count
    expect(dms()).toHaveLength(1);
    expect(dms()[0].body.text).toContain("Ждём голоса");
    expect(dms()[0].body.text).not.toContain("2P");

    const status = () =>
      calls.filter((c) => c.method === "editMessageText" && c.body.message_id === 78).at(-1)!.body.text;
    expect(status()).toContain("Ждём голоса");
    await vote(1, [0, 3]);
    expect(status()).not.toContain("Количество игроков");
    await vote(2, [0, 3]);
    await vote(3, [5]);
    expect(status()).toContain("👥 Количество игроков: <b>2</b>\n");
    expect(status()).not.toContain("@");
    expect(status()).toContain(`📅 Дата: <b>${pollDayFromOffset(2).short}</b>`);
    expect(status()).toContain("🕖 Время: <b>19:00</b>");
    expect(status()).not.toContain("Подходят на");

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

    const pressDm = (data: string) =>
      send({
        callback_query: {
          id: "cq-dm",
          from: { id: 1, username: "ann" },
          message: { message_id: 79, chat: { id: 1, type: "private" } },
          data,
        },
      });
    const ticked = () =>
      calls
        .filter((c) => c.method === "editMessageText" && c.body.message_id === 79)
        .at(-1)!
        .body.reply_markup.inline_keyboard.flat()
        .map((b: { text: string }) => b.text)
        .filter((text: string) => text.startsWith("✅"))
        .sort();

    // Picks survive new votes until the count exceeds the game's maximum with expansions
    await pressDm(`admg:${ev.id}:a:0:${duel.id},${base.id}`);
    expect(ticked()).toEqual(["✅ 7 Wonders Duel", "✅ Cosmic"]);
    await vote(3, [0, 3]);
    expect(ticked()).toEqual(["✅ Cosmic"]);
    for (const id of [4, 5, 6, 7]) await vote(id, [0, 3]);
    expect(ticked()).toEqual(["✅ Cosmic"]); // 7 players: base maximum is 5, expansions add 2
    await vote(8, [0, 3]);
    expect(ticked()).toEqual([]);

    // A pick also stays when people drop out below its minimum
    for (const id of [4, 5, 6, 7, 8]) await vote(id, []);
    await pressDm(`admg:${ev.id}:a:0:${base.id},${big.id}`);
    await vote(3, []);
    expect(ticked()).toEqual(["✅ Big Three", "✅ Cosmic"]);

    await pressDm(`admpoll:${ev.id}:${base.id},${big.id}`);
    const gamePoll = calls.filter((c) => c.method === "sendPoll").at(-1)!.body;
    expect(gamePoll.chat_id).toBe("-100");
    expect(gamePoll.message_thread_id).toBe(42);
    expect(gamePoll.options).toHaveLength(3);

    // Votes are credited to the games that were in the poll
    const bigOption = gamePoll.options.findIndex((o: string) => o.includes("Big Three"));
    await send({ poll_answer: { poll_id: "poll-2", user: { id: 2, username: "u2" }, option_ids: [bigOption] } });
    expect(db.select().from(eventVotes).all().map((v) => v.gameId)).toEqual([big.id]);

    for (const c of calls) {
      for (const b of (c.body.reply_markup?.inline_keyboard || []).flat()) {
        if (b.callback_data) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
      }
    }
  });
});
