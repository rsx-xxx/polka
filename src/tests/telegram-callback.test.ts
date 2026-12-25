import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSqliteDb } from "@/db";
import { users } from "@/db/schema";

const state = vi.hoisted(() => ({ userId: 0, mode: "login", claims: {} as object, signedInAs: 0 }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => ({
      value: Buffer.from(JSON.stringify({ state: "s", codeVerifier: "v", mode: state.mode })).toString("base64url"),
    }),
  }),
}));
vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    getCurrentUser: async () => {
      const user = globalThis.__polkaDb!.select().from(users).all().find((u) => u.id === state.userId);
      return user ? actual.toPublicUser(user) : null;
    },
    createSession: (id: number) => {
      state.signedInAs = id;
      return { token: "t", expiresAt: new Date() };
    },
    setSessionCookie: async () => {},
  };
});
vi.mock("@/lib/telegram-oidc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/telegram-oidc")>()),
  getTelegramOidcConfig: () => ({ clientId: "1", clientSecret: "x" }),
  exchangeTelegramOidcCode: async () => ({ idToken: "x" }),
  verifyTelegramIdToken: async () => state.claims,
}));

import { GET } from "@/app/api/auth/telegram/callback/route";

const SUB = "12341234123412341234";

describe("Telegram web sign-in", () => {
  const db = () => globalThis.__polkaDb!;
  const add = (username: string, telegramId: string | null, passwordHash: string | null = null) =>
    db().insert(users).values({ username, displayName: username, telegramId, passwordHash }).returning().get().id;
  const signIn = async () =>
    (await GET(new Request("http://localhost/cb?code=c&state=s"))).headers.get("location")!;
  const accounts = () => db().select().from(users).all().map((u) => [u.id, u.username, u.telegramId]);

  beforeEach(() => {
    vi.stubEnv("AUTO_SEED", "false");
    globalThis.__polkaDb = createSqliteDb(":memory:");
    Object.assign(state, {
      userId: 0,
      mode: "login",
      signedInAs: 0,
      claims: { sub: SUB, id: 123456789, preferred_username: "ann", name: "Ann" },
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.__polkaDb = undefined;
  });

  it("opens the original shelf and drops the duplicate, even when signed in as the duplicate", async () => {
    const shelf = add("ann", SUB, "hash");
    state.userId = add("ann_2", "123456789");
    expect(await signIn()).toContain("/u/ann");
    expect(state.signedInAs).toBe(shelf);
    expect(accounts()).toEqual([[shelf, "ann", "123456789"]]);
  });

  it("links the real Telegram ID to the signed-in profile", async () => {
    state.userId = add("ann", null, "hash");
    state.mode = "link";
    expect(await signIn()).toContain("tg=linked");
    expect(accounts()).toEqual([[state.userId, "ann", "123456789"]]);
  });

  it("refuses to link an account that another profile uses", async () => {
    add("ann", SUB, "hash");
    state.userId = add("bob", null, "hash");
    state.mode = "link";
    expect(await signIn()).toContain("already_linked");
    expect(accounts().map((a) => a[2])).toEqual([SUB, null]);
  });

  it("does not sign in without a real Telegram ID", async () => {
    state.claims = { sub: SUB, preferred_username: "ann" };
    expect(await signIn()).toContain("invalid_token");
    expect(accounts()).toEqual([]);
  });
});
