import { eq, desc, asc, inArray } from "drizzle-orm";
import { db } from "@/db";
import { getFriendIds } from "@/lib/friends";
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
import { toPublicUser, toPublicEvent } from "@/lib/auth";
import { seedDatabase } from "@/db/seed";
import { BGG_RECOMMENDATION_CATALOG } from "@/lib/recommendations";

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
  bggId: number | null;
  source: "friend" | "catalog";
  titleEn: string;
  titleRu: string | null;
  coverUrl: string | null;
  playTimeMin: number;
  weight: number;
  minPlayers: number;
  maxPlayers: number;
  sharedMechanics: string[];
  similarToTitle: string;
  fromUsername: string | null;
}

export interface ShelfGameDTO extends Game {
  expansions: Array<Game & { rulebooks: Rulebook[] }>;
  rulebooks: Rulebook[];
  playsCount: number;
  likesCount: number;
  likedByMe: boolean;
  likedByUsernames: string[];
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

export async function getAllPublicShelves(viewerUserId?: number | null) {
  await ensureInitialized();
  const allUsers = db.select().from(users).orderBy(asc(users.id)).all();
  const friendIds = viewerUserId ? getFriendIds(viewerUserId) : new Set<number>();
  const visibleUsers = allUsers.filter(
    (u) =>
      Boolean(u.isPublic) ||
      (viewerUserId != null && (u.id === viewerUserId || friendIds.has(u.id)))
  );
  const allBaseGames = db
    .select({ id: games.id, ownerId: games.ownerId, isExpansion: games.isExpansion, isOwned: games.isOwned })
    .from(games)
    .all();

  return visibleUsers.map((u) => {
    const count = allBaseGames.filter(
      (g) => g.ownerId === u.id && !g.isExpansion && g.isOwned
    ).length;
    return {
      ...toPublicUser(u),
      isPublic: Boolean(u.isPublic),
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
    if (rb.urlOrPath && /google\.com\/search/i.test(rb.urlOrPath)) continue;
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

  // Cross-library expansion player-capacity index: if any user marked an expansion as
  // expanding player count (higher maxPlayers or lower minPlayers), reflect it for all libraries.
  const normExpKey = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim();
  const allExpansions = db
    .select({
      bggId: games.bggId,
      teseraAlias: games.teseraAlias,
      titleEn: games.titleEn,
      minPlayers: games.minPlayers,
      maxPlayers: games.maxPlayers,
    })
    .from(games)
    .where(eq(games.isExpansion, true))
    .all();

  const sharedExpMax = new Map<string, number>();
  const sharedExpMin = new Map<string, number>();
  const expKeysFor = (e: { bggId: number | null; teseraAlias: string | null; titleEn: string }) => {
    const keys: string[] = [];
    if (e.bggId) keys.push(`bgg:${e.bggId}`);
    if (e.teseraAlias) keys.push(`tes:${e.teseraAlias}`);
    const tk = normExpKey(e.titleEn);
    if (tk) keys.push(`t:${tk}`);
    return keys;
  };
  for (const e of allExpansions) {
    for (const k of expKeysFor(e)) {
      const prevMax = sharedExpMax.get(k);
      if (prevMax === undefined || e.maxPlayers > prevMax) sharedExpMax.set(k, e.maxPlayers);
      const prevMin = sharedExpMin.get(k);
      if (prevMin === undefined || e.minPlayers < prevMin) sharedExpMin.set(k, e.minPlayers);
    }
  }

  const expansionsByParent = new Map<number, Array<Game & { rulebooks: Rulebook[] }>>();
  for (const g of ownerGames) {
    if (g.isExpansion && g.parentGameId) {
      let effMin = g.minPlayers;
      let effMax = g.maxPlayers;
      for (const k of expKeysFor(g)) {
        const mMax = sharedExpMax.get(k);
        if (mMax !== undefined && mMax > effMax) effMax = mMax;
        const mMin = sharedExpMin.get(k);
        if (mMin !== undefined && mMin < effMin) effMin = mMin;
      }
      const list = expansionsByParent.get(g.parentGameId) || [];
      list.push({
        ...g,
        minPlayers: effMin,
        maxPlayers: effMax,
        coverUrl: proxyCover(g.coverUrl),
        rulebooks: rulebooksByGame.get(g.id) || [],
      });
      expansionsByParent.set(g.parentGameId, list);
    }
  }

  // Load all likes across all libraries so likes are shared globally for the same game
  const allLikes = db.select().from(gameLikes).all();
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
    const likerSet = new Set<number>(likesByGame.get(g.id) || []);
    let myStatus: "owns" | "wishlist" | null = null;

    for (const og of otherBaseGames) {
      const matched =
        (g.bggId && og.bggId === g.bggId) ||
        (g.teseraAlias && og.teseraAlias === g.teseraAlias) ||
        (gTitle && normKey(og.titleEn) === gTitle);
      if (!matched) continue;

      for (const uid of likesByGame.get(og.id) || []) {
        likerSet.add(uid);
      }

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

    const likers = Array.from(likerSet);
    const likedByUsernames = likers
      .map((uid) => allUsersMap.get(uid)?.username)
      .filter((u): u is string => Boolean(u));
    return {
      likesCount: likers.length,
      likedByMe: Boolean(viewerUserId && likerSet.has(viewerUserId)),
      likedByUsernames,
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
    .filter((g) => !g.isOwned && (g.isWishlisted || !g.isExpansion))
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

  // Personalized recommendations combining friends' shelves + curated BGG catalog,
  // strictly excluding games the owner already owns or has in their wishlist.
  const stripEd = (s: string) =>
    normKey(s.replace(/\s*\([^)]*\)\s*/g, " "));

  const myRelevantGames = ownerGames.filter(
    (g) => g.isOwned || g.isWishlisted || !g.isExpansion
  );
  const excludedBggIds = new Set(
    myRelevantGames.map((g) => g.bggId).filter((id): id is number => Boolean(id))
  );
  const excludedTesera = new Set(
    myRelevantGames
      .map((g) => g.teseraAlias?.toLowerCase())
      .filter((a): a is string => Boolean(a))
  );
  const excludedTitles = new Set<string>();
  for (const g of myRelevantGames) {
    if (g.titleEn) {
      excludedTitles.add(normKey(g.titleEn));
      excludedTitles.add(stripEd(g.titleEn));
    }
    if (g.titleRu) {
      excludedTitles.add(normKey(g.titleRu));
      excludedTitles.add(stripEd(g.titleRu));
    }
  }
  const isExcluded = (
    bggId: number | null | undefined,
    teseraAlias: string | null | undefined,
    titleEn: string,
    titleRu?: string | null
  ) => {
    if (bggId && excludedBggIds.has(bggId)) return true;
    if (teseraAlias && excludedTesera.has(teseraAlias.toLowerCase())) return true;
    const enN = normKey(titleEn);
    const enS = stripEd(titleEn);
    if (enN && (excludedTitles.has(enN) || excludedTitles.has(enS))) return true;
    if (titleRu) {
      const ruN = normKey(titleRu);
      const ruS = stripEd(titleRu);
      if (ruN && (excludedTitles.has(ruN) || excludedTitles.has(ruS))) return true;
    }
    return false;
  };

  const tasteSource = shelfGames.length > 0 ? shelfGames : wishlistGames;
  const mechFreq = new Map<string, number>();
  for (const g of tasteSource) {
    for (const m of g.mechanics) mechFreq.set(m, (mechFreq.get(m) || 0) + 1);
  }
  const avgOwnedWeight =
    tasteSource.length > 0
      ? tasteSource.reduce((acc, g) => acc + (g.weight || 2.5), 0) / tasteSource.length
      : 2.8;

  const findClosestOwned = (mechs: string[], weight: number): string => {
    if (tasteSource.length === 0) return "";
    let bestMatch = tasteSource[0];
    let bestScore = -1;
    for (const myG of tasteSource) {
      const mySet = new Set(myG.mechanics);
      const ov = mechs.filter((m) => mySet.has(m)).length * 3;
      const wSim = Math.max(0, 2 - Math.abs((myG.weight || 2.5) - (weight || 2.5)));
      if (ov + wSim > bestScore) {
        bestScore = ov + wSim;
        bestMatch = myG;
      }
    }
    return bestMatch.titleEn;
  };

  const seenRecKeys = new Set<string>();
  const friendScored: Array<{ dto: WishlistRecommendationDTO; score: number }> = [];
  for (const og of otherBaseGames) {
    if (!og.isOwned) continue;
    const fullOg = db.select().from(games).where(eq(games.id, og.id)).get();
    if (!fullOg) continue;
    if (isExcluded(fullOg.bggId, fullOg.teseraAlias, fullOg.titleEn, fullOg.titleRu)) continue;
    const dedupeKey = fullOg.bggId ? `bgg:${fullOg.bggId}` : `t:${stripEd(fullOg.titleEn)}`;
    if (seenRecKeys.has(dedupeKey)) continue;
    seenRecKeys.add(dedupeKey);

    const shared = (fullOg.mechanics || []).filter((m) => mechFreq.has(m));
    const weightBonus = Math.max(0, 2 - Math.abs((fullOg.weight || 2.5) - avgOwnedWeight));
    const ratingBonus = fullOg.bggRating ? (fullOg.bggRating - 6.5) * 0.6 : 0.5;
    const score =
      shared.reduce((s, m) => s + (mechFreq.get(m) || 1) * 2.5, 0) +
      weightBonus +
      ratingBonus +
      1.5; // slight boost for friends' shelves

    const fr = allUsersMap.get(og.ownerId);
    friendScored.push({
      score,
      dto: {
        id: fullOg.id,
        bggId: fullOg.bggId ?? null,
        source: "friend",
        titleEn: fullOg.titleEn,
        titleRu: fullOg.titleRu,
        coverUrl: proxyCover(fullOg.coverUrl),
        playTimeMin: fullOg.playTimeMin,
        weight: fullOg.weight,
        minPlayers: fullOg.minPlayers,
        maxPlayers: fullOg.maxPlayers,
        sharedMechanics: shared.slice(0, 3),
        similarToTitle: findClosestOwned(fullOg.mechanics || [], fullOg.weight),
        fromUsername: fr?.username || null,
      },
    });
  }
  friendScored.sort((a, b) => b.score - a.score);

  const catalogScored: Array<{ dto: WishlistRecommendationDTO; score: number }> = [];
  for (const cat of BGG_RECOMMENDATION_CATALOG) {
    if (isExcluded(cat.bggId, null, cat.titleEn, cat.titleRu)) continue;
    const dedupeKey = `bgg:${cat.bggId}`;
    if (seenRecKeys.has(dedupeKey)) continue;
    seenRecKeys.add(dedupeKey);

    const shared = cat.mechanics.filter((m) => mechFreq.has(m));
    const weightBonus = Math.max(0, 2 - Math.abs(cat.weight - avgOwnedWeight));
    const ratingBonus = (cat.rating - 6.5) * 0.8;
    const score =
      shared.reduce((s, m) => s + (mechFreq.get(m) || 1) * 2.5, 0) +
      weightBonus +
      ratingBonus;

    catalogScored.push({
      score,
      dto: {
        id: -cat.bggId,
        bggId: cat.bggId,
        source: "catalog",
        titleEn: cat.titleEn,
        titleRu: cat.titleRu,
        coverUrl: null,
        playTimeMin: cat.playTimeMin,
        weight: cat.weight,
        minPlayers: cat.minPlayers,
        maxPlayers: cat.maxPlayers,
        sharedMechanics: shared.slice(0, 3),
        similarToTitle: findClosestOwned(cat.mechanics, cat.weight),
        fromUsername: null,
      },
    });
  }
  catalogScored.sort((a, b) => b.score - a.score);

  // Combine up to 3 top friend recommendations + fill remaining slots up to 6 with BGG catalog picks
  const recommendations: WishlistRecommendationDTO[] = [
    ...friendScored.slice(0, 3).map((x) => x.dto),
    ...catalogScored.slice(0, Math.max(0, 6 - Math.min(3, friendScored.length))).map((x) => x.dto),
  ];

  return {
    owner,
    games: shelfGames,
    wishlist: wishlistGames,
    recommendations,
    players: ownerPlayers,
    plays: playHistory,
    events: ownerEvents.map(toPublicEvent),
  };
}

export async function getGameNightBySlug(slug: string, viewerUserId?: number | null) {
  await ensureInitialized();
  const event = db.select().from(events).where(eq(events.slug, slug)).get();
  if (!event) return null;

  const ownerRow = db.select().from(users).where(eq(users.id, event.ownerId)).get();
  if (!ownerRow) return null;

  const shelf = await getShelfDataByUsername(ownerRow.username, viewerUserId);
  const hostGames: Array<ShelfGameDTO & { shelfOwnerUsername?: string }> = (shelf?.games || []).map(
    (g) => ({ ...g, shelfOwnerUsername: ownerRow.username })
  );

  // Pool games from confirmed Telegram attendees who also have a Polka account
  const tgIds = Object.keys(event.telegramAnswers || {});
  const pooledGames = [...hostGames];
  const pooledOwners = [ownerRow.username];

  if (tgIds.length > 0) {
    const attendeeUsers = db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(inArray(users.telegramId, tgIds))
      .all()
      .filter((u) => u.id !== ownerRow.id);

    const seenKeys = new Set<string>(
      hostGames.map((g) =>
        g.bggId ? `bgg:${g.bggId}` : `t:${g.titleEn.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim()}`
      )
    );

    for (const attendee of attendeeUsers) {
      pooledOwners.push(attendee.username);
      const aShelf = await getShelfDataByUsername(attendee.username, viewerUserId);
      for (const ag of aShelf?.games || []) {
        const key = ag.bggId
          ? `bgg:${ag.bggId}`
          : `t:${ag.titleEn.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, " ").trim()}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        pooledGames.push({ ...ag, shelfOwnerUsername: attendee.username });
      }
    }
  }

  const viewerToken = viewerUserId ? `user-${viewerUserId}` : null;
  const rsvps = db
    .select()
    .from(eventRsvps)
    .where(eq(eventRsvps.eventId, event.id))
    .all()
    .map((r) => ({
      id: r.id,
      guestName: r.guestName,
      status: r.status,
      isMine: Boolean(viewerToken && r.guestToken === viewerToken),
    }));

  const votes = db
    .select()
    .from(eventVotes)
    .where(eq(eventVotes.eventId, event.id))
    .all()
    .map((v) => ({
      id: v.id,
      gameId: v.gameId,
      guestName: v.guestName,
      isMine: Boolean(viewerToken && v.guestToken === viewerToken),
    }));

  return {
    event: toPublicEvent(event),
    owner: toPublicUser(ownerRow),
    pooledOwners,
    games: pooledGames,
    rsvps,
    votes,
  };
}
