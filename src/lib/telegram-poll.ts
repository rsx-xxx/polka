import type { GameNightEvent } from "@/db/schema";

// Telegram allows at most 12 options per poll; reserving 4 time slots and N/A leaves 7 days.
const MAX_POLL_OPTIONS = 12;
export const MAX_POLL_DAYS = 7;
const MAX_DAY_OFFSET = 52 * 7 + 6;
export const NA_OPTION = "❌ N/A";

// Moscow has no DST, so a fixed offset is safe and independent of the server timezone.
const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DOW_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const DOW_ACCUSATIVE = [
  "в воскресенье",
  "в понедельник",
  "во вторник",
  "в среду",
  "в четверг",
  "в пятницу",
  "в субботу",
];
const CLOCKS = ["🕛", "🕐", "🕑", "🕒", "🕓", "🕔", "🕕", "🕖", "🕗", "🕘", "🕙", "🕚"];

const pad = (n: number) => String(n).padStart(2, "0");

export function clockEmoji(hour: number): string {
  return CLOCKS[hour % 12] || "🕐";
}

export interface PollDay {
  key: string; // YYYY-MM-DD, Moscow calendar day
  dow: number;
  ddmm: string;
  short: string; // "Пт 25.12"
  label: string; // "Завтра (Пт 25.12)"
}

function dayFromKey(key: string): PollDay {
  const [, mm, dd] = key.split("-");
  const dow = new Date(`${key}T00:00:00Z`).getUTCDay();
  const ddmm = `${Number(dd)}.${mm}`;
  const short = `${DOW_SHORT[dow]} ${ddmm}`;
  return { key, dow, ddmm, short, label: short };
}

export function pollDayFromOffset(offset: number, nowMs = Date.now()): PollDay {
  const key = new Date(nowMs + MSK_OFFSET_MS + offset * DAY_MS).toISOString().slice(0, 10);
  const day = dayFromKey(key);
  const prefix = offset === 0 ? "Сегодня" : offset === 1 ? "Завтра" : null;
  return prefix ? { ...day, label: `${prefix} (${day.short})` } : day;
}

export function parseSelectedDayOffsets(raw: string): number[] {
  const offsets = (raw || "")
    .split(",")
    // Number("") is 0, which would silently select today
    .filter((part) => /^\d+$/.test(part))
    .map(Number)
    .filter((n) => n <= MAX_DAY_OFFSET);
  return Array.from(new Set(offsets))
    .sort((a, b) => a - b)
    .slice(0, MAX_POLL_DAYS);
}

/** "25.12/27.12", or with consecutive days collapsed: "31.12 - 2.01", "1 - 2.01, 5.01". */
export function formatPollDays(days: PollDay[]): string {
  const runs: PollDay[][] = [];
  for (const d of days) {
    const run = runs.at(-1);
    if (run && Date.parse(d.key) - Date.parse(run[run.length - 1].key) === DAY_MS) run.push(d);
    else runs.push([d]);
  }
  const parts = runs.map((run) => {
    const first = run[0];
    const last = run[run.length - 1];
    if (first === last) return first.ddmm;
    const sameMonth = first.key.slice(0, 7) === last.key.slice(0, 7);
    return `${sameMonth ? first.ddmm.split(".")[0] : first.ddmm} - ${last.ddmm}`;
  });
  return parts.join(runs.some((run) => run.length > 1) ? ", " : "/");
}

export function formatDayPollQuestion(days: PollDay[]): string {
  const when =
    days.length === 1 ? `${DOW_ACCUSATIVE[days[0].dow]}, ${days[0].ddmm}` : formatPollDays(days);
  return `🎲 Настолки ${when}?`;
}

export const POLL_HOURS = Array.from({ length: 14 }, (_, i) => 10 + i); // 10:00-23:00

/** How many time slots fit next to the day options and N/A. */
export function maxPollHours(dayCount: number): number {
  return MAX_POLL_OPTIONS - 1 - (dayCount > 1 ? dayCount : 0);
}

export interface HourRange {
  from: number | null;
  to: number | null;
}

export function parseHourRange(fromRaw = "", toRaw = "", dayCount = 1): HourRange {
  const parse = (raw: string) => {
    const hour = /^\d{1,2}$/.test(raw) ? Number(raw) : NaN;
    return POLL_HOURS.includes(hour) ? hour : null;
  };
  const from = parse(fromRaw);
  const to = parse(toRaw);
  const fits = from !== null && to !== null && to > from && to - from < maxPollHours(dayCount);
  return { from, to: fits ? to : null };
}

/** Every hour from start to end, both included. */
export function hoursInRange(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** Day options (only when there is a choice of days), then the chosen time slots, then N/A. */
export function buildDayTimePollOptions(days: PollDay[], hours: number[]): string[] {
  return [
    ...(days.length > 1 ? days.map((d) => `📅 ${d.short}`) : []),
    ...hours.map((h) => `${clockEmoji(h)} ${pad(h)}:00`),
    NA_OPTION,
  ];
}

export function moscowDateTime(dateKey: string, time: string): Date {
  return new Date(`${dateKey}T${time}:00+03:00`);
}

const NA_RE = /❌|n\/a|не смогу|не могу|^\s*(?:нет|пас)\s*$/i;
const DATE_RE = /(?<![\d.])(\d{1,2})\.(\d{2})(?:\.\d{2,4})?(?!\d)/g;
const TIME_RE = /(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/;

function parseDates(text: string, createdAt: Date): string[] {
  const created = new Date(createdAt.getTime() + MSK_OFFSET_MS).toISOString().slice(0, 10);
  const year = Number(created.slice(0, 4));
  const keys: string[] = [];
  for (const m of text.matchAll(DATE_RE)) {
    const suffix = `${m[2]}-${pad(Number(m[1]))}`;
    // Options carry no year: take the first such date on or after poll creation
    const key = `${year}-${suffix}` >= created ? `${year}-${suffix}` : `${year + 1}-${suffix}`;
    const parsed = new Date(`${key}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(key)) keys.push(key);
  }
  return keys;
}

function parseTime(text: string): string | null {
  const m = text.match(TIME_RE);
  return m ? `${pad(Number(m[1]))}:${m[2]}` : null;
}

export interface PollSummary {
  /** Voters who picked anything besides N/A, keyed by Telegram user id. */
  going: Array<{ id: string; username: string }>;
  dateKey: string | null;
  dateLabel: string | null;
  time: string | null;
}

/**
 * Current agreement in a gathering poll. Date is the soonest one with 2+ votes. Time is the most
 * popular one with 2+ votes among people available on that date; ties go to the earlier slot.
 */
export function summarizeGatheringPoll(
  event: Pick<GameNightEvent, "title" | "createdAt" | "telegramPollOptions" | "telegramAnswers">
): PollSummary {
  const options = (event.telegramPollOptions || []).map((text) => ({
    na: NA_RE.test(text),
    date: parseDates(text, event.createdAt)[0] ?? null,
    time: parseTime(text),
  }));

  const voters = Object.entries(event.telegramAnswers || {})
    .map(([id, a]) => ({
      id,
      username: a.username,
      picks: a.optionIds.filter((i) => !options[i]?.na),
    }))
    .filter((v) => v.picks.length > 0);

  const countBy = (pool: typeof voters, valueOf: (optionId: number) => string | null) => {
    const counts = new Map<string, number>();
    for (const v of pool) {
      const values = new Set(v.picks.map(valueOf).filter((x): x is string => Boolean(x)));
      for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
    }
    return Array.from(counts).filter(([, n]) => n > 1);
  };

  let dateKey: string | null = null;
  let timePool = voters;
  if (options.some((o) => o.date)) {
    dateKey =
      countBy(voters, (i) => options[i]?.date ?? null)
        .map(([key]) => key)
        .sort()[0] ?? null;
    if (dateKey) {
      timePool = voters.filter((v) => v.picks.some((i) => options[i]?.date === dateKey));
    }
  } else if (voters.length > 1) {
    // Single-day poll: the day is in the title, not in the options
    const titleDates = parseDates(event.title, event.createdAt);
    if (titleDates.length === 1) dateKey = titleDates[0];
  }

  const time =
    countBy(timePool, (i) => {
      const o = options[i];
      if (!o || (dateKey && o.date && o.date !== dateKey)) return null;
      return o.time;
    }).sort(([a, na], [b, nb]) => nb - na || a.localeCompare(b))[0]?.[0] ?? null;

  return {
    going: voters.map(({ id, username }) => ({ id, username })),
    dateKey,
    dateLabel: dateKey ? dayFromKey(dateKey).short : null,
    time,
  };
}

/** Event start implied by the poll, keeping the current date or time where there is no agreement. */
export function resolveScheduledAt(current: Date, summary: PollSummary): Date {
  const msk = new Date(current.getTime() + MSK_OFFSET_MS).toISOString();
  return moscowDateTime(summary.dateKey ?? msk.slice(0, 10), summary.time ?? msk.slice(11, 16));
}
