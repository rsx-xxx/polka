import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, eventVotes, games, users } from "@/db/schema";
import { getCurrentUser, toPublicEvent } from "@/lib/auth";
import { replaceRoster } from "@/lib/night-players";

const updateEventSchema = z.object({
  title: z.string().trim().min(2).max(90).optional(),
  scheduledAt: z.string().optional(),
  endsAt: z.string().nullable().optional(),
  gameId: z.number().int().positive().nullable().optional(),
  gameIds: z.array(z.number().int().positive()).max(16).optional(),
  targetPlayers: z.number().int().min(1).max(16).optional(),
  invitedPlayers: z.array(z.string().trim().min(1).max(40)).max(16).optional(),
  maxDurationMin: z.number().int().min(15).max(1440).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  status: z.enum(["open", "locked"]).optional(),
  telegramPollUrl: z.string().trim().max(300).nullable().optional(),
  telegramPollId: z.string().trim().max(120).nullable().optional(),
});

/** Whose shelf a game night is on, so the Android app can open a /night link. */
export async function GET(_req: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params;
  const night = db
    .select({ ownerUsername: users.username })
    .from(events)
    .innerJoin(users, eq(users.id, events.ownerId))
    .where(eq(events.slug, slug))
    .get();
  if (!night) return NextResponse.json({ error: "Game night not found" }, { status: 404 });
  return NextResponse.json(night);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { slug } = await context.params;
  const existing = db
    .select()
    .from(events)
    .where(and(eq(events.slug, slug), eq(events.ownerId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Game night not found" }, { status: 404 });
  }

  const body = updateEventSchema.parse(await req.json());

  const scheduledDate = body.scheduledAt
    ? new Date(body.scheduledAt)
    : existing.scheduledAt;
  if (Number.isNaN(scheduledDate.getTime())) {
    return NextResponse.json({ error: "Invalid start date" }, { status: 400 });
  }

  let endsDate: Date | null = existing.endsAt ?? null;
  if (body.endsAt !== undefined) {
    if (body.endsAt === null || body.endsAt === "") {
      endsDate = null;
    } else {
      const parsedEnd = new Date(body.endsAt);
      if (Number.isNaN(parsedEnd.getTime()) || parsedEnd.getTime() <= scheduledDate.getTime()) {
        return NextResponse.json({ error: "End time must be after start time" }, { status: 400 });
      }
      endsDate = parsedEnd;
    }
  }

  const computedDurationMin = endsDate
    ? Math.round((endsDate.getTime() - scheduledDate.getTime()) / 60000)
    : body.maxDurationMin !== undefined
      ? body.maxDurationMin
      : existing.maxDurationMin;

  let validatedGameIds: number[] =
    Array.isArray(existing.gameIds) && existing.gameIds.length > 0
      ? existing.gameIds
      : existing.gameId
        ? [existing.gameId]
        : [];
  const gamesChanged = body.gameIds !== undefined || body.gameId !== undefined;
  if (body.gameIds !== undefined) {
    const nextIds: number[] = [];
    for (const gid of Array.from(new Set(body.gameIds))) {
      const owned = db
        .select({ id: games.id })
        .from(games)
        .where(and(eq(games.id, gid), eq(games.ownerId, user.id)))
        .get();
      if (!owned) {
        return NextResponse.json({ error: "Selected game is not on your shelf" }, { status: 404 });
      }
      nextIds.push(owned.id);
    }
    validatedGameIds = nextIds;
  } else if (body.gameId !== undefined) {
    if (body.gameId === null) {
      validatedGameIds = [];
    } else {
      const owned = db
        .select({ id: games.id })
        .from(games)
        .where(and(eq(games.id, body.gameId), eq(games.ownerId, user.id)))
        .get();
      if (!owned) {
        return NextResponse.json({ error: "Selected game is not on your shelf" }, { status: 404 });
      }
      validatedGameIds = [owned.id];
    }
  }
  const validatedGameId = validatedGameIds[0] ?? null;

  const dedupedPlayers =
    body.invitedPlayers !== undefined
      ? Array.from(new Map(body.invitedPlayers.map((p) => [p.toLowerCase(), p])).values())
      : existing.invitedPlayers;

  const targetPlayers = Math.max(
    body.targetPlayers ?? existing.targetPlayers,
    dedupedPlayers.length || 1
  );

  const [updated] = db
    .update(events)
    .set({
      title: body.title ?? existing.title,
      scheduledAt: scheduledDate,
      endsAt: endsDate,
      gameId: validatedGameId,
      gameIds: validatedGameIds,
      targetPlayers,
      invitedPlayers: dedupedPlayers,
      maxDurationMin: computedDurationMin,
      notes: body.notes !== undefined ? body.notes || null : existing.notes,
      status: body.status ?? existing.status,
      telegramPollUrl:
        body.telegramPollUrl !== undefined
          ? body.telegramPollUrl || null
          : existing.telegramPollUrl,
      telegramPollId:
        body.telegramPollId !== undefined
          ? body.telegramPollId || null
          : existing.telegramPollId,
    })
    .where(eq(events.id, existing.id))
    .returning()
    .all();

  if (body.invitedPlayers !== undefined) {
    replaceRoster(existing.id, existing.invitedPlayers, dedupedPlayers);
  }

  if (gamesChanged) {
    db.delete(eventVotes)
      .where(and(eq(eventVotes.eventId, existing.id), eq(eventVotes.guestToken, `host-${user.id}`)))
      .run();
    for (const gid of validatedGameIds) {
      db.insert(eventVotes)
        .values({
          eventId: existing.id,
          gameId: gid,
          guestName: `@${user.username}`,
          guestToken: `host-${user.id}`,
        })
        .onConflictDoNothing()
        .run();
    }
  }

  return NextResponse.json({ event: toPublicEvent(updated) });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { slug } = await context.params;
  const existing = db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.slug, slug), eq(events.ownerId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Game night not found" }, { status: 404 });
  }

  db.delete(events).where(eq(events.id, existing.id)).run();
  return NextResponse.json({ deleted: true });
}
