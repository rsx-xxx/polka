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
  type Game,
  type Rulebook,
} from "@/db/schema";
import { toPublicUser, type PublicUser } from "@/lib/auth";
import { seedDatabase } from "@/db/seed";

export interface ShelfGameDTO extends Game {
  expansions: Array<Game & { rulebooks: Rulebook[] }>;
  rulebooks: Rulebook[];
  playsCount: number;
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

export async function getShelfDataByUsername(username?: string) {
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

  const expansionsByParent = new Map<number, Array<Game & { rulebooks: Rulebook[] }>>();
  for (const g of ownerGames) {
    if (g.isExpansion && g.parentGameId) {
      const list = expansionsByParent.get(g.parentGameId) || [];
      list.push({
        ...g,
        rulebooks: rulebooksByGame.get(g.id) || [],
      });
      expansionsByParent.set(g.parentGameId, list);
    }
  }

  const shelfGames: ShelfGameDTO[] = ownerGames
    .filter((g) => !g.isExpansion && g.isOwned)
    .map((g) => ({
      ...g,
      expansions: expansionsByParent.get(g.id) || [],
      rulebooks: rulebooksByGame.get(g.id) || [],
      playsCount: playCounts.get(g.id) || 0,
    }));

  const wishlistGames: ShelfGameDTO[] = ownerGames
    .filter((g) => !g.isExpansion && !g.isOwned)
    .map((g) => ({
      ...g,
      expansions: expansionsByParent.get(g.id) || [],
      rulebooks: rulebooksByGame.get(g.id) || [],
      playsCount: playCounts.get(g.id) || 0,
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

  const playHistory = ownerPlays.map((p) => {
    const g = gamesById.get(p.gameId);
    const results = allResults
      .filter((r) => r.playId === p.id)
      .sort((a, b) => b.score - a.score)
      .map((r) => ({
        ...r,
        playerName: playersById.get(r.playerId)?.name || "Guest",
        avatarColor: playersById.get(r.playerId)?.avatarColor || "#71717A",
      }));

    return {
      ...p,
      gameSlug: g?.slug || "",
      gameTitleEn: g?.titleEn || "Unknown",
      gameTitleRu: g?.titleRu || null,
      gameCoverUrl: g?.coverUrl || null,
      results,
    };
  });

  const ownerEvents = db
    .select()
    .from(events)
    .where(eq(events.ownerId, owner.id))
    .orderBy(desc(events.scheduledAt))
    .all();

  return {
    owner,
    games: shelfGames,
    wishlist: wishlistGames,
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
