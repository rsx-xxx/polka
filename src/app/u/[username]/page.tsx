import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves, getShelfDataByUsername } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { ShelfExplorer } from "@/components/shelf-explorer";

export const dynamic = "force-dynamic";

export default async function UserShelfPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const [currentUser, shelves, shelfData] = await Promise.all([
    getCurrentUser(),
    getAllPublicShelves(),
    getShelfDataByUsername(username),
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
        plays={shelfData.plays}
        events={shelfData.events}
        existingUsers={shelves}
      />
    </main>
  );
}
