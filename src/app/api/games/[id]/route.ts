import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const patchGameSchema = z.object({
  isOwned: z.boolean().optional(),
  hostNotesEn: z.string().max(1000).nullable().optional(),
  hostNotesRu: z.string().max(1000).nullable().optional(),
  minPlayers: z.number().int().min(1).max(30).optional(),
  maxPlayers: z.number().int().min(1).max(30).optional(),
  playTimeMin: z.number().int().min(5).max(1200).optional(),
  scoreTemplateKey: z.string().max(40).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const gameId = Number(id);
  if (!Number.isInteger(gameId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const existing = db
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.ownerId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Game not found on your shelf" }, { status: 404 });
  }

  const patch = patchGameSchema.parse(await req.json());
  const [updated] = db
    .update(games)
    .set(patch)
    .where(eq(games.id, gameId))
    .returning()
    .all();

  return NextResponse.json({ game: updated });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const gameId = Number(id);
  const existing = db
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.ownerId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  db.delete(games).where(eq(games.id, gameId)).run();
  return NextResponse.json({ deleted: true });
}
