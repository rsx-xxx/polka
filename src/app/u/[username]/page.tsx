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
      />
    </main>
  );
}
