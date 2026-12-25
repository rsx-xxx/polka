import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createSqliteDb } from "@/db";
import { games, users } from "@/db/schema";
import { claimTelegramId, needsWebRelink, resolveOidcUser } from "@/lib/telegram-accounts";

const SUB = "12341234123412341234";
const ID = "123456789";

describe("Telegram accounts", () => {
  const db = () => globalThis.__polkaDb!;
  const add = (username: string, telegramId: string | null) =>
    db().insert(users).values({ username, displayName: username, telegramId }).returning().get();
  const find = (id: number) => db().select().from(users).where(eq(users.id, id)).get();

  beforeEach(() => {
    vi.stubEnv("AUTO_SEED", "false");
    globalThis.__polkaDb = createSqliteDb(":memory:");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.__polkaDb = undefined;
  });

  it("moves a shelf from the OpenID subject to the Telegram ID", () => {
    const shelf = add("ann", SUB);
    expect(resolveOidcUser({ id: ID, sub: SUB })).toMatchObject({ id: shelf.id, telegramId: ID });
    expect(resolveOidcUser({ id: ID, sub: SUB })?.id).toBe(shelf.id);
  });

  it("removes the empty shelf the Mini App created", () => {
    const shelf = add("ann", SUB);
    const duplicate = add("ann_2", ID);
    expect(resolveOidcUser({ id: ID, sub: SUB })).toMatchObject({ id: shelf.id, telegramId: ID });
    expect(find(duplicate.id)).toBeUndefined();
  });

  it("never removes a second shelf that is in use", () => {
    const shelf = add("ann", SUB);
    const other = add("ann_2", ID);
    db().insert(games).values({ ownerId: other.id, slug: "root", titleEn: "Root" }).run();
    expect(resolveOidcUser({ id: ID, sub: SUB })?.id).toBe(shelf.id);
    expect(find(other.id)?.telegramId).toBe(ID);
    expect(claimTelegramId(shelf.id, ID)).toBe(false);
  });

  it("asks for a web sign-in only while the old value is stored", () => {
    add("ann", SUB);
    add("bob", ID);
    expect(needsWebRelink("ann")).toBe(true);
    expect(needsWebRelink("bob")).toBe(false);
    expect(needsWebRelink("new_user")).toBe(false);
  });
});
