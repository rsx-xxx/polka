import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, eventRsvps, eventVotes } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { syncTelegramCardMessage } from "@/lib/telegram";

const voteSchema = z.object({
  guestName: z.string().trim().min(1).max(32).optional(),
  guestToken: z.string().trim().min(6).max(64).optional(),
  gameId: z.number().int().positive().optional(),
  rsvpStatus: z.enum(["going", "maybe"]).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const event = db.select().from(events).where(eq(events.slug, slug)).get();
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const body = voteSchema.parse(await req.json());
  const currentUser = await getCurrentUser();

  // Signed-in users get a server-derived token (cannot be forged or spoofed by guests)
  const effectiveToken = currentUser ? `user-${currentUser.id}` : body.guestToken;
  const effectiveName = currentUser ? `@${currentUser.username}` : body.guestName;

  if (!effectiveToken || !effectiveName) {
    return NextResponse.json({ error: "Name and token are required" }, { status: 400 });
  }
  // Prevent anonymous guests from impersonating server-derived tokens
  if (
    !currentUser &&
    (effectiveToken.startsWith("user-") ||
      effectiveToken.startsWith("host-") ||
      effectiveToken.startsWith("tg-"))
  ) {
    return NextResponse.json({ error: "Invalid guest token" }, { status: 403 });
  }

  const existingRsvp = db
    .select()
    .from(eventRsvps)
    .where(and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.guestToken, effectiveToken)))
    .get();

  if (existingRsvp) {
    db.update(eventRsvps)
      .set({
        guestName: effectiveName,
        status: body.rsvpStatus || existingRsvp.status,
      })
      .where(eq(eventRsvps.id, existingRsvp.id))
      .run();
  } else {
    db.insert(eventRsvps)
      .values({
        eventId: event.id,
        guestName: effectiveName,
        guestToken: effectiveToken,
        status: body.rsvpStatus || "going",
      })
      .run();
  }

  let voted: boolean | undefined;
  if (body.gameId) {
    const existingVote = db
      .select()
      .from(eventVotes)
      .where(
        and(
          eq(eventVotes.eventId, event.id),
          eq(eventVotes.gameId, body.gameId),
          eq(eventVotes.guestToken, effectiveToken)
        )
      )
      .get();

    if (existingVote) {
      db.delete(eventVotes).where(eq(eventVotes.id, existingVote.id)).run();
      voted = false;
    } else {
      db.insert(eventVotes)
        .values({
          eventId: event.id,
          gameId: body.gameId,
          guestName: effectiveName,
          guestToken: effectiveToken,
        })
        .run();
      voted = true;
    }
  }

  // Never expose raw guestTokens of other users!
  const allRsvps = db
    .select()
    .from(eventRsvps)
    .where(eq(eventRsvps.eventId, event.id))
    .all()
    .map((r) => ({
      id: r.id,
      guestName: r.guestName,
      status: r.status,
      isMine: r.guestToken === effectiveToken,
    }));

  const allVotes = db
    .select()
    .from(eventVotes)
    .where(eq(eventVotes.eventId, event.id))
    .all()
    .map((v) => ({
      id: v.id,
      gameId: v.gameId,
      guestName: v.guestName,
      isMine: v.guestToken === effectiveToken,
    }));

  // Keep the live Telegram chat card in sync when someone votes from web/Mini App
  syncTelegramCardMessage(event).catch(() => {});

  return NextResponse.json({ voted, rsvps: allRsvps, votes: allVotes });
}
