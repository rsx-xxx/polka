import { describe, expect, it } from "vitest";
import { mentionsExpansion } from "../lib/importers/rulebooks";
import {
  curateMaterials,
  expansionTitle,
  splitMaterials,
  stripGameName,
  type MaterialInput,
} from "../lib/materials";

let nextId = 1;
const rb = (title: string, urlOrPath: string | null, extra: Partial<MaterialInput> = {}): MaterialInput => ({
  id: nextId++,
  title,
  urlOrPath,
  language: /[а-яё]/i.test(title) ? "ru" : "en",
  category: "expansion",
  type: urlOrPath ? "pdf" : "markdown",
  ...extra,
});

const STORM = ["Cosmic Encounter: Cosmic Storm", null, "Cosmic Encounter: 42nd Anniversary Edition"];

describe("stripGameName", () => {
  it.each([
    ["[Cosmic Encounter: Cosmic Storm] Cosmic Encounter: Cosmic Storm — How to Play (YouTube EN)", STORM, "How to Play"],
    ["[Cosmic Encounter: Cosmic Storm] Cosmic Encounter: Cosmic Storm — BGG Files (EN Rulebooks & Aids)", STORM, "BGG Files (EN Rulebooks & Aids)"],
    // Stored under an old Russian title, while the game is English now
    ["[Космический контакт: Космическое вторжение] Космический контакт: Космическое вторжение — Правила Hobby World (PDF)", STORM, "Правила Hobby World"],
    ["Старое имя — Видеоправила (YouTube RU)", ["Root"], "Видеоправила"],
    ["Правила игры «Космический контакт»", ["Cosmic Encounter", "Космический контакт"], "Правила"],
    ["[Root: The Riverfolk Expansion] Правила.", ["Root"], "Правила"],
    ["Root Rulebook.pdf", ["Root"], "Rulebook"],
    ["Law of Root (Comprehensive Reference)", ["Root", "Корни"], "Law of Root (Comprehensive Reference)"],
    ["Rooted strategies", ["Root"], "Rooted strategies"],
    ["Речное братство и Культ ящериц — Нюансы", ["Root: The Riverfolk Expansion", "Корни: Речное братство"], "Речное братство и Культ ящериц — Нюансы"],
    ["[FAQ] Tournament rules", ["Root"], "[FAQ] Tournament rules"],
    ["Root", ["Root"], ""],
  ])("%s", (title, titles, expected) => {
    expect(stripGameName(title, titles)).toBe(expected);
  });
});

describe("curateMaterials", () => {
  it("features the best rulebook, aid and one video, keeping the rest secondary", () => {
    const { featured, more } = curateMaterials(
      [
        rb("Root — BGG Files (EN Rulebooks & Aids)", "https://boardgamegeek.com/boardgame/237182/files"),
        rb("Root — How to Play (YouTube EN)", "https://www.youtube.com/results?search_query=root"),
        rb("Root — How to Play (YouTube EN)", "https://www.youtube.com/watch?v=abcdefghijk"),
        rb("Root — UltraBoardGames Rules (EN)", "https://www.ultraboardgames.com/root/game-rules.php"),
        rb("Root — Official Rulebook PDF (EN)", "https://bghub.org/r/root.pdf"),
        rb("Root — Order of Gamers Rules Summary & Player Aid (PDF)", "https://x.org/a.pdf"),
      ],
      ["Root"]
    );
    expect(featured.map((m) => m.kind)).toEqual(["rulebook", "aid", "video"]);
    expect(featured[0].materialTitle).toBe("Official Rulebook PDF");
    expect(featured[2].urlOrPath).toContain("watch?v=");
    expect(more.map((m) => m.kind)).toEqual(["online", "link"]);
  });

  it("prefers the requested language and an owner-picked video", () => {
    const items = [
      rb("How to Play (YouTube EN)", "https://youtu.be/aaaaaaaaaaa"),
      rb("Видеоправила (YouTube RU)", "https://youtu.be/bbbbbbbbbbb"),
      rb("Лучший разбор", "https://youtu.be/ccccccccccc"),
    ];
    expect(curateMaterials(items, ["Root"], "ru").featured.map((m) => m.materialTitle)).toEqual(["Лучший разбор"]);
    expect(curateMaterials(items, ["Root"], "en").featured[0].urlOrPath).toContain("aaaaaaaaaaa");
  });

  it("does not take a Russian-named English file for the Russian rulebook", () => {
    const items = [
      rb("Правила (eng)", "https://tesera.ru/f/en.pdf"),
      rb("Правила.", "https://tesera.ru/f/ru.pdf"),
    ];
    expect(curateMaterials(items, ["Root"], "ru").featured[0].urlOrPath).toContain("ru.pdf");
  });

  it("drops mirrored files and numbers identical names", () => {
    const { featured, more } = curateMaterials(
      [
        rb("Root — Правила", "https://teseraru.com/f/1.pdf"),
        rb("Root — Правила", "https://tesera.ru/f/1.pdf"),
        rb("Root — Правила", "https://tesera.ru/f/2.pdf"),
      ],
      ["Root"]
    );
    expect([...featured, ...more].map((m) => m.materialTitle)).toEqual(["Правила", "Правила (2)"]);
  });
});

describe("expansionTitle", () => {
  it.each([
    ["Avalon: The Riven Veil – Fey 5th Player Expansion", "Avalon: The Riven Veil", "Fey 5th Player"],
    ["Root: The Riverfolk Expansion", "Root", "The Riverfolk"],
    ["Root: The Clockwork Expansion 2", "Root", "The Clockwork 2"],
    ["Arcs: Lost Vaults & Fated Leaders Expansion", "Arcs", "Lost Vaults & Fated Leaders"],
    ["Galaxy Trucker: Rough Roads Mini-Expansion", "Galaxy Trucker (Second Edition)", "Rough Roads"],
    ["Hanamikoji: Mini Expansion #1", "Hanamikoji", "Mini #1"],
    ["Harmonies: Mini Expansion", "Harmonies", "Mini Expansion"],
    ["Codenames: Sci-Fi Expansion Pack", "Codenames: Pictures", "Sci-Fi"],
    ["Cowboy Bebop: Space Serenade – Expansion: Noodle Twist", "Cowboy Bebop: Space Serenade", "Noodle Twist"],
    ["Carcassonne: Expansion 10 – Under the Big Top", "Carcassonne", "Under the Big Top"],
    ["Deep Sea Adventure: Expansion Dice", "Deep Sea Adventure", "Dice"],
    ["Nemesis: Story Dice Expansion – Intruder", "Nemesis: Lockdown", "Story Dice – Intruder"],
    ["The Doomed Expansion (fan expansion for Root)", "Root", "The Doomed (fan)"],
    ["Война Кольца: Мини-дополнение", "Война Кольца", "Мини-дополнение"],
    ["Cosmic Encounter: Cosmic Storm", "Cosmic Encounter: 42nd Anniversary Edition", "Cosmic Storm"],
    ["Galaxy Trucker: Keep on Trucking", "Galaxy Trucker (Second Edition)", "Keep on Trucking"],
    ["The Witcher: Old World - Metal Coins", "The Witcher: Old World", "Metal Coins"],
    ["War of the Ring: Lords of Middle-earth – Treebeard Mini-Expansion", "War of the Ring: Second Edition", "Lords of Middle-earth – Treebeard"],
    ["The Lord of the Rings: Duel for Middle-Earth – Allies", "The Lord of the Rings: Duel for Middle-earth", "Allies"],
    ["Rooted: Something", "Root", "Rooted: Something"],
    ["Seafarers", "Catan", "Seafarers"],
    ["Galaxy Trucker: Do What?!", "Galaxy Trucker (Second Edition)", "Do What?!"],
    ["Challengers!: Beach Cup", "Challengers!", "Beach Cup"],
  ])("%s", (exp, base, expected) => {
    expect(expansionTitle({ titleEn: exp }, { titleEn: base })).toBe(expected);
  });
});

describe("splitMaterials", () => {
  it("leaves expansions only what is specific to them", () => {
    const base = [
      rb("How to Play (YouTube EN)", "https://www.youtube.com/watch?v=TlxZXD_LFM4"),
      rb("Правила", "https://hobbygames.ru/download/rules/Kosmicheskij_kontakt_Rules.pdf"),
    ];
    const ruVideo = () => rb("Видеоправила (YouTube RU)", "https://www.youtube.com/watch?v=RjGXzryFqrQ");
    const split = splitMaterials(base, [
      {
        id: 1,
        rulebooks: [
          rb("How to Play (YouTube EN)", "https://youtu.be/TlxZXD_LFM4"),
          rb("Правила", "https://hobbyworld.ru/download/rules/Kosmicheskij_kontakt_Rules.pdf"),
          ruVideo(),
          rb("Fey rules", "https://x.org/fey.pdf"),
          rb("Fey notes", null),
        ],
      },
      { id: 2, rulebooks: [ruVideo(), rb("BGG Files", "https://boardgamegeek.com/boardgameexpansion/2/files")] },
    ]);
    expect(split.byExpansion.get(1)?.map((r) => r.title)).toEqual(["Fey rules", "Fey notes"]);
    expect(split.byExpansion.get(2)?.map((r) => r.title)).toEqual(["BGG Files"]);
    // The base game had no Russian video, so the shared one is kept there
    expect(split.base.map((r) => r.urlOrPath)).toEqual([...base.map((r) => r.urlOrPath), ruVideo().urlOrPath]);
  });
});

describe("mentionsExpansion", () => {
  it("rejects base game videos for an expansion", () => {
    const accepts = mentionsExpansion(["Avalon: The Riven Veil – Fey 5th Player Expansion", null]);
    expect(accepts("Avalon: The Riven Veil - How to Play")).toBe(false);
    expect(accepts("Avalon Fey expansion, 5th player overview")).toBe(true);
    expect(mentionsExpansion(["Root: Homeland", "Корни: Родина"])("Корни Родина правила")).toBe(true);
  });
});

describe("symbols left after the game name", () => {
  it.each([
    ["Galaxy Trucker: Do What?! — Table Specs & Overview", "Galaxy Trucker: Do What?!", "Table Specs & Overview"],
    ["Challengers! (2022) rules", "Challengers!", "(2022) rules"],
    ["Rulebook for Do What?!", "Do What?!", "Rulebook"],
    ["Challengers!!! ... FAQ", "Challengers!", "FAQ"],
  ])("%s", (title, game, expected) => {
    expect(stripGameName(title, [game])).toBe(expected);
  });
});
