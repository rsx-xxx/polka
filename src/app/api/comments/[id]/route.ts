import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, events, games } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const patchCommentSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const commentId = Number(id);
  if (!Number.isInteger(commentId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const existing = db.select().from(comments).where(eq(comments.id, commentId)).get();
  if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  if (existing.authorId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let parsed: z.infer<typeof patchCommentSchema>;
  try {
    parsed = patchCommentSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid comment" }, { status: 400 });
  }

  const [updated] = db
    .update(comments)
    .set({ body: parsed.body })
    .where(eq(comments.id, commentId))
    .returning()
    .all();

  return NextResponse.json({ comment: { id: updated.id, body: updated.body } });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const commentId = Number(id);
  if (!Number.isInteger(commentId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const existing = db.select().from(comments).where(eq(comments.id, commentId)).get();
  if (!existing) return NextResponse.json({ error: "Comment not found" }, { status: 404 });

  let targetOwnerId: number | null = null;
  if (existing.targetType === "game") {
    targetOwnerId =
      db.select({ ownerId: games.ownerId }).from(games).where(eq(games.id, existing.targetId)).get()
        ?.ownerId ?? null;
  } else if (existing.targetType === "event") {
    targetOwnerId =
      db
        .select({ ownerId: events.ownerId })
        .from(events)
        .where(eq(events.id, existing.targetId))
        .get()?.ownerId ?? null;
  }

  if (existing.authorId !== user.id && !user.isAdmin && targetOwnerId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  db.delete(comments).where(eq(comments.id, commentId)).run();
  return NextResponse.json({ ok: true });
}
