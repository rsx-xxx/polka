import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, eventRsvps, eventVotes } from "@/db/schema";

const voteSchema = z.object({
  guestName: z.string().trim().min(1).max(32),
  guestToken: z.string().trim().min(6).max(64),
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

  // Upsert RSVP automatically when voting or updating status
  const existingRsvp = db
    .select()
    .from(eventRsvps)
    .where(and(eq(eventRsvps.eventId, event.id), eq(eventRsvps.guestToken, body.guestToken)))
    .get();

  if (existingRsvp) {
    db.update(eventRsvps)
      .set({
        guestName: body.guestName,
        status: body.rsvpStatus || existingRsvp.status,
      })
      .where(eq(eventRsvps.id, existingRsvp.id))
      .run();
  } else {
    db.insert(eventRsvps)
      .values({
        eventId: event.id,
        guestName: body.guestName,
        guestToken: body.guestToken,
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
          eq(eventVotes.guestToken, body.guestToken)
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
          guestName: body.guestName,
          guestToken: body.guestToken,
        })
        .run();
      voted = true;
    }
  }

  const allRsvps = db.select().from(eventRsvps).where(eq(eventRsvps.eventId, event.id)).all();
  const allVotes = db.select().from(eventVotes).where(eq(eventVotes.eventId, event.id)).all();

  return NextResponse.json({ voted, rsvps: allRsvps, votes: allVotes });
}
