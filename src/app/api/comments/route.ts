import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const createCommentSchema = z.object({
  targetType: z.enum(["game", "event"]),
  targetId: z.number().int().positive(),
  body: z.string().trim().min(1).max(2000),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const targetType = searchParams.get("targetType");
  const targetId = Number(searchParams.get("targetId"));

  if ((targetType !== "game" && targetType !== "event") || !Number.isInteger(targetId) || targetId <= 0) {
    return NextResponse.json({ error: "Invalid target" }, { status: 400 });
  }

  const viewer = await getCurrentUser();
  const rows = db
    .select({
      id: comments.id,
      body: comments.body,
      createdAt: comments.createdAt,
      authorId: comments.authorId,
      username: users.username,
      displayName: users.displayName,
      avatarUrl: users.avatarUrl,
      avatarColor: users.avatarColor,
    })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(and(eq(comments.targetType, targetType), eq(comments.targetId, targetId)))
    .orderBy(asc(comments.createdAt))
    .all();

  return NextResponse.json({
    comments: rows.map((r) => ({
      id: r.id,
      body: r.body,
      createdAt: r.createdAt,
      author: {
        id: r.authorId,
        username: r.username,
        displayName: r.displayName,
        avatarUrl: r.avatarUrl,
        avatarColor: r.avatarColor,
      },
      canEdit: Boolean(viewer && viewer.id === r.authorId),
      canDelete: Boolean(viewer && (viewer.id === r.authorId || viewer.isAdmin)),
    })),
    canPost: Boolean(viewer),
  });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let parsed: z.infer<typeof createCommentSchema>;
  try {
    parsed = createCommentSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid comment payload" }, { status: 400 });
  }

  const [created] = db
    .insert(comments)
    .values({
      targetType: parsed.targetType,
      targetId: parsed.targetId,
      authorId: user.id,
      body: parsed.body,
    })
    .returning()
    .all();

  return NextResponse.json(
    {
      comment: {
        id: created.id,
        body: created.body,
        createdAt: created.createdAt,
        author: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          avatarColor: user.avatarColor,
        },
        canEdit: true,
        canDelete: true,
      },
    },
    { status: 201 }
  );
}
