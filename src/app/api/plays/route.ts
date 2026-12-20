import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, players, plays, playResults } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const COLORS = ["#E5A94C", "#60A5FA", "#4ADE80", "#F472B6", "#FB923C", "#A78BFA", "#2DD4BF"];

const createPlaySchema = z.object({
  gameId: z.number().int().positive(),
  playedAt: z.string().datetime().optional(),
  durationMin: z.number().int().min(5).max(1440).optional(),
  expansionsUsed: z.array(z.string().max(120)).default([]),
  notes: z.string().max(1000).optional(),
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
    .max(12),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to save this session to your shelf's play log" },
      { status: 401 }
    );
  }

  const body = createPlaySchema.parse(await req.json());
  const game = db
    .select()
    .from(games)
    .where(and(eq(games.id, body.gameId), eq(games.ownerId, user.id)))
    .get();
  if (!game) {
    return NextResponse.json({ error: "Game not found on your shelf" }, { status: 404 });
  }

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

  const [insertedPlay] = db
    .insert(plays)
    .values({
      ownerId: user.id,
      gameId: game.id,
      playedAt: body.playedAt ? new Date(body.playedAt) : new Date(),
      durationMin: body.durationMin || game.playTimeMin,
      expansionsUsed: body.expansionsUsed,
      notes: body.notes?.trim() || null,
    })
    .returning()
    .all();

  db.insert(playResults)
    .values(
      body.results.map((r, idx) => ({
        playId: insertedPlay.id,
        playerId: resolvePlayerId(r.playerName, idx),
        score: r.score,
        isWinner: r.isWinner,
        roleOrFaction: r.roleOrFaction || null,
        scoreBreakdown: r.scoreBreakdown || {},
      }))
    )
    .run();

  return NextResponse.json({ play: insertedPlay }, { status: 201 });
}
