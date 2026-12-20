import { eq, desc, asc, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  users,
  games,
  rulebooks,
  players,
  plays,
  playResults,
  events,
  eventRsvps,
  eventVotes,
  gameLikes,
  type Game,
  type Rulebook,
} from "@/db/schema";
import { toPublicUser } from "@/lib/auth";
import { seedDatabase } from "@/db/seed";

export interface FriendGameStatus {
  userId: number;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  avatarColor: string;
  status: "owns" | "wishlist";
}

export interface WishlistRecommendationDTO {
  id: number;
  titleEn: string;
  titleRu: string | null;
  coverUrl: string | null;
  playTimeMin: number;
  weight: number;
  minPlayers: number;
  maxPlayers: number;
  sharedMechanics: string[];
  similarToTitle: string;
  fromUsername: string;
}

export interface ShelfGameDTO extends Game {
  expansions: Array<Game & { rulebooks: Rulebook[] }>;
  rulebooks: Rulebook[];
  playsCount: number;
  likesCount: number;
  likedByMe: boolean;
  friendsStatus: FriendGameStatus[];
  myStatus: "owns" | "wishlist" | null;
}

let autoSeeded = false;
export async function ensureInitialized() {
  if (autoSeeded) return;
  if (process.env.AUTO_SEED !== "false") {
    const count = db.select({ id: users.id }).from(users).limit(1).all().length;
    if (count === 0) {
      await seedDatabase(db);
    }
  }
  autoSeeded = true;
}

export async function getAllPublicShelves() {
  await ensureInitialized();
  const allUsers = db.select().from(users).orderBy(asc(users.id)).all();
  const allBaseGames = db
    .select({ id: games.id, ownerId: games.ownerId, isExpansion: games.isExpansion, isOwned: games.isOwned })
    .from(games)
    .all();

  return allUsers.map((u) => {
    const count = allBaseGames.filter(
      (g) => g.ownerId === u.id && !g.isExpansion && g.isOwned
    ).length;
    return {
      ...toPublicUser(u),
      gameCount: count,
    };
  });
}

export async function getShelfDataByUsername(
  username?: string,
  viewerUserId?: number | null
) {
  await ensureInitialized();
  const targetUsername = (
    username ||
    process.env.PRIMARY_USERNAME ||
    "alex"
  ).toLowerCase();

  let ownerRow = db.select().from(users).where(eq(users.username, targetUsername)).get();
  if (!ownerRow && !username) {
    ownerRow = db.select().from(users).orderBy(asc(users.id)).get();
  }
  if (!ownerRow) return null;

  const owner = toPublicUser(ownerRow);
  const ownerGames = db
    .select()
    .from(games)
    .where(eq(games.ownerId, owner.id))
    .orderBy(asc(games.titleEn))
    .all();

  const gameIds = ownerGames.map((g) => g.id);
  const allRulebooks =
    gameIds.length > 0
      ? db.select().from(rulebooks).where(inArray(rulebooks.gameId, gameIds)).all()
      : [];

  const ownerPlays = db
    .select()
    .from(plays)
    .where(eq(plays.ownerId, owner.id))
    .orderBy(desc(plays.playedAt))
    .all();

  const playCounts = new Map<number, number>();
  for (const p of ownerPlays) {
    playCounts.set(p.gameId, (playCounts.get(p.gameId) || 0) + 1);
  }

  const rulebooksByGame = new Map<number, Rulebook[]>();
  for (const rb of allRulebooks) {
    const arr = rulebooksByGame.get(rb.gameId) || [];
    arr.push(rb);
    rulebooksByGame.set(rb.gameId, arr);
  }

  // Proxy external cover images (BGG CloudFront / Tesera) via same-origin /api/img
  // so users in Russia never hit RKN/CDN blocks on cf.geekdo-images.com.
  const proxyCover = (url: string | null | undefined): string | null => {
    if (!url) return null;
    if (url.startsWith("/")) return url;
    if (/^https?:\/\/(cf\.geekdo-images\.com|s\.tesera\.ru|teseraru\.com|images\.unsplash\.com)\//i.test(url)) {
      return `/api/img?u=${encodeURIComponent(url)}`;
    }
    return url;
  };

  const expansionsByParent = new Map<number, Array<Game & { rulebooks: Rulebook[] }>>();
  for (const g of ownerGames) {
    if (g.isExpansion && g.parentGameId) {
      const list = expansionsByParent.get(g.parentGameId) || [];
      list.push({
        ...g,
        coverUrl: proxyCover(g.coverUrl),
        rulebooks: rulebooksByGame.get(g.id) || [],
      });
      expansionsByParent.set(g.parentGameId, list);
    }
  }

  const allLikes =
    gameIds.length > 0
      ? db.select().from(gameLikes).where(inArray(gameLikes.gameId, gameIds)).all()
      : [];
  const likesByGame = new Map<number, number[]>();
  for (const lk of allLikes) {
    const arr = likesByGame.get(lk.gameId) || [];
    arr.push(lk.userId);
    likesByGame.set(lk.gameId, arr);
  }

  // Cross-user ownership & wishlist index (matched by bggId, teseraAlias, or normalized title)
  const normKey = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
  const allUsersMap = new Map(
    db
      .select()
      .from(users)
      .all()
      .map((u) => [u.id, u])
  );
  const otherBaseGames = db
    .select({
      id: games.id,
      ownerId: games.ownerId,
      bggId: games.bggId,
      teseraAlias: games.teseraAlias,
      titleEn: games.titleEn,
      isOwned: games.isOwned,
    })
    .from(games)
    .where(eq(games.isExpansion, false))
    .all()
    .filter((g) => g.ownerId !== owner.id);

  const computeSocial = (g: Game) => {
    const gTitle = normKey(g.titleEn);
    const friends: FriendGameStatus[] = [];
    const seenUser = new Set<number>();
    let myStatus: "owns" | "wishlist" | null = null;

    for (const og of otherBaseGames) {
      const matched =
        (g.bggId && og.bggId === g.bggId) ||
        (g.teseraAlias && og.teseraAlias === g.teseraAlias) ||
        (gTitle && normKey(og.titleEn) === gTitle);
      if (!matched) continue;

      const status: "owns" | "wishlist" = og.isOwned ? "owns" : "wishlist";
      if (viewerUserId && og.ownerId === viewerUserId) {
        myStatus = status;
      }
      if (seenUser.has(og.ownerId)) continue;
      seenUser.add(og.ownerId);
      const u = allUsersMap.get(og.ownerId);
      if (!u) continue;
      friends.push({
        userId: u.id,
        username: u.username,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl ?? null,
        avatarColor: u.avatarColor,
        status,
      });
    }

    const likers = likesByGame.get(g.id) || [];
    return {
      likesCount: likers.length,
      likedByMe: Boolean(viewerUserId && likers.includes(viewerUserId)),
      friendsStatus: friends,
      myStatus,
    };
  };

  const shelfGames: ShelfGameDTO[] = ownerGames
    .filter((g) => !g.isExpansion && g.isOwned)
    .map((g) => ({
      ...g,
      coverUrl: proxyCover(g.coverUrl),
      expansions: expansionsByParent.get(g.id) || [],
      rulebooks: rulebooksByGame.get(g.id) || [],
      playsCount: Math.max(g.playCount ?? 0, playCounts.get(g.id) || 0),
      ...computeSocial(g),
    }));

  const wishlistGames: ShelfGameDTO[] = ownerGames
    .filter((g) => !g.isExpansion && !g.isOwned)
    .map((g) => ({
      ...g,
      coverUrl: proxyCover(g.coverUrl),
      expansions: expansionsByParent.get(g.id) || [],
      rulebooks: rulebooksByGame.get(g.id) || [],
      playsCount: Math.max(g.playCount ?? 0, playCounts.get(g.id) || 0),
      ...computeSocial(g),
    }));

  // Enrich plays + results + player leaderboard
  const ownerPlayers = db
    .select()
    .from(players)
    .where(eq(players.ownerId, owner.id))
    .orderBy(asc(players.name))
    .all();

  const playIds = ownerPlays.map((p) => p.id);
  const allResults =
    playIds.length > 0
      ? db.select().from(playResults).where(inArray(playResults.playId, playIds)).all()
      : [];

  const playersById = new Map(ownerPlayers.map((p) => [p.id, p]));
  const gamesById = new Map(ownerGames.map((g) => [g.id, g]));

  // Play-log names that match a real Polka user (username or display name) show that user's avatar
  const matchRealUser = (name: string) => {
    const key = name.trim().replace(/^@/, "").toLowerCase();
    if (!key) return null;
    for (const u of allUsersMap.values()) {
      if (u.username.toLowerCase() === key) return u;
      if ((u.displayName || "").trim().toLowerCase() === key) return u;
    }
    return null;
  };

  const playHistory = ownerPlays.map((p) => {
    const g = gamesById.get(p.gameId);
    const results = allResults
      .filter((r) => r.playId === p.id)
      .sort((a, b) => b.score - a.score)
      .map((r) => {
        const playerName = playersById.get(r.playerId)?.name || "Guest";
        const realUser = matchRealUser(playerName);
        return {
          ...r,
          playerName,
          avatarColor: playersById.get(r.playerId)?.avatarColor || "#71717A",
          userId: realUser?.id ?? null,
          username: realUser?.username ?? null,
          avatarUrl: realUser?.avatarUrl ?? null,
        };
      });

    return {
      ...p,
      gameSlug: g?.slug || "",
      gameTitleEn: g?.titleEn || "Unknown",
      gameTitleRu: g?.titleRu || null,
      gameCoverUrl: proxyCover(g?.coverUrl),
      results,
    };
  });

  const ownerEvents = db
    .select()
    .from(events)
    .where(eq(events.ownerId, owner.id))
    .orderBy(desc(events.scheduledAt))
    .all();

  // Personalized wishlist recommendations from friends' shelves based on the owner's owned games
  const ownedBggIds = new Set(ownerGames.map((g) => g.bggId).filter(Boolean));
  const ownedTitles = new Set(ownerGames.map((g) => normKey(g.titleEn)).filter(Boolean));
  const mechFreq = new Map<string, number>();
  for (const g of shelfGames) {
    for (const m of g.mechanics) mechFreq.set(m, (mechFreq.get(m) || 0) + 1);
  }
  const avgOwnedWeight =
    shelfGames.length > 0
      ? shelfGames.reduce((acc, g) => acc + (g.weight || 2.5), 0) / shelfGames.length
      : 2.5;

  const seenRecKeys = new Set<string>();
  const recommendations: WishlistRecommendationDTO[] = [];
  if (shelfGames.length > 0) {
    const scored: Array<{ dto: WishlistRecommendationDTO; score: number }> = [];
    for (const og of otherBaseGames) {
      if (!og.isOwned) continue;
      const tKey = normKey(og.titleEn);
      if ((og.bggId && ownedBggIds.has(og.bggId)) || (tKey && ownedTitles.has(tKey))) continue;
      const dedupeKey = og.bggId ? `bgg:${og.bggId}` : `t:${tKey}`;
      if (seenRecKeys.has(dedupeKey)) continue;
      seenRecKeys.add(dedupeKey);

      const fullOg = db.select().from(games).where(eq(games.id, og.id)).get();
      if (!fullOg) continue;
      const shared = (fullOg.mechanics || []).filter((m) => mechFreq.has(m));
      const weightBonus = Math.max(0, 2 - Math.abs((fullOg.weight || 2.5) - avgOwnedWeight));
      const score = shared.reduce((s, m) => s + (mechFreq.get(m) || 1) * 2, 0) + weightBonus;

      // Find closest owned game for "Similar to X" label
      let bestMatch = shelfGames[0];
      let bestOverlap = -1;
      for (const myG of shelfGames) {
        const mySet = new Set(myG.mechanics);
        const ov = (fullOg.mechanics || []).filter((m) => mySet.has(m)).length;
        if (ov > bestOverlap) {
          bestOverlap = ov;
          bestMatch = myG;
        }
      }

      const fr = allUsersMap.get(og.ownerId);
      scored.push({
        score,
        dto: {
          id: fullOg.id,
          titleEn: fullOg.titleEn,
          titleRu: fullOg.titleRu,
          coverUrl: proxyCover(fullOg.coverUrl),
          playTimeMin: fullOg.playTimeMin,
          weight: fullOg.weight,
          minPlayers: fullOg.minPlayers,
          maxPlayers: fullOg.maxPlayers,
          sharedMechanics: shared.slice(0, 3),
          similarToTitle: bestMatch.titleEn,
          fromUsername: fr?.username || "",
        },
      });
    }
    scored.sort((a, b) => b.score - a.score);
    recommendations.push(...scored.slice(0, 6).map((x) => x.dto));
  }

  return {
    owner,
    games: shelfGames,
    wishlist: wishlistGames,
    recommendations,
    players: ownerPlayers,
    plays: playHistory,
    events: ownerEvents,
  };
}

export async function getGameNightBySlug(slug: string) {
  await ensureInitialized();
  const event = db.select().from(events).where(eq(events.slug, slug)).get();
  if (!event) return null;

  const ownerRow = db.select().from(users).where(eq(users.id, event.ownerId)).get();
  if (!ownerRow) return null;

  const shelf = await getShelfDataByUsername(ownerRow.username);
  const rsvps = db.select().from(eventRsvps).where(eq(eventRsvps.eventId, event.id)).all();
  const votes = db.select().from(eventVotes).where(eq(eventVotes.eventId, event.id)).all();

  return {
    event,
    owner: toPublicUser(ownerRow),
    games: shelf?.games || [],
    rsvps,
    votes,
  };
}
