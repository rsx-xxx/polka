import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { players, plays, playResults } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const COLORS = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA", "#2DD4BF"];

const updatePlaySchema = z.object({
  playedAt: z.string().optional(),
  durationMin: z.number().int().min(5).max(1440).nullable().optional(),
  expansionsUsed: z.array(z.string().max(120)).optional(),
  notes: z.string().max(1000).nullable().optional(),
  results: z
    .array(
      z.object({
        playerName: z.string().trim().min(1).max(40),
        score: z.number(),
        isWinner: z.boolean(),
        roleOrFaction: z.string().trim().max(60).optional(),
        scoreBreakdown: z
          .record(z.string(), z.union([z.number(), z.string(), z.boolean()]))
          .optional(),
      })
    )
    .min(1)
    .max(12)
    .optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const playId = Number(id);
  if (!Number.isInteger(playId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const existing = db
    .select()
    .from(plays)
    .where(and(eq(plays.id, playId), eq(plays.ownerId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Play not found" }, { status: 404 });
  }

  const body = updatePlaySchema.parse(await req.json());
  const playedAt = body.playedAt ? new Date(body.playedAt) : existing.playedAt;
  if (Number.isNaN(playedAt.getTime())) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }

  const [updated] = db
    .update(plays)
    .set({
      playedAt,
      durationMin: body.durationMin !== undefined ? body.durationMin : existing.durationMin,
      expansionsUsed: body.expansionsUsed ?? existing.expansionsUsed,
      notes: body.notes !== undefined ? body.notes?.trim() || null : existing.notes,
    })
    .where(eq(plays.id, playId))
    .returning()
    .all();

  if (body.results) {
    const existingRoster = db
      .select()
      .from(players)
      .where(eq(players.ownerId, user.id))
      .all();

    const resolvePlayerId = (name: string, idx: number): number => {
      const found = existingRoster.find(
        (p) => p.name.toLowerCase() === name.trim().toLowerCase()
      );
      if (found) return found.id;

      const [created] = db
        .insert(players)
        .values({
          ownerId: user.id,
          name: name.trim(),
          avatarColor: COLORS[(existingRoster.length + idx) % COLORS.length],
        })
        .returning()
        .all();
      existingRoster.push(created);
      return created.id;
    };

    db.delete(playResults).where(eq(playResults.playId, playId)).run();
    db.insert(playResults)
      .values(
        body.results.map((r, idx) => ({
          playId,
          playerId: resolvePlayerId(r.playerName, idx),
          score: r.score,
          isWinner: r.isWinner,
          roleOrFaction: r.roleOrFaction || null,
          scoreBreakdown: r.scoreBreakdown || {},
        }))
      )
      .run();
  }

  return NextResponse.json({ play: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const playId = Number(id);
  const existing = db
    .select({ id: plays.id })
    .from(plays)
    .where(and(eq(plays.id, playId), eq(plays.ownerId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Play not found" }, { status: 404 });
  }

  db.delete(plays).where(eq(plays.id, playId)).run();
  return NextResponse.json({ deleted: true });
}
