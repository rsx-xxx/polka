import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, eventRsvps, eventVotes, games } from "@/db/schema";
import { getCurrentUser, toPublicEvent } from "@/lib/auth";
import { slugify } from "@/lib/utils";

const createEventSchema = z.object({
  title: z.string().trim().min(2).max(90),
  scheduledAt: z.string(),
  endsAt: z.string().nullable().optional(),
  gameId: z.number().int().positive().nullable().optional(),
  gameIds: z.array(z.number().int().positive()).max(16).optional(),
  targetPlayers: z.number().int().min(1).max(16).default(4),
  invitedPlayers: z.array(z.string().trim().min(1).max(40)).max(16).default([]),
  maxDurationMin: z.number().int().min(15).max(1440).nullable().optional(),
  notes: z.string().trim().max(500).optional(),
  telegramPollUrl: z.string().trim().max(300).nullable().optional(),
  telegramPollId: z.string().trim().max(120).nullable().optional(),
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

  const requestedIds = Array.from(
    new Set([
      ...(body.gameIds || []),
      ...(body.gameId ? [body.gameId] : []),
    ])
  );
  const validatedGameIds: number[] = [];
  for (const gid of requestedIds) {
    const owned = db
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.id, gid), eq(games.ownerId, user.id)))
      .get();
    if (!owned) {
      return NextResponse.json({ error: "Selected game is not on your shelf" }, { status: 404 });
    }
    validatedGameIds.push(owned.id);
  }
  const validatedGameId = validatedGameIds[0] ?? null;

  const dedupedPlayers = Array.from(
    new Map(body.invitedPlayers.map((p) => [p.toLowerCase(), p])).values()
  );

  const [created] = db
    .insert(events)
    .values({
      ownerId: user.id,
      gameId: validatedGameId,
      gameIds: validatedGameIds,
      slug,
      title: body.title,
      scheduledAt: scheduledDate,
      endsAt: endsDate,
      location: null,
      targetPlayers: Math.max(body.targetPlayers, dedupedPlayers.length || 1),
      invitedPlayers: dedupedPlayers,
      maxDurationMin: computedDurationMin,
      notes: body.notes || null,
      telegramPollUrl: body.telegramPollUrl || null,
      telegramPollId: body.telegramPollId || null,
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

  // Pre-seed host votes for all selected games
  for (const gid of validatedGameIds) {
    db.insert(eventVotes)
      .values({
        eventId: created.id,
        gameId: gid,
        guestName: `@${user.username}`,
        guestToken: `host-${user.id}`,
      })
      .onConflictDoNothing()
      .run();
  }

  return NextResponse.json({ event: toPublicEvent(created) }, { status: 201 });
}
