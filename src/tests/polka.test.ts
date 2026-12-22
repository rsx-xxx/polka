import crypto from "node:crypto";
import { describe, it, expect } from "vitest";
import { parseBggXmlThing } from "../lib/importers/bgg";
import { SCORE_TEMPLATES, computePlayerTotal } from "../lib/score-templates";
import { hashPassword, verifyPassword } from "../lib/password";
import { createSqliteDb } from "../db/index";
import { seedDatabase } from "../db/seed";
import { games, rulebooks, users } from "../db/schema";
import { formatCardSummary, slugify } from "../lib/utils";
import {
  isSafeTelegramPhotoUrl,
  timingSafeSecretEqual,
  verifyTelegramLoginHash,
  verifyTelegramWebAppInitData,
} from "../lib/telegram";

const SAMPLE_ROOT_XML = `<?xml version="1.0" encoding="utf-8"?>
<items termsofuse="https://boardgamegeek.com/xmlapi/termsofuse">
  <item type="boardgame" id="237182">
    <name type="primary" sortindex="1" value="Root" />
    <description>Find adventure in this marvelous asymmetric game.&#10;Battle for the forest.</description>
    <yearpublished value="2018" />
    <minplayers value="2" />
    <maxplayers value="4" />
    <minplaytime value="60" />
    <maxplaytime value="90" />
    <poll name="suggested_numplayers" title="User Suggested Number of Players" totalvotes="1200">
      <results numplayers="3">
        <result value="Best" numvotes="180" />
        <result value="Recommended" numvotes="520" />
        <result value="Not Recommended" numvotes="40" />
      </results>
      <results numplayers="4">
        <result value="Best" numvotes="790" />
        <result value="Recommended" numvotes="210" />
        <result value="Not Recommended" numvotes="12" />
      </results>
    </poll>
    <link type="boardgamemechanic" id="2080" value="Area Majority / Influence" />
    <link type="boardgameexpansion" id="241386" value="Root: The Riverfolk Expansion" />
    <statistics page="1">
      <ratings>
        <average value="8.0712" />
        <averageweight value="3.8458" />
      </ratings>
    </statistics>
  </item>
</items>`;

describe("Polka core modules", () => {
  it("parses BGG XML API2 thing payload including bestPlayers, weight, mechanics & expansions", () => {
    const parsed = parseBggXmlThing(SAMPLE_ROOT_XML);
    expect(parsed).not.toBeNull();
    expect(parsed?.bggId).toBe(237182);
    expect(parsed?.titleEn).toBe("Root");
    expect(parsed?.bestPlayers).toEqual([4]);
    expect(parsed?.recommendedPlayers).toEqual([3, 4]);
    expect(parsed?.weight).toBe(3.85);
    expect(parsed?.mechanics).toContain("Area Majority / Influence");
    expect(parsed?.expansions[0]?.bggId).toBe(241386);
  });

  it("computes modular score templates including negative penalties & generic rounds", () => {
    const gt = SCORE_TEMPLATES["galaxy-trucker"];
    const total = computePlayerTotal(
      gt,
      { flightCredits: 20, cargo: 14, finishOrder: 8, prettiestShip: 4, lostTiles: 5 },
      []
    );
    expect(total).toBe(41);

    const genericTotal = computePlayerTotal(null, {}, [12, 18, -3, 9]);
    expect(genericTotal).toBe(36);
  });

  it("hashes and verifies scrypt passphrases with constant-time check", async () => {
    const hash = await hashPassword("correct-horse-battery-staple");
    expect(await verifyPassword("correct-horse-battery-staple", hash)).toBe(true);
    expect(await verifyPassword("wrong-passphrase", hash)).toBe(false);
  });

  it("transliterates Russian & English titles cleanly into URL slugs", () => {
    expect(slugify("Корни: Речное братство")).toBe("korni-rechnoe-bratstvo");
    expect(slugify("Galaxy Trucker (2nd Edition)")).toBe("galaxy-trucker-2nd-edition");
  });

  it("initializes in-memory SQLite schema and seeds sample games, expansions, and bilingual rulebooks", async () => {
    const memDb = createSqliteDb(":memory:");
    await seedDatabase(memDb);

    const allUsers = memDb.select().from(users).all();
    const allGames = memDb.select().from(games).all();
    const allRules = memDb.select().from(rulebooks).all();

    expect(allUsers.length).toBe(2);
    expect(allGames.some((g) => g.slug === "root" && !g.isExpansion)).toBe(true);
    expect(allGames.some((g) => g.slug === "root-riverfolk" && g.isExpansion)).toBe(true);
    expect(allRules.some((r) => r.language === "ru")).toBe(true);
    expect(allRules.some((r) => r.language === "en")).toBe(true);
  });

  it("verifies Telegram Login Widget & Mini App initData HMACs and rejects tampered/stale/unsafe inputs", () => {
    const botToken = "123456:TEST-BOT-TOKEN";
    const nowSec = Math.floor(Date.now() / 1000);

    // Login Widget verification
    const fields = { auth_date: nowSec, id: 424242, username: "rsx" };
    const checkStr = `auth_date=${fields.auth_date}\nid=${fields.id}\nusername=${fields.username}`;
    const loginSecret = crypto.createHash("sha256").update(botToken).digest();
    const loginHash = crypto.createHmac("sha256", loginSecret).update(checkStr).digest("hex");

    expect(verifyTelegramLoginHash({ ...fields, hash: loginHash }, botToken)).toBe(true);
    expect(verifyTelegramLoginHash({ ...fields, username: "evil", hash: loginHash }, botToken)).toBe(false);
    expect(verifyTelegramLoginHash({ ...fields, auth_date: nowSec - 7200, hash: loginHash }, botToken)).toBe(false);

    // Mini App initData verification
    const userJson = JSON.stringify({ id: 424242, username: "rsx", first_name: "Alex" });
    const params = new URLSearchParams({
      auth_date: String(nowSec),
      start_param: "night_friday-abc123",
      user: userJson,
    });
    const sorted = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join("\n");
    const webAppSecret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
    const webAppHash = crypto.createHmac("sha256", webAppSecret).update(sorted).digest("hex");
    params.set("hash", webAppHash);

    const parsed = verifyTelegramWebAppInitData(params.toString(), botToken);
    expect(parsed?.user.id).toBe(424242);
    expect(parsed?.startParam).toBe("night_friday-abc123");
    expect(verifyTelegramWebAppInitData(params.toString(), "wrong-token")).toBeNull();

    // Photo URL allowlist & constant-time secret check
    expect(isSafeTelegramPhotoUrl("https://t.me/i/userpic/320/test.jpg")).toBe(
      "https://t.me/i/userpic/320/test.jpg"
    );
    expect(isSafeTelegramPhotoUrl("https://evil.example/tracker.png")).toBeNull();
    expect(isSafeTelegramPhotoUrl("javascript:alert(1)")).toBeNull();
    expect(timingSafeSecretEqual("s3cr3t", "s3cr3t")).toBe(true);
    expect(timingSafeSecretEqual("s3cr3t", "s3cr3x")).toBe(false);
    expect(timingSafeSecretEqual("s3cr3t", null)).toBe(false);
  });

  it("formats card summaries cleanly without mid-word truncation", () => {
    // Keeps complete short sentence intact
    expect(
      formatCardSummary("Asymmetric woodland warfare for 2–4 factions.", null, 95)
    ).toBe("Asymmetric woodland warfare for 2–4 factions.");

    // Prefers natural clause break over mid-word cut
    expect(
      formatCardSummary(
        "В игре Avalon вы ведете могущественные фракции сквозь туманную завесу, чтобы узнать, что же ждет вас на мистическом острове Авалон.",
        null,
        95
      )
    ).toBe("В игре Avalon вы ведете могущественные фракции сквозь туманную завесу, чтобы узнать…");

    // Replaces stub/mid-word-chopped tagline with desc when available
    expect(
      formatCardSummary(
        "Challengers!",
        "Challengers! — это интерактивная игра с управлением колодой для 1-8 игроков, которая играется примерно за 45 минут.",
        95
      )
    ).toBe("Challengers! — это интерактивная игра с управлением колодой для 1-8 игроков…");

    // Decodes HTML entities and breaks at word boundary
    const out = formatCardSummary(
      "Manipulate the flow of politics in King&rsquo;s Landing in this fast-paced card game for 3 to 6 players and lead your House.",
      null,
      95
    );
    expect(out).not.toContain("&rsquo;");
    expect(out?.endsWith("…")).toBe(true);
    expect((out?.length ?? 0) <= 95).toBe(true);
  });
});
