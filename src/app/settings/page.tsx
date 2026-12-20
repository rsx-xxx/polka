import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { AccountSettings } from "@/components/account-settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [currentUser, shelves] = await Promise.all([
    getCurrentUser(),
    getAllPublicShelves(),
  ]);

  if (!currentUser) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen">
      <TopBar currentUser={currentUser} activeOwner={currentUser} shelves={shelves} />
      <AccountSettings user={currentUser} />
    </main>
  );
}
