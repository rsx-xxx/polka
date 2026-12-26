import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createSqliteDb } from "@/db";
import { friendships, games, users } from "@/db/schema";
import { proxyCover } from "@/lib/covers";
import { getAllPublicShelves } from "@/lib/queries";
import { matchesPlayerFilter } from "@/lib/utils";

const session = vi.hoisted(() => ({ userId: 0 }));
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    getCurrentUser: async () => {
      const user = globalThis.__polkaDb!.select().from(users).all().find((u) => u.id === session.userId);
      return user ? actual.toPublicUser(user) : null;
    },
  };
});

import { PATCH } from "@/app/api/games/[id]/route";
import { DELETE } from "@/app/api/games/[id]/photos/route";
import { POST as autoFill } from "@/app/api/games/[id]/photos/auto/route";
import GameScorePage from "@/app/games/[slug]/score/page";

const A = "https://cf.geekdo-images.com/a/pic1.jpg";
const B = "https://cf.geekdo-images.com/b/pic2.jpg";

describe("shelf regressions", () => {
  let ann: number, bob: number, gameId: number;
  let onFetch: () => Promise<void>;

  const db = () => globalThis.__polkaDb!;
  const gallery = () => db().select().from(games).where(eq(games.id, gameId)).get()!.galleryUrls;
  const context = () => ({ params: Promise.resolve({ id: String(gameId) }) });
  const request = (method: string, body?: object) =>
    new Request("http://localhost/", { method, body: body && JSON.stringify(body) });
  const remove = (url: string) => DELETE(request("DELETE", { url }), context());

  beforeEach(() => {
    vi.stubEnv("AUTO_SEED", "false");
    onFetch = async () => {};
    vi.stubGlobal("fetch", async () => {
      await onFetch();
      return new Response(JSON.stringify({ images: [{ imageurl: A }, { imageurl: B }] }));
    });
    globalThis.__polkaDb = createSqliteDb(":memory:");
    const add = (username: string) =>
      db().insert(users).values({ username, displayName: username }).returning().get().id;
    ann = add("ann");
    bob = add("bob");
    session.userId = ann;
    gameId = db()
      .insert(games)
      .values({ ownerId: ann, slug: "root", titleEn: "Root", bggId: 1 })
      .returning()
      .get().id;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    globalThis.__polkaDb = undefined;
  });

  it("keeps a gallery empty after its last photo is deleted", async () => {
    await autoFill(request("POST"), context());
    expect(gallery()).toEqual([A, B]);

    expect((await remove(proxyCover(A)!)).status).toBe(200);
    expect(gallery()).toEqual([B]);
    await remove(proxyCover(B)!);
    await autoFill(request("POST"), context());
    expect(gallery()).toEqual([]);
  });

  it("does not let a running auto-fill overwrite the owner's edit", async () => {
    onFetch = async () => {
      await PATCH(request("PATCH", { galleryUrls: [] }), context());
    };
    await autoFill(request("POST"), context());
    expect(gallery()).toEqual([]);
  });

  it("only lets the owner delete photos", async () => {
    await autoFill(request("POST"), context());
    session.userId = bob;
    expect((await remove(A)).status).toBe(404);
    expect(gallery()).toEqual([A, B]);
  });

  it("lists private friends for the viewer only", async () => {
    db().insert(friendships).values({ requesterId: bob, addresseeId: ann, status: "accepted" }).run();
    expect((await getAllPublicShelves(ann)).map((s) => s.username)).toEqual(["ann", "bob"]);
    expect(await getAllPublicShelves(null)).toEqual([]);
  });

  it("opens the score page for a wishlist game and still 404s for an unknown one", async () => {
    db().update(games).set({ isOwned: false, isWishlisted: true }).where(eq(games.id, gameId)).run();
    const open = (slug: string) =>
      GameScorePage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({ u: "ann" }) });
    await expect(open("root")).resolves.toBeTruthy();
    await expect(open("missing")).rejects.toThrow();
  });

  it("matches strict player count by max players or bestPlayers", () => {
    // Strict 2: duels only (max 2); a "best with 2" listing does not count
    expect(matchesPlayerFilter(2, 2, [], 2, 2)).toBe(true);
    expect(matchesPlayerFilter(1, 2, [], 2, 2)).toBe(true);
    expect(matchesPlayerFilter(2, 2, [2], 2, 2)).toBe(true);
    expect(matchesPlayerFilter(2, 4, [2], 2, 2)).toBe(false);
    expect(matchesPlayerFilter(2, 4, [3, 4], 2, 2)).toBe(false);
    expect(matchesPlayerFilter(1, 1, [], 2, 2)).toBe(false);

    // Strict 4: max 4 or best with 4
    expect(matchesPlayerFilter(2, 4, [], 4, 4)).toBe(true);
    expect(matchesPlayerFilter(2, 6, [4], 4, 4)).toBe(true);
    expect(matchesPlayerFilter(2, 6, [5, 6], 4, 4)).toBe(false);
    expect(matchesPlayerFilter(2, 3, [], 4, 4)).toBe(false);

    // Ranges still work
    expect(matchesPlayerFilter(2, 4, [], 2, 9)).toBe(true);
    expect(matchesPlayerFilter(2, 4, [], 3, 5)).toBe(true);
    expect(matchesPlayerFilter(2, 6, [], 3, 5)).toBe(false);
    expect(matchesPlayerFilter(2, 10, [], 9, 9)).toBe(true);
    expect(matchesPlayerFilter(2, 8, [], 9, 9)).toBe(false);
  });
});
