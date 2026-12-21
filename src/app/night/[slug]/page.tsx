import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves, getGameNightBySlug } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { GameNightPoll } from "@/components/game-night-poll";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const nightData = await getGameNightBySlug(slug);
  if (!nightData) return { title: "Game Night — Polka" };

  const ev = nightData.event;
  const start = new Date(ev.scheduledAt);
  const end = ev.endsAt ? new Date(ev.endsAt) : null;
  const dateStr = start.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeStr = end
    ? `${start.toISOString().slice(11, 16)}–${end.toISOString().slice(11, 16)} UTC`
    : start.toISOString().slice(11, 16) + " UTC";
  const linked = ev.gameId ? nightData.games.find((g) => g.id === ev.gameId) : null;
  const players =
    Array.isArray(ev.invitedPlayers) && ev.invitedPlayers.length > 0
      ? ` · ${ev.invitedPlayers.join(", ")}`
      : "";
  const desc = `${dateStr}, ${timeStr} · ${ev.targetPlayers}P${players}${
    ev.location ? ` · ${ev.location}` : ""
  }`;

  return {
    title: `${ev.title} — Polka`,
    description: desc,
    openGraph: {
      title: `📅 ${ev.title}`,
      description: desc,
      images: linked?.coverUrl ? [{ url: linked.coverUrl }] : undefined,
    },
  };
}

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
