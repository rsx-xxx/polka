import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getAllPublicShelves } from "@/lib/queries";
import { TopBar } from "@/components/top-bar";
import { AccountSettings } from "@/components/account-settings";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    redirect("/login");
  }
  const shelves = await getAllPublicShelves(currentUser.id);

  return (
    <main className="min-h-screen">
      <TopBar currentUser={currentUser} activeOwner={currentUser} shelves={shelves} />
      <AccountSettings user={currentUser} />
    </main>
  );
}
