import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { FriendsHub } from "@/components/friends-hub";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login");
  }

  const shelves = await getAllPublicShelves(currentUser.id);
  const gameCountsByUserId: Record<number, number> = {};
  for (const s of shelves) {
    gameCountsByUserId[s.id] = s.gameCount;
  }

  return (
    <main className="min-h-screen">
      <TopBar currentUser={currentUser} activeOwner={currentUser} shelves={shelves} />
      <FriendsHub gameCountsByUserId={gameCountsByUserId} />
    </main>
  );
}
