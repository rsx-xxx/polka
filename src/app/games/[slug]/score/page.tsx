import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import {
  getAllPublicShelves,
  getGameNightBySlug,
  getShelfDataByUsername,
} from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { ScoreCalculator } from "@/components/score-calculator";

export const dynamic = "force-dynamic";

export default async function GameScorePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ u?: string; playId?: string; night?: string }>;
}) {
  const { slug } = await params;
  const { u, playId, night } = await searchParams;

  const currentUser = await getCurrentUser();
  const [shelves, shelfData, nightData] = await Promise.all([
    getAllPublicShelves(currentUser?.id ?? null),
    getShelfDataByUsername(u, currentUser?.id ?? null),
    night ? getGameNightBySlug(night) : Promise.resolve(null),
  ]);

  if (!shelfData) notFound();

  // Wishlist games and games no longer owned still have score links and logged plays
  const game = [...shelfData.games, ...shelfData.wishlist].find((g) => g.slug === slug);
  if (!game) notFound();

  const canSaveToLog = currentUser?.id === shelfData.owner.id;

  const editingPlay = playId
    ? shelfData.plays.find((p) => p.id === Number(playId) && p.gameId === game.id) || null
    : null;

  const nightPrefill = nightData
    ? {
        players: Array.from(
          new Map(
            [
              ...(Array.isArray(nightData.event.invitedPlayers)
                ? nightData.event.invitedPlayers
                : []),
              ...nightData.rsvps.map((r) => r.guestName),
            ].map((n) => [n.toLowerCase(), n] as const)
          ).values()
        ),
        playedAt: new Date(nightData.event.scheduledAt).toISOString(),
        durationMin: nightData.event.maxDurationMin || game.playTimeMin || 60,
        notes: `${nightData.event.title}`,
      }
    : null;

  return (
    <main className="min-h-screen">
      <TopBar
        currentUser={currentUser}
        activeOwner={shelfData.owner}
        shelves={shelves}
      />
      <ScoreCalculator
        game={game}
        ownerUsername={shelfData.owner.username}
        canSaveToLog={canSaveToLog}
        roster={shelfData.players}
        friends={shelves.map((s) => ({
          username: s.username,
          avatarUrl: s.avatarUrl ?? null,
          avatarColor: s.avatarColor,
        }))}
        initialPlay={
          editingPlay
            ? {
                id: editingPlay.id,
                playedAt: new Date(editingPlay.playedAt).toISOString(),
                durationMin: editingPlay.durationMin,
                expansionsUsed: editingPlay.expansionsUsed,
                notes: editingPlay.notes,
                results: editingPlay.results.map((r) => ({
                  playerName: r.playerName,
                  score: r.score,
                  isWinner: r.isWinner,
                  roleOrFaction: r.roleOrFaction || "",
                  scoreBreakdown: r.scoreBreakdown || {},
                })),
              }
            : null
        }
        nightPrefill={nightPrefill}
      />
    </main>
  );
}
