import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves, getShelfDataByUsername } from "@/lib/queries";
import { formatPlayers, formatWeight } from "@/lib/utils";
import { TopBar } from "@/components/top-bar";
import { ShelfExplorer } from "@/components/shelf-explorer";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ game?: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const { game: gameSlug } = await searchParams;
  const shelfData = await getShelfDataByUsername(username);
  if (!shelfData) return { title: "Polka" };

  if (gameSlug) {
    const g =
      shelfData.games.find((x) => x.slug === gameSlug) ||
      shelfData.wishlist.find((x) => x.slug === gameSlug);
    if (g) {
      const title = g.titleRu && g.titleRu !== g.titleEn ? `${g.titleRu} (${g.titleEn})` : g.titleEn;
      const desc = `${formatPlayers(g.minPlayers, g.maxPlayers)} · ${g.playTimeMin} min${
        g.weight > 0 ? ` · Weight ${formatWeight(g.weight)}` : ""
      } — @${shelfData.owner.username}'s shelf`;
      return {
        title: `${title} — @${shelfData.owner.username} · Polka`,
        description: desc,
        openGraph: {
          title: `🎲 ${title}`,
          description: desc,
          images: g.coverUrl ? [{ url: g.coverUrl }] : undefined,
        },
      };
    }
  }

  return {
    title: `@${shelfData.owner.username} — Polka`,
    description: `${shelfData.games.length} board games on @${shelfData.owner.username}'s shelf`,
    openGraph: {
      title: `@${shelfData.owner.username} — Polka`,
      description: `${shelfData.games.length} board games on @${shelfData.owner.username}'s shelf`,
    },
  };
}

export default async function UserShelfPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ game?: string }>;
}) {
  const { username } = await params;
  const { game: initialGameSlug } = await searchParams;
  const currentUser = await getCurrentUser();
  const [shelves, shelfData] = await Promise.all([
    getAllPublicShelves(),
    getShelfDataByUsername(username, currentUser?.id ?? null),
  ]);

  if (!shelfData) notFound();

  return (
    <main className="min-h-screen">
      <TopBar
        currentUser={currentUser}
        activeOwner={shelfData.owner}
        shelves={shelves}
      />
      <ShelfExplorer
        owner={shelfData.owner}
        currentUser={currentUser}
        games={shelfData.games}
        wishlist={shelfData.wishlist}
        recommendations={shelfData.recommendations}
        plays={shelfData.plays}
        events={shelfData.events}
        existingUsers={shelves}
        initialGameSlug={initialGameSlug || null}
      />
    </main>
  );
}
