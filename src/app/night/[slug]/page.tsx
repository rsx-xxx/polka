import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves, getGameNightBySlug } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { GameNightPoll } from "@/components/game-night-poll";

export const dynamic = "force-dynamic";

async function resolveOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  const h = await headers();
  const proto = h.get("x-forwarded-proto") || "https";
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [origin, nightData] = await Promise.all([
    resolveOrigin(),
    getGameNightBySlug(slug),
  ]);
  if (!nightData) return { title: "Game Night — Polka" };

  const ev = nightData.event;
  const start = new Date(ev.scheduledAt);
  const end = ev.endsAt
    ? new Date(ev.endsAt)
    : ev.maxDurationMin
      ? new Date(start.getTime() + ev.maxDurationMin * 60_000)
      : null;
  const dateStr = start.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeStr = end
    ? `${start.toISOString().slice(11, 16)}–${end.toISOString().slice(11, 16)}`
    : start.toISOString().slice(11, 16);
  const linked = ev.gameId ? nightData.games.find((g) => g.id === ev.gameId) : null;
  const gameTitle = linked ? linked.titleEn || linked.titleRu : null;
  const players =
    Array.isArray(ev.invitedPlayers) && ev.invitedPlayers.length > 0
      ? ev.invitedPlayers.join(", ")
      : null;

  const parts = [
    `🕒 ${dateStr}, ${timeStr}`,
    gameTitle ? `🎲 ${gameTitle}` : null,
    players ? `👥 ${players} (${ev.targetPlayers}P)` : `👥 ${ev.targetPlayers}P`,
    ev.location ? `📍 ${ev.location}` : null,
  ].filter(Boolean);
  const desc = parts.join(" · ");

  const absCover = linked?.coverUrl
    ? linked.coverUrl.startsWith("http")
      ? linked.coverUrl
      : `${origin}${linked.coverUrl}`
    : undefined;

  return {
    metadataBase: new URL(origin),
    title: `${ev.title} — Polka`,
    description: desc,
    openGraph: {
      type: "website",
      siteName: "Polka",
      title: `📅 ${ev.title}`,
      description: desc,
      url: `${origin}/night/${ev.slug}`,
      images: absCover ? [{ url: absCover, alt: gameTitle || ev.title }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: `📅 ${ev.title}`,
      description: desc,
      images: absCover ? [absCover] : undefined,
    },
  };
}

export default async function GameNightPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const currentUser = await getCurrentUser();
  const [shelves, nightData] = await Promise.all([
    getAllPublicShelves(currentUser?.id ?? null),
    getGameNightBySlug(slug, currentUser?.id ?? null),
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
        currentUser={currentUser}
        pooledOwners={nightData.pooledOwners}
        isOwner={currentUser?.id === nightData.owner.id}
        games={nightData.games}
        initialRsvps={nightData.rsvps}
        initialVotes={nightData.votes}
      />
    </main>
  );
}
