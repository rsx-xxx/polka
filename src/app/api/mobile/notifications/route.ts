import { NextResponse } from "next/server";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { comments, gameLikes, games, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { proxyCover } from "@/lib/covers";
import { displayGameTitle } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getCurrentUser();
  if (!me) {
    return NextResponse.json({ notifications: [] });
  }

  const myGames = await db
    .select({
      id: games.id,
      titleEn: games.titleEn,
      titleRu: games.titleRu,
      coverUrl: games.coverUrl,
    })
    .from(games)
    .where(eq(games.ownerId, me.id));

  const myGameIds = myGames.map((g) => g.id);
  const myGameById = new Map(myGames.map((g) => [g.id, g]));

  const myComments = await db
    .select({ id: comments.id })
    .from(comments)
    .where(eq(comments.authorId, me.id));
  const myCommentIds = myComments.map((c) => c.id);

  type NotifItem = {
    id: string;
    type: "comment" | "reply" | "like";
    actorUsername: string;
    actorDisplayName: string;
    actorAvatarUrl: string | null;
    actorAvatarColor: string;
    gameId: number | null;
    gameTitle: string;
    gameCoverUrl: string | null;
    body: string | null;
    createdAt: string;
    ts: number;
  };

  const items: NotifItem[] = [];

  // 1. Comments on my games OR replies to my comments (by other users)
  const commentConds = [];
  if (myGameIds.length > 0) {
    commentConds.push(
      and(eq(comments.targetType, "game"), inArray(comments.targetId, myGameIds))
    );
  }
  if (myCommentIds.length > 0) {
    commentConds.push(inArray(comments.replyToCommentId, myCommentIds));
  }

  if (commentConds.length > 0) {
    const commentRows = await db
      .select({
        id: comments.id,
        targetType: comments.targetType,
        targetId: comments.targetId,
        replyToCommentId: comments.replyToCommentId,
        body: comments.body,
        createdAt: comments.createdAt,
        actorUsername: users.username,
        actorDisplayName: users.displayName,
        actorAvatarUrl: users.avatarUrl,
        actorAvatarColor: users.avatarColor,
      })
      .from(comments)
      .innerJoin(users, eq(comments.authorId, users.id))
      .where(and(ne(comments.authorId, me.id), or(...commentConds)))
      .orderBy(desc(comments.createdAt))
      .limit(40);

    for (const r of commentRows) {
      const g = r.targetType === "game" ? myGameById.get(r.targetId) : undefined;
      const isReply =
        r.replyToCommentId !== null && myCommentIds.includes(r.replyToCommentId);
      const ts = r.createdAt instanceof Date ? r.createdAt.getTime() : Number(r.createdAt) || 0;
      items.push({
        id: `c-${r.id}`,
        type: isReply ? "reply" : "comment",
        actorUsername: r.actorUsername,
        actorDisplayName: r.actorDisplayName,
        actorAvatarUrl: r.actorAvatarUrl ?? null,
        actorAvatarColor: r.actorAvatarColor || "#E5A94C",
        gameId: r.targetType === "game" ? r.targetId : null,
        gameTitle: g ? displayGameTitle(g.titleEn, g.titleRu) : "",
        gameCoverUrl: proxyCover(g?.coverUrl, "thumb"),
        body: r.body,
        createdAt: new Date(ts).toISOString(),
        ts,
      });
    }
  }

  // 2. Likes on my games (by other users)
  if (myGameIds.length > 0) {
    const likeRows = await db
      .select({
        id: gameLikes.id,
        gameId: gameLikes.gameId,
        createdAt: gameLikes.createdAt,
        actorUsername: users.username,
        actorDisplayName: users.displayName,
        actorAvatarUrl: users.avatarUrl,
        actorAvatarColor: users.avatarColor,
      })
      .from(gameLikes)
      .innerJoin(users, eq(gameLikes.userId, users.id))
      .where(and(inArray(gameLikes.gameId, myGameIds), ne(gameLikes.userId, me.id)))
      .orderBy(desc(gameLikes.createdAt))
      .limit(40);

    for (const l of likeRows) {
      const g = myGameById.get(l.gameId);
      const ts = l.createdAt instanceof Date ? l.createdAt.getTime() : Number(l.createdAt) || 0;
      items.push({
        id: `l-${l.id}`,
        type: "like",
        actorUsername: l.actorUsername,
        actorDisplayName: l.actorDisplayName,
        actorAvatarUrl: l.actorAvatarUrl ?? null,
        actorAvatarColor: l.actorAvatarColor || "#E5A94C",
        gameId: l.gameId,
        gameTitle: g ? displayGameTitle(g.titleEn, g.titleRu) : "",
        gameCoverUrl: proxyCover(g?.coverUrl, "thumb"),
        body: null,
        createdAt: new Date(ts).toISOString(),
        ts,
      });
    }
  }

  items.sort((a, b) => b.ts - a.ts);

  return NextResponse.json({
    notifications: items.slice(0, 50).map(({ ts: _ts, ...rest }) => rest),
  });
}
