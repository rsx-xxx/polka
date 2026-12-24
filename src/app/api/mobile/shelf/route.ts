import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canViewShelf } from "@/lib/friends";
import { getTables } from "@/lib/night-players";
import { getAllPublicShelves, getShelfDataByUsername } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * GET /api/mobile/shelf?username=<optional>
 * Consolidated JSON payload for the native Android app:
 * viewer session, shelf owner, all public shelves, owned games (with expansions,
 * rulebooks, sleeves), wishlist, upcoming game nights, and recent plays.
 */
export async function GET(req: Request) {
  const viewer = await getCurrentUser();
  const url = new URL(req.url);
  const requestedUsername = url.searchParams.get("username")?.trim() || viewer?.username || undefined;

  const [shelf, shelves] = await Promise.all([
    getShelfDataByUsername(requestedUsername, viewer?.id ?? null),
    getAllPublicShelves(viewer?.id ?? null),
  ]);

  if (!shelf) {
    return NextResponse.json({ error: "Shelf not found" }, { status: 404 });
  }

  if (!canViewShelf({ id: shelf.owner.id, isPublic: Boolean(shelf.owner.isPublic) }, viewer?.id ?? null)) {
    return NextResponse.json(
      { error: "This shelf is private. Add them as a friend to view it." },
      { status: 403 }
    );
  }

  const tables = getTables(shelf.events.map((e) => e.id));

  return NextResponse.json(
    {
      viewer,
      owner: shelf.owner,
      shelves,
      games: shelf.games,
      wishlist: shelf.wishlist,
      events: shelf.events.map((e) => ({ ...e, ...tables.get(e.id) })),
      recentPlays: shelf.plays,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
