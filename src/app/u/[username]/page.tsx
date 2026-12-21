import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { canViewShelf, getFriendshipStatus } from "@/lib/friends";
import { getAllPublicShelves, getShelfDataByUsername } from "@/lib/queries";
import { PrivateShelfGate } from "@/components/private-shelf-gate";
import { formatPlayers, formatWeight, weightLabel } from "@/lib/utils";
import { TopBar } from "@/components/top-bar";
import { ShelfExplorer } from "@/components/shelf-explorer";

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
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ game?: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const { game: gameSlug } = await searchParams;
  const [origin, shelfData] = await Promise.all([
    resolveOrigin(),
    getShelfDataByUsername(username),
  ]);
  if (!shelfData) return { title: "Polka" };
  if (!shelfData.owner.isPublic) {
    return {
      metadataBase: new URL(origin),
      title: `@${shelfData.owner.username} — Polka`,
      description: `Private shelf on Polka`,
    };
  }

  if (gameSlug) {
    const g =
      shelfData.games.find((x) => x.slug === gameSlug) ||
      shelfData.wishlist.find((x) => x.slug === gameSlug);
    if (g) {
      const title =
        g.titleRu && g.titleRu !== g.titleEn ? `${g.titleRu} (${g.titleEn})` : g.titleEn;
      const parts = [
        `👥 ${formatPlayers(g.minPlayers, g.maxPlayers)}`,
        `⏱ ${g.playTimeMin} min`,
        g.weight > 0 ? `⚖️ ${formatWeight(g.weight)} (${weightLabel(g.weight, "en")})` : null,
        g.mechanics.length > 0 ? g.mechanics.slice(0, 3).join(", ") : null,
      ].filter(Boolean);
      const desc = `${parts.join(" · ")} — @${shelfData.owner.username}`;
      const absCover = g.coverUrl
        ? g.coverUrl.startsWith("http")
          ? g.coverUrl
          : `${origin}${g.coverUrl}`
        : undefined;
      return {
        metadataBase: new URL(origin),
        title: `${title} — @${shelfData.owner.username} · Polka`,
        description: desc,
        openGraph: {
          type: "website",
          siteName: "Polka",
          title: `🎲 ${title}`,
          description: desc,
          url: `${origin}/u/${shelfData.owner.username}?game=${encodeURIComponent(g.slug)}`,
          images: absCover ? [{ url: absCover, alt: title }] : undefined,
        },
        twitter: {
          card: "summary_large_image",
          title: `🎲 ${title}`,
          description: desc,
          images: absCover ? [absCover] : undefined,
        },
      };
    }
  }

  return {
    metadataBase: new URL(origin),
    title: `@${shelfData.owner.username} — Polka`,
    description: `${shelfData.games.length} board games on @${shelfData.owner.username}'s shelf`,
    openGraph: {
      type: "website",
      siteName: "Polka",
      title: `@${shelfData.owner.username} — Polka`,
      description: `${shelfData.games.length} board games on @${shelfData.owner.username}'s shelf`,
      url: `${origin}/u/${shelfData.owner.username}`,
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
    getAllPublicShelves(currentUser?.id ?? null),
    getShelfDataByUsername(username, currentUser?.id ?? null),
  ]);

  if (!shelfData) notFound();

  const allowed = canViewShelf(
    { id: shelfData.owner.id, isPublic: Boolean(shelfData.owner.isPublic) },
    currentUser?.id ?? null
  );

  if (!allowed) {
    const status = currentUser
      ? getFriendshipStatus(currentUser.id, shelfData.owner.id)
      : "none";
    return (
      <main className="min-h-screen">
        <TopBar
          currentUser={currentUser}
          activeOwner={shelfData.owner}
          shelves={shelves}
        />
        <PrivateShelfGate
          owner={shelfData.owner}
          isSignedIn={Boolean(currentUser)}
          initialStatus={status}
        />
      </main>
    );
  }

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
