import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves, getShelfDataByUsername } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { ShelfExplorer } from "@/components/shelf-explorer";
import { LandingPage } from "@/components/landing-page";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const currentUser = await getCurrentUser();
  const shelves = await getAllPublicShelves(currentUser?.id ?? null);

  if (!currentUser) {
    return (
      <main className="min-h-screen">
        <TopBar currentUser={null} activeOwner={null} shelves={shelves} />
        <LandingPage shelves={shelves} />
      </main>
    );
  }

  const shelfData = await getShelfDataByUsername(
    currentUser.username,
    currentUser.id
  );

  if (!shelfData) {
    return (
      <main className="min-h-screen">
        <TopBar currentUser={currentUser} activeOwner={null} shelves={shelves} />
        <LandingPage shelves={shelves} />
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
      />
    </main>
  );
}
