import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves, getShelfDataByUsername } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { ScoreCalculator } from "@/components/score-calculator";

export const dynamic = "force-dynamic";

export default async function GameScorePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ u?: string }>;
}) {
  const { slug } = await params;
  const { u } = await searchParams;

  const [currentUser, shelves, shelfData] = await Promise.all([
    getCurrentUser(),
    getAllPublicShelves(),
    getShelfDataByUsername(u),
  ]);

  if (!shelfData) notFound();

  const game = shelfData.games.find((g) => g.slug === slug);
  if (!game) notFound();

  const canSaveToLog = currentUser?.id === shelfData.owner.id;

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
      />
    </main>
  );
}
