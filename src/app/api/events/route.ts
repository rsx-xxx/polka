import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, eventRsvps, eventVotes, games, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getPublicOrigin, syncEventToGoogleCalendar } from "@/lib/google-calendar";
import { slugify } from "@/lib/utils";

const createEventSchema = z.object({
  title: z.string().trim().min(2).max(90),
  scheduledAt: z.string(),
  endsAt: z.string().nullable().optional(),
  gameId: z.number().int().positive().nullable().optional(),
  targetPlayers: z.number().int().min(1).max(16).default(4),
  invitedPlayers: z.array(z.string().trim().min(1).max(40)).max(16).default([]),
  maxDurationMin: z.number().int().min(15).max(1440).nullable().optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = createEventSchema.parse(await req.json());
  const slug = `${slugify(body.title).slice(0, 28)}-${crypto.randomBytes(3).toString("hex")}`;
  const scheduledDate = new Date(body.scheduledAt);
  if (Number.isNaN(scheduledDate.getTime())) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }

  let endsDate: Date | null = null;
  if (body.endsAt) {
    const parsedEnd = new Date(body.endsAt);
    if (!Number.isNaN(parsedEnd.getTime()) && parsedEnd.getTime() > scheduledDate.getTime()) {
      endsDate = parsedEnd;
    }
  }
  const computedDurationMin = endsDate
    ? Math.round((endsDate.getTime() - scheduledDate.getTime()) / 60000)
    : (body.maxDurationMin ?? null);

  let validatedGameId: number | null = null;
  if (body.gameId) {
    const owned = db
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.id, body.gameId), eq(games.ownerId, user.id)))
      .get();
    if (!owned) {
      return NextResponse.json({ error: "Selected game is not on your shelf" }, { status: 404 });
    }
    validatedGameId = owned.id;
  }

  const dedupedPlayers = Array.from(
    new Map(body.invitedPlayers.map((p) => [p.toLowerCase(), p])).values()
  );

  const [created] = db
    .insert(events)
    .values({
      ownerId: user.id,
      gameId: validatedGameId,
      slug,
      title: body.title,
      scheduledAt: scheduledDate,
      endsAt: endsDate,
      location: null,
      targetPlayers: Math.max(body.targetPlayers, dedupedPlayers.length || 1),
      invitedPlayers: dedupedPlayers,
      maxDurationMin: computedDurationMin,
      notes: body.notes || null,
    })
    .returning()
    .all();

  // Pre-seed RSVPs for players added by the host
  for (let i = 0; i < dedupedPlayers.length; i++) {
    db.insert(eventRsvps)
      .values({
        eventId: created.id,
        guestName: dedupedPlayers[i],
        guestToken: `host-player-${i}-${crypto.randomBytes(3).toString("hex")}`,
        status: "going",
      })
      .run();
  }

  // If host picked a specific game from their library, pre-seed a host vote for it
  if (validatedGameId) {
    db.insert(eventVotes)
      .values({
        eventId: created.id,
        gameId: validatedGameId,
        guestName: `@${user.username}`,
        guestToken: `host-${user.id}`,
      })
      .run();
  }

  // Auto-sync to host's connected Google Calendar (best-effort, non-blocking failure)
  const fullUser = db.select().from(users).where(eq(users.id, user.id)).get();
  if (fullUser?.googleEmail) {
    await syncEventToGoogleCalendar(fullUser, created, getPublicOrigin(req)).catch(() => {});
  }

  return NextResponse.json({ event: created }, { status: 201 });
}
