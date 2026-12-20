import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves, getGameNightBySlug } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { GameNightPoll } from "@/components/game-night-poll";

export const dynamic = "force-dynamic";

export default async function GameNightPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [currentUser, shelves, nightData] = await Promise.all([
    getCurrentUser(),
    getAllPublicShelves(),
    getGameNightBySlug(slug),
  ]);

  if (!nightData) notFound();

  return (
    <main className="min-h-screen">
      <TopBar
        currentUser={currentUser}
        activeOwner={nightData.owner}
        shelves={shelves}
      />
      <GameNightPoll
        event={nightData.event}
        owner={nightData.owner}
        isOwner={currentUser?.id === nightData.owner.id}
        games={nightData.games}
        initialRsvps={nightData.rsvps}
        initialVotes={nightData.votes}
      />
    </main>
  );
}
