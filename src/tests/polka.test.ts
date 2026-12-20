import { describe, it, expect } from "vitest";
import { parseBggXmlThing } from "../lib/importers/bgg";
import { SCORE_TEMPLATES, computePlayerTotal } from "../lib/score-templates";
import { hashPassword, verifyPassword } from "../lib/password";
import { createSqliteDb } from "../db/index";
import { seedDatabase } from "../db/seed";
import { games, rulebooks, users } from "../db/schema";
import { slugify } from "../lib/utils";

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
});
