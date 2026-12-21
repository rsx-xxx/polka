import { NextResponse } from "next/server";
import { and, eq, like } from "drizzle-orm";
import { db } from "@/db";
import { eventRsvps, events } from "@/db/schema";

interface TgPollOption {
  text: string;
  voter_count: number;
}

interface TgPoll {
  id: string;
  question: string;
  options: TgPollOption[];
}

interface TgPollAnswer {
  poll_id: string;
  user?: {
    id: number;
    username?: string;
    first_name?: string;
  };
  option_ids: number[];
}

interface TgUpdate {
  poll?: TgPoll;
  poll_answer?: TgPollAnswer;
  message?: {
    text?: string;
    reply_to_message?: {
      poll?: TgPoll;
    };
  };
}

/**
 * Telegram Bot webhook for tracking Game Night polls:
 * - Reply to any group poll with `/polka <event-slug>` to bind the poll to a Game Night.
 * - Live `poll` updates sync poll options.
 * - Live `poll_answer` updates auto-fill participants (`@username`), update `targetPlayers`
 *   to match the respondent count, and refresh RSVPs so eligible games filter automatically.
 */
export async function POST(req: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (expectedSecret) {
    const got = req.headers.get("x-telegram-bot-api-secret-token");
    if (got !== expectedSecret) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const update = (await req.json()) as TgUpdate;

  // 1. Bind a poll to a Game Night when someone replies `/polka <slug>` to a poll
  const replyPoll = update.message?.reply_to_message?.poll;
  const cmdText = update.message?.text?.trim() || "";
  if (replyPoll && cmdText.startsWith("/polka")) {
    const slug = cmdText.split(/\s+/)[1]?.replace(/^.*\/night\//, "").trim();
    if (slug) {
      const ev = db.select().from(events).where(eq(events.slug, slug)).get();
      if (ev) {
        db.update(events)
          .set({
            telegramPollId: replyPoll.id,
            telegramPollOptions: replyPoll.options.map((o) => o.text),
          })
          .where(eq(events.id, ev.id))
          .run();
      }
    }
    return NextResponse.json({ ok: true });
  }

  // 2. Sync poll option texts when poll state updates
  if (update.poll) {
    const ev = db
      .select()
      .from(events)
      .where(eq(events.telegramPollId, update.poll.id))
      .get();
    if (ev) {
      db.update(events)
        .set({
          telegramPollOptions: update.poll.options.map((o) => o.text),
        })
        .where(eq(events.id, ev.id))
        .run();
    }
    return NextResponse.json({ ok: true });
  }

  // 3. Track individual respondents (`@username`), update invitedPlayers & targetPlayers
  if (update.poll_answer && update.poll_answer.user) {
    const ans = update.poll_answer;
    const ev = db
      .select()
      .from(events)
      .where(eq(events.telegramPollId, ans.poll_id))
      .get();
    if (!ev) return NextResponse.json({ ok: true });

    const tgUser = ans.user!;
    const handle = tgUser.username
      ? `@${tgUser.username}`
      : tgUser.first_name || `tg_${tgUser.id}`;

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

    db.update(events)
      .set({
        telegramAnswers: nextAnswers,
        invitedPlayers: mergedPlayers,
        targetPlayers: nextTargetPlayers,
      })
      .where(eq(events.id, ev.id))
      .run();

    // Refresh Telegram-sourced RSVPs on the Game Night page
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
  }

  return NextResponse.json({ ok: true });
}
