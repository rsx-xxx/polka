import { NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { comments, events, games, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { escapeHtml, getAppBaseUrl, tgApi } from "@/lib/telegram";

const createCommentSchema = z.object({
  targetType: z.enum(["game", "event"]),
  targetId: z.number().int().positive(),
  body: z.string().trim().min(1).max(2000),
  replyToCommentId: z.number().int().positive().nullable().optional(),
});

function resolveTargetOwner(targetType: "game" | "event", targetId: number): {
  ownerId: number;
  ownerUsername: string;
  hideOtherComments: boolean;
  title: string;
  url: string;
} | null {
  const appUrl = getAppBaseUrl();
  if (targetType === "game") {
    const row = db
      .select({
        ownerId: games.ownerId,
        slug: games.slug,
        titleEn: games.titleEn,
        titleRu: games.titleRu,
        ownerUsername: users.username,
        hideOtherComments: users.hideOtherComments,
      })
      .from(games)
      .innerJoin(users, eq(users.id, games.ownerId))
      .where(eq(games.id, targetId))
      .get();
    if (!row) return null;
    return {
      ownerId: row.ownerId,
      ownerUsername: row.ownerUsername,
      hideOtherComments: Boolean(row.hideOtherComments),
      title: row.titleEn || row.titleRu || "Untitled",
      url: `${appUrl}/u/${row.ownerUsername}?game=${encodeURIComponent(row.slug)}`,
    };
  }
  const row = db
    .select({
      ownerId: events.ownerId,
      slug: events.slug,
      title: events.title,
      ownerUsername: users.username,
      hideOtherComments: users.hideOtherComments,
    })
    .from(events)
    .innerJoin(users, eq(users.id, events.ownerId))
    .where(eq(events.id, targetId))
    .get();
  if (!row) return null;
  return {
    ownerId: row.ownerId,
    ownerUsername: row.ownerUsername,
    hideOtherComments: Boolean(row.hideOtherComments),
    title: row.title,
    url: `${appUrl}/night/${row.slug}`,
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const targetType = searchParams.get("targetType");
  const targetId = Number(searchParams.get("targetId"));

  if ((targetType !== "game" && targetType !== "event") || !Number.isInteger(targetId) || targetId <= 0) {
    return NextResponse.json({ error: "Invalid target" }, { status: 400 });
  }

  const viewer = await getCurrentUser();
  const target = resolveTargetOwner(targetType, targetId);
  if (!target) return NextResponse.json({ error: "Target not found" }, { status: 404 });

  const allRows = db
    .select({
      id: comments.id,
      body: comments.body,
      replyToCommentId: comments.replyToCommentId,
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

  let visibleRows = allRows;
  if (target.hideOtherComments) {
    const isOwnerOrAdmin = Boolean(viewer && (viewer.id === target.ownerId || viewer.isAdmin));
    if (!viewer) {
      visibleRows = [];
    } else if (!isOwnerOrAdmin) {
      const myCommentIds = new Set(
        allRows.filter((r) => r.authorId === viewer.id).map((r) => r.id)
      );
      visibleRows = allRows.filter(
        (r) =>
          r.authorId === viewer.id ||
          (r.authorId === target.ownerId &&
            r.replyToCommentId !== null &&
            myCommentIds.has(r.replyToCommentId))
      );
    }
  }

  return NextResponse.json({
    comments: visibleRows.map((r) => ({
      id: r.id,
      body: r.body,
      replyToCommentId: r.replyToCommentId ?? null,
      createdAt: r.createdAt,
      author: {
        id: r.authorId,
        username: r.username,
        displayName: r.displayName,
        avatarUrl: r.avatarUrl,
        avatarColor: r.avatarColor,
      },
      canEdit: Boolean(viewer && viewer.id === r.authorId),
      canDelete: Boolean(viewer && (viewer.id === r.authorId || viewer.id === target.ownerId || viewer.isAdmin)),
    })),
    canPost: Boolean(viewer),
    privateMode: target.hideOtherComments,
    isTargetOwner: Boolean(viewer && viewer.id === target.ownerId),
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

  const target = resolveTargetOwner(parsed.targetType, parsed.targetId);
  if (!target) return NextResponse.json({ error: "Target not found" }, { status: 404 });

  const [created] = db
    .insert(comments)
    .values({
      targetType: parsed.targetType,
      targetId: parsed.targetId,
      authorId: user.id,
      replyToCommentId: parsed.replyToCommentId ?? null,
      body: parsed.body,
    })
    .returning()
    .all();

  // Smart Telegram notifications (only for opted-in users with linked Telegram!)
  const recipientIds = new Set<number>();
  if (target.hideOtherComments) {
    if (user.id !== target.ownerId) {
      recipientIds.add(target.ownerId);
    } else if (parsed.replyToCommentId) {
      const parent = db
        .select({ authorId: comments.authorId })
        .from(comments)
        .where(eq(comments.id, parsed.replyToCommentId))
        .get();
      if (parent && parent.authorId !== user.id) {
        recipientIds.add(parent.authorId);
      }
    }
  } else {
    if (target.ownerId !== user.id) recipientIds.add(target.ownerId);
    const prior = db
      .select({ authorId: comments.authorId })
      .from(comments)
      .where(
        and(
          eq(comments.targetType, parsed.targetType),
          eq(comments.targetId, parsed.targetId)
        )
      )
      .all();
    for (const p of prior) {
      if (p.authorId !== user.id) recipientIds.add(p.authorId);
    }
  }

  if (recipientIds.size > 0) {
    const targets = db
      .select({
        id: users.id,
        telegramId: users.telegramId,
        notifyTelegramComments: users.notifyTelegramComments,
      })
      .from(users)
      .where(inArray(users.id, Array.from(recipientIds)))
      .all()
      .filter((u) => Boolean(u.notifyTelegramComments) && Boolean(u.telegramId));

    const snippet = parsed.body.length > 180 ? `${parsed.body.slice(0, 177)}…` : parsed.body;
    const icon = parsed.targetType === "event" ? "📅" : "🎲";
    const text = [
      `💬 <b>Новый комментарий</b> от <b>${escapeHtml(user.displayName)}</b>`,
      `${icon} ${escapeHtml(target.title)}`,
      ``,
      `<blockquote>${escapeHtml(snippet)}</blockquote>`,
    ].join("\n");

    // Fire-and-forget so posting a comment stays instant
    void Promise.allSettled(
      targets.map((rcpt) =>
        tgApi("sendMessage", {
          chat_id: rcpt.telegramId!,
          text,
          parse_mode: "HTML",
          reply_markup: {
            inline_keyboard: [[{ text: "💬 Открыть в Polka", url: target.url }]],
          },
        })
      )
    );
  }

  return NextResponse.json(
    {
      comment: {
        id: created.id,
        body: created.body,
        replyToCommentId: created.replyToCommentId ?? null,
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
