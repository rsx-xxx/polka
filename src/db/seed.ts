import { createSqliteDb } from "./index";
import {
  users,
  games,
  rulebooks,
  players,
  plays,
  playResults,
  events,
  eventRsvps,
  eventVotes,
  invites,
} from "./schema";
import { hashPassword } from "../lib/password";
import { eq } from "drizzle-orm";

export async function seedDatabase(customDb = createSqliteDb()) {
  const existing = customDb.select().from(users).all();
  if (existing.length > 0) {
    console.log(`Database already has ${existing.length} user(s); skipping seed.`);
    return;
  }

  const defaultPassHash = await hashPassword("polka-tabletop-2026");

  const [alex] = customDb
    .insert(users)
    .values({
      username: "alex",
      displayName: "Alex",
      passwordHash: defaultPassHash,
      bioEn: "Asymmetric wargames, sharp card-driven euros, and chaotic space trucking.",
      bioRu: "Асимметричные конфликты, плотные карточные стратегии и космодальнобой по выходным.",
      avatarColor: "#E5A94C",
      isAdmin: true,
    })
    .returning()
    .all();

  const [masha] = customDb
    .insert(users)
    .values({
      username: "masha",
      displayName: "Masha",
      passwordHash: defaultPassHash,
      bioEn: "Cozy engine-builders, trick-taking gems, and tea-friendly 60-minute boxes.",
      bioRu: "Уютные движки, взятки и красивые коробки на час под чай.",
      avatarColor: "#60A5FA",
      isAdmin: false,
    })
    .returning()
    .all();

  customDb
    .insert(invites)
    .values({
      code: "friends-club-2026",
      createdById: alex.id,
      note: "Board game club friends",
      maxUses: 20,
      usesCount: 1,
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    })
    .run();

  // 1. Root (Base Game)
  const [rootGame] = customDb
    .insert(games)
    .values({
      ownerId: alex.id,
      bggId: 237182,
      teseraId: 1119987,
      teseraAlias: "root",
      slug: "root",
      titleEn: "Root",
      titleRu: "Корни",
      taglineEn: "Asymmetric woodland warfare and insurgency for 2–4 factions.",
      taglineRu: "Асимметричная война фракций за власть над Лесом.",
      descEn:
        "Root is a game of adventure and war in which 2 to 4 (1 to 6 with expansions) players battle for control of a vast wilderness. Each faction plays by completely different rules: the Marquise de Cat industrializes the forest, the Eyrie Dynasties follow a volatile decree, the Woodland Alliance stirs sympathy into revolt, and the Vagabond plays all sides.",
      descRu:
        "«Корни» — асимметричная настольная игра о борьбе за власть в лесу. Каждая фракция играет по собственным правилам: Маркиса де Коте строит лесопилки и мастерские, Крылатая династия обязана выполнять растущий Указ, Лесной союз поднимает восстания, а Бродяга выполняет задания и торгует предметами.",
      coverUrl:
        "https://cf.geekdo-images.com/JUAUWaVUzeBgzirhZNmHHw__original/img/E0s2LvtFA1L5YKk-_44D4u2VD2s=/0x0/filters:format(jpeg)/pic4254509.jpg",
      yearPublished: 2018,
      minPlayers: 2,
      maxPlayers: 4,
      bestPlayers: [4],
      recommendedPlayers: [3, 4],
      minPlayTime: 60,
      maxPlayTime: 90,
      playTimeMin: 90,
      weight: 3.85,
      bggRating: 8.07,
      mechanics: ["Action Queue", "Area Majority", "Asymmetric Factions", "Hand Management", "Multi-Use Cards"],
      isExpansion: false,
      isOwned: true,
      scoreTemplateKey: "root",
      hostNotesEn: "Box includes Riverfolk + Underworld sleeves & Exiles and Partisans deck.",
      hostNotesRu: "В базовой коробке лежат протекторы, колода «Изгнанники и партизаны» и органайзер под 8 фракций.",
    })
    .returning()
    .all();

  // Root Expansions
  const [riverfolk] = customDb
    .insert(games)
    .values({
      ownerId: alex.id,
      bggId: 241386,
      teseraId: 1236222,
      teseraAlias: "root-the-riverfolk-expansion",
      slug: "root-riverfolk",
      titleEn: "Root: The Riverfolk Expansion",
      titleRu: "Корни: Речное братство",
      taglineEn: "Adds Riverfolk Company, Lizard Cult, 2nd Vagabond & 5–6 player support.",
      taglineRu: "Добавляет Речное братство, Культ пресмыкающихся, второго Бродягу и режим на 5–6 игроков.",
      descEn: "Expands Root to 1–6 players with mercantile Riverfolk otters and zealous Lizard Cultists.",
      descRu: "Расширяет партию до 6 игроков и добавляет две фракции с высокой дипломатией.",
      coverUrl:
        "https://cf.geekdo-images.com/durhzLYyIypxg7CuVYe82Q__original/img/xrLTlVUWtteTsoXmYLM2KM190DE=/0x0/filters:format(jpeg)/pic4252654.jpg",
      yearPublished: 2018,
      minPlayers: 1,
      maxPlayers: 6,
      bestPlayers: [4, 5],
      recommendedPlayers: [3, 4, 5],
      minPlayTime: 60,
      maxPlayTime: 120,
      playTimeMin: 120,
      weight: 3.88,
      bggRating: 8.31,
      mechanics: ["Asymmetric Factions", "Negotiation"],
      isExpansion: true,
      isOwned: true,
      parentGameId: rootGame.id,
    })
    .returning()
    .all();

  const [underworld] = customDb
    .insert(games)
    .values({
      ownerId: alex.id,
      bggId: 272637,
      teseraId: 1416144,
      teseraAlias: "root-the-underworld-expansion",
      slug: "root-underworld",
      titleEn: "Root: The Underworld Expansion",
      titleRu: "Корни: Подземный мир",
      taglineEn: "Adds Underground Duchy, Corvid Conspiracy + Lake & Mountain maps.",
      taglineRu: "Добавляет Подземное герцогство, Вороний заговор, а также Озёрную и Горную карты.",
      descEn: "Two new factions (moles & crows) plus two new double-sided board maps.",
      descRu: "Кроты, вороны и новое двустороннее поле (Горная и Озёрная карты).",
      coverUrl:
        "https://cf.geekdo-images.com/LzZVgiX-d1nA_MSmZmH5tA__original/img/QjducX9OMQbVZf6ei1bhuKRWlAs=/0x0/filters:format(jpeg)/pic4608840.jpg",
      yearPublished: 2020,
      minPlayers: 2,
      maxPlayers: 6,
      bestPlayers: [4],
      recommendedPlayers: [3, 4, 5],
      minPlayTime: 60,
      maxPlayTime: 120,
      playTimeMin: 105,
      weight: 3.86,
      bggRating: 8.55,
      mechanics: ["Area Majority", "Bluffing"],
      isExpansion: true,
      isOwned: true,
      parentGameId: rootGame.id,
    })
    .returning()
    .all();

  // 2. Arcs
  const [arcsGame] = customDb
    .insert(games)
    .values({
      ownerId: alex.id,
      bggId: 359871,
      teseraId: 2088557,
      teseraAlias: "arcs",
      slug: "arcs",
      titleEn: "Arcs",
      titleRu: "Arcs: Конфликт и крушение в далёком космосе",
      taglineEn: "Sharp trick-taking space opera where players declare the scoring ambitions.",
      taglineRu: "Острая космическая опера на механике взяток, где игроки сами объявляют цели эпохи.",
      descEn:
        "Arcs is a sharp sci-fi strategy game for 2–4 players set in a dark yet silly universe. Seize the initiative via multi-use action cards: copy the lead suit, pivot with one action, or surpass with a higher card—or sacrifice your card to declare an Ambition that everyone fights over this chapter.",
      descRu:
        "Тактическая космическая стратегия Коула Верля на 2–4 игроков. Каждую главу розыгрыш карт по принципу взяток определяет доступные действия (стройка флота, перемещение, бои на разных кубиках, влияние в Суде) и позволяет объявлять Амбиции, за которые начисляются победные очки.",
      coverUrl:
        "https://cf.geekdo-images.com/g9TlY_e-lRG2HsXOsBMG4w__original/img/IubBqrzKhQbb0jgjeeyYqf-9oOM=/0x0/filters:format(png)/pic9944474.png",
      yearPublished: 2024,
      minPlayers: 2,
      maxPlayers: 4,
      bestPlayers: [3, 4],
      recommendedPlayers: [2, 3, 4],
      minPlayTime: 60,
      maxPlayTime: 120,
      playTimeMin: 90,
      weight: 3.24,
      bggRating: 8.19,
      mechanics: ["Trick-taking", "Area Majority", "Dice Rolling", "Multi-Use Cards"],
      isExpansion: false,
      isOwned: true,
      scoreTemplateKey: "generic",
      hostNotesEn: "Leaders & Lore Pack mixed in; recommend teaching without Leaders on first play.",
      hostNotesRu: "Внутри лежит набор «Лидеры и знания» (с памятками на русском).",
    })
    .returning()
    .all();

  // 3. Galaxy Trucker (Second Edition)
  const [galaxyTrucker] = customDb
    .insert(games)
    .values({
      ownerId: alex.id,
      bggId: 336794,
      teseraId: 1875705,
      teseraAlias: "galaxy-trucker-second-edition",
      slug: "galaxy-trucker",
      titleEn: "Galaxy Trucker",
      titleRu: "Космобюро (Космические дальнобойщики)",
      taglineEn: "Frantic real-time spaceship plumbing followed by hilarious meteor disasters.",
      taglineRu: "Безумная сборка корабля из канализационных труб на скорость и полёт сквозь метеориты.",
      descEn:
        "Grab tiles simultaneously from a shared pile in real time to weld engines, lasers, shields, and cargo holds onto your sewer-pipe starship—then watch pirates, meteors, and epidemic cards tear half your ship off on the way to payday.",
      descRu:
        "Сначала все одновременно в реальном времени хватают тайлы со стола, пытаясь собрать звездолёт с пушками, щитами и каютами, а затем летят через колоду приключений, теряя отсеки от метеоритов и пиратов. Побеждает тот, кто заработает больше космокредитов.",
      coverUrl:
        "https://cf.geekdo-images.com/1gQABuftAVgk1qshkMyDEw__original/img/7GY1ZXeZkWkWki5QLAbfdX-EGp0=/0x0/filters:format(jpeg)/pic6125184.jpg",
      yearPublished: 2021,
      minPlayers: 2,
      maxPlayers: 4,
      bestPlayers: [4],
      recommendedPlayers: [3, 4],
      minPlayTime: 20,
      maxPlayTime: 45,
      playTimeMin: 40,
      weight: 2.31,
      bggRating: 7.72,
      mechanics: ["Real-Time", "Tile Placement", "Push Your Luck", "Dice Rolling"],
      isExpansion: false,
      isOwned: true,
      scoreTemplateKey: "galaxy-trucker",
      hostNotesEn: "Perfect opener or closer — 30 minutes even with first-timers.",
      hostNotesRu: "Идеальный филлер на разогрев или финал вечера — объясняется за 4 минуты.",
    })
    .returning()
    .all();

  // 4. Flamecraft (also on Alex's shelf + Masha's shelf)
  const [flamecraft] = customDb
    .insert(games)
    .values({
      ownerId: alex.id,
      bggId: 336986,
      teseraId: 1923440,
      teseraAlias: "flamecraft",
      slug: "flamecraft",
      titleEn: "Flamecraft",
      titleRu: "Мастера пламени",
      taglineEn: "Artisan dragons helping town shopkeepers brew potions, bake bread, and enchant shops.",
      taglineRu: "Ремесленные дракончики помогают лавкам печь хлеб, ковать предметы и творить чары.",
      descEn:
        "As Flamekeepers, players visit town shops to gather goods, place artisan dragons, cast enchantments for reputation, and befriend secret Fancy Dragons for end-game scoring.",
      descRu:
        "Игроки выступают в роли Хранителей пламени: посещают лавки города на неопреновом коврике, размещают ремесленных драконов, накладывают чары ради репутации и выполняют цели причудливых драконов.",
      coverUrl:
        "https://cf.geekdo-images.com/EvGtnsBDcfnKiqSiXHothQ__original/img/7yj8nA0ObuZ1w5AYCThEOK6meWA=/0x0/filters:format(jpeg)/pic6605448.jpg",
      yearPublished: 2022,
      minPlayers: 1,
      maxPlayers: 5,
      bestPlayers: [3, 4],
      recommendedPlayers: [2, 3, 4],
      minPlayTime: 60,
      maxPlayTime: 75,
      playTimeMin: 60,
      weight: 2.19,
      bggRating: 7.48,
      mechanics: ["Worker Placement", "Contracts", "Open Drafting", "Set Collection"],
      isExpansion: false,
      isOwned: true,
      scoreTemplateKey: "flamecraft",
      hostNotesEn: "Deluxe playmat & wooden dragon tokens inside.",
      hostNotesRu: "Версия с неопреновым ковриком и деревянными ресурсами.",
    })
    .returning()
    .all();

  // Give Masha a curated shelf item too so /u/masha works immediately
  customDb
    .insert(games)
    .values({
      ownerId: masha.id,
      bggId: 336986,
      teseraId: 1923440,
      teseraAlias: "flamecraft",
      slug: "flamecraft",
      titleEn: "Flamecraft",
      titleRu: "Мастера пламени",
      taglineEn: "Cozy town worker-placement with artisan dragons.",
      taglineRu: "Уютное размещение рабочих в городе драконов-ремесленников.",
      descEn: "Artisan dragons helping shopkeepers craft goods and enchantments.",
      descRu: "Ремесленные драконы помогают лавкам создавать товары и чары.",
      coverUrl:
        "https://cf.geekdo-images.com/EvGtnsBDcfnKiqSiXHothQ__original/img/7yj8nA0ObuZ1w5AYCThEOK6meWA=/0x0/filters:format(jpeg)/pic6605448.jpg",
      yearPublished: 2022,
      minPlayers: 1,
      maxPlayers: 5,
      bestPlayers: [3],
      recommendedPlayers: [2, 3, 4],
      minPlayTime: 60,
      maxPlayTime: 75,
      playTimeMin: 60,
      weight: 2.19,
      bggRating: 7.48,
      mechanics: ["Worker Placement", "Contracts"],
      isExpansion: false,
      isOwned: true,
      scoreTemplateKey: "flamecraft",
      hostNotesRu: "Могу принести на любую игротеку!",
    })
    .run();

  // Rulebooks (EN + RU PDFs + Markdown Quick Cheat Sheets + Expansion rules)
  customDb
    .insert(rulebooks)
    .values([
      {
        gameId: rootGame.id,
        language: "ru",
        category: "base",
        title: "Законы леса (Полный свод 2023 PDF)",
        urlOrPath: "https://teseraru.com/images/items/2277147/Законы леса (Версия 2023).pdf",
        type: "pdf",
      },
      {
        gameId: rootGame.id,
        language: "en",
        category: "base",
        title: "Law of Root (Comprehensive Reference)",
        type: "markdown",
        content: `# Law of Root — Table Reference

## Golden Rules
- **Rule of a Clearing:** You rule a clearing if you have the **most combined warriors + buildings** there (tokens do **not** count). Ties = **no one rules** (except **Eyrie Dynasties** win ties!).
- **Movement:** To move any number of warriors from clearing A to adjacent clearing B, you **must rule A OR rule B**.
- **Victory:** Immediate win at **30 Victory Points**, or at the start of your Birdsong with a fulfilled **Dominance Card** (available once deck has 10+ VP on board).

## Turn Structure (All Factions)
1. **Birdsong** — Upkeep, craft or score per faction board.
2. **Daylight** — Core actions (battle, march, build, decree).
3. **Evening** — Draw cards, discard down to **5 cards**.

## Combat Resolution
1. Attacker rolls both **0–3** dice.
2. **Attacker takes higher roll** (capped by attacking warriors), **Defender takes lower roll** (capped by defending warriors; Vagabond caps by undamaged swords).
3. **Defenseless Bonus:** +1 extra hit if defender has **0 warriors** in that clearing.
4. Remove warriors first, then player chooses buildings/tokens (+1 VP per enemy cardboard piece removed!).`,
      },
      {
        gameId: rootGame.id,
        language: "ru",
        category: "cheatsheet",
        title: "Быстрая памятка за столом (Ход и Бой)",
        type: "markdown",
        content: `# Корни — Памятка за столом

## Золотые правила
- **Правление на поляне:** Правит тот, у кого **больше всего воинов + зданий** в сумме (**жетоны не считаются!**). При ничьей не правит никто (кроме **Крылатой династии** — птицы выигрывают ничьи).
- **Перемещение:** Чтобы увести воинов с поляны А на соседнюю поляну Б, вы **обязаны править на А ИЛИ на Б**.
- **Победа:** Мгновенно при достижении **30 ПО**, либо в начале своего **Утра** при выполненной карте **Превосходства** (можно сыграть, имея ≥ 10 ПО).

## Расчёт сражения
1. Нападающий бросает оба кубика (**0–3**).
2. **Нападающий наносит старший куб** (но не больше числа своих воинов), **защитник — младший куб** (не больше своих воинов).
3. **Беззащитность:** +1 доп. урон, если у защитника на поляне **0 воинов** (только здания/жетоны).
4. Сначала всегда убираются воины, затем владелец сам выбирает здания/жетоны (**+1 ПО** за каждый убранный чужой жетон или здание!).`,
      },
      {
        gameId: rootGame.id,
        language: "en",
        category: "cheatsheet",
        title: "Reach Budget (Balanced Faction Draft)",
        type: "markdown",
        content: `# Reach Table (Recommended Totals)
- **2 Players:** 17+ Reach
- **3 Players:** 18+ Reach
- **4 Players:** 21+ Reach
- **5 Players:** 25+ Reach
- **6 Players:** 28+ Reach

## Faction Reach Values
- **Marquise de Cat:** \`10\`
- **Underground Duchy:** \`8\`
- **Eyrie Dynasties:** \`7\`
- **Vagabond (1st):** \`5\` · **(2nd):** \`2\`
- **Riverfolk Company:** \`5\`
- **Woodland Alliance:** \`3\`
- **Corvid Conspiracy:** \`3\`
- **Lizard Cult:** \`2\``,
      },
      {
        gameId: riverfolk.id,
        language: "ru",
        category: "expansion",
        title: "Речное братство и Культ ящериц — Нюансы",
        type: "markdown",
        content: `# Дополнение «Речное братство»

## Компания «Речное братство» (Выдры)
- В начале **Утра** других игроков любой игрок может купить услугу (карту с руки, лодки для рек как дорог или наёмников), положив **своих воинов** в блок «Оплата».
- Если на поляне с факторией никто не купил услуги, в своё Утро выдры получают 2 своих воина в Оплату.

## Культ пресмыкающихся (Ящерицы)
- Не сбрасывают карты при ремесле и действиях — карты открываются и уходят в сброс в Вечер, формируя **Масть изгоев** на следующий раунд.
- **Сады дают автоматическое правление** на поляне с садом даже против большего числа чужих воинов!`,
      },
      {
        gameId: underworld.id,
        language: "ru",
        category: "expansion",
        title: "Подземный мир — Кроты, Вороны и Карты",
        type: "markdown",
        content: `# Дополнение «Подземный мир»

## Подземное герцогство (Кроты)
- **Цена сговора:** Потеря любого здания кротов заставляет сбросить случайного назначенного министра, потерять его корону и сбросить карту этой масти!
- Туннели считаются смежными друг другу для кротов.

## Вороний заговор
- Жетоны заговора кладутся лицом вниз (Бомба, Силки, Вымогательство, Рейд).
- Любой враг на поляне с воинами может перед Вечером попытаться **разоблачить** закрытый жетон, показав карту масти поляны.`,
      },
      {
        gameId: arcsGame.id,
        language: "en",
        category: "cheatsheet",
        title: "Arcs — Suit Actions & Dice Cheat Sheet",
        type: "markdown",
        content: `# Arcs — Quick Table Sheet

## Lead vs Follow
- **Lead Player:** Plays 1 face-up action card, gets pips = printed pip count, may **Declare Ambition** (drops pips to 1, sets marker on higher available box, keeps initiative if highest!).
- **Following Players:**
  1. **Surpass:** Same suit, higher number → full pips, can seize initiative!
  2. **Copy:** Any card face-down → 1 pip of the **lead suit**.
  3. **Pivot:** Different suit face-up → 1 pip of **your card's suit**.

## Action Suits
- **Administration:** Tax, Repair, Influence
- **Aggression:** Move, Battle, Secure
- **Construction:** Build, Repair
- **Mobilization:** Move, Influence

## Battle Dice
- **Skirmish (Blue):** Safe — 0–1 hits, never damages yourself.
- **Assault (Red):** Fast & bloody — up to 2 hits, intercepts & self-hits!
- **Raid (Orange):** Steals resources/guild cards & damages buildings, causes outrage if city destroyed!`,
      },
      {
        gameId: arcsGame.id,
        language: "ru",
        category: "cheatsheet",
        title: "Arcs — Памятка по мастям и кубикам боя",
        type: "markdown",
        content: `# Arcs — Быстрая памятка

## Розыгрыш взятки
- **Лидер:** Играет карту лицом вверх, выполняет все символы действий ИЛИ **объявляет Амбицию** (получает только 1 действие, обнуляет номер карты до 0).
- **Следующие игроки:**
  1. **Превзойти (Surpass):** Та же масть и старший номер — все символы карты + перехват инициативы.
  2. **Скопировать (Copy):** Любая карта взакрытую — **1 действие ведущей масти**.
  3. **Сменить курс (Pivot):** Другая масть в открытую — **1 действие своей масти**.

## Кубики сражения
- **Синие (Перестрелка):** Безопасные — 0 или 1 урон, без урона себе.
- **Красные (Штурм):** До 2 урона за куб, но получают урон и перехват от свежих кораблей защитника.
- **Оранжевые (Налёт):** Повреждают здания и крадут ресурсы/карты Суда за ключи.`,
      },
      {
        gameId: galaxyTrucker.id,
        language: "ru",
        category: "cheatsheet",
        title: "Космобюро — Стыковка и награды за рейс",
        type: "markdown",
        content: `# Космобюро — Памятка строителя

## Правила сварки (Этап сборки)
1. Берём тайл **одной рукой** над столом (не над своим планшетом!).
2. Одинарный разъём стыкуется с одинарным или **универсальным (тройным)**; двойной — с двойным или универсальным. Гладкая сторона к разъёму — **брак**!
3. Нос пушек не должен упираться в соседний тайл спереди; сопла двигателей **всегда смотрят строго назад**, и сразу позади них пусто!

## Выплаты в конце полёта
- **Порядок финиша:** 1-е место \`4\` кр. (I рейс) / \`8\` кр. (II) / \`12\` кр. (III).
- **Самый красивый корабль** (меньше всего открытых разъёмов): \`2 / 4 / 6\` кр.
- **Продажа кубов груза:** Красный \`4\`, Жёлтый \`3\`, Зелёный \`2\`, Синий \`1\` (при досрочной посадке делим пополам вверх).
- **Потери (штраф):** \`-1\` кредит за каждый отвалившийся тайл в резерве (максимум списывает до 0 за штраф).`,
      },
      {
        gameId: flamecraft.id,
        language: "ru",
        category: "cheatsheet",
        title: "Мастера пламени — Структура хода и финал",
        type: "markdown",
        content: `# Мастера пламени — Памятка хода

В свой ход посетите новую лавку (если там уже стоят другие драконы — отдайте по **1 товару/монете каждому** игроку там) и выберите **Сбор ИЛИ Чары**:

## Вариант А: Собрать товары
1. **Получите** все товары с лавки, всех драконов и чар в ней.
2. **Разместите** дракона с руки на свободный слот (получив награду слота).
3. **Активируйте** способность **одного** дракона в этой лавке.
4. Если лавка стартовая и заполнена — выложите новую лавку взакрытую.

## Вариант Б: Сотворить чары
1. Оплатите товары чар, положите карту под лавку и получите репутацию + награды.
2. Можете активировать **всех** драконов в этой лавке в любом порядке!

## Подсчёт в финале
- Трек репутации + **1 сердечко за каждую золотую монету** + причудливые драконы (Луны в конце игры).`,
      },
    ])
    .run();

  // Roster players
  const insertedPlayers = customDb
    .insert(players)
    .values([
      { ownerId: alex.id, name: "Alex", avatarColor: "#E5A94C" },
      { ownerId: alex.id, name: "Masha", avatarColor: "#60A5FA" },
      { ownerId: alex.id, name: "Dima", avatarColor: "#4ADE80" },
      { ownerId: alex.id, name: "Kirill", avatarColor: "#F472B6" },
    ])
    .returning()
    .all();

  const [pAlex, pMasha, pDima, pKirill] = insertedPlayers;

  // Play history logs
  const [play1] = customDb
    .insert(plays)
    .values({
      ownerId: alex.id,
      gameId: rootGame.id,
      playedAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
      durationMin: 95,
      expansionsUsed: ["Root: The Underworld Expansion"],
      notes: "Mountain map. Eyrie turmoiled twice on Build, Woodland burst for 9 VP on final turn!",
    })
    .returning()
    .all();

  customDb
    .insert(playResults)
    .values([
      {
        playId: play1.id,
        playerId: pMasha.id,
        score: 30,
        isWinner: true,
        roleOrFaction: "Woodland Alliance",
        scoreBreakdown: { vpTrack: 30, dominance: false },
      },
      {
        playId: play1.id,
        playerId: pAlex.id,
        score: 27,
        isWinner: false,
        roleOrFaction: "Underground Duchy",
        scoreBreakdown: { vpTrack: 27, dominance: false },
      },
      {
        playId: play1.id,
        playerId: pDima.id,
        score: 24,
        isWinner: false,
        roleOrFaction: "Eyrie Dynasties",
        scoreBreakdown: { vpTrack: 24, dominance: false },
      },
      {
        playId: play1.id,
        playerId: pKirill.id,
        score: 21,
        isWinner: false,
        roleOrFaction: "Corvid Conspiracy",
        scoreBreakdown: { vpTrack: 21, dominance: false },
      },
    ])
    .run();

  const [play2] = customDb
    .insert(plays)
    .values({
      ownerId: alex.id,
      gameId: galaxyTrucker.id,
      playedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      durationMin: 40,
      expansionsUsed: [],
      notes: "Class III flight wiped Kirill's starboard engines on card 4.",
    })
    .returning()
    .all();

  customDb
    .insert(playResults)
    .values([
      {
        playId: play2.id,
        playerId: pAlex.id,
        score: 46,
        isWinner: true,
        roleOrFaction: "Yellow Captain",
        scoreBreakdown: { flightCredits: 22, cargo: 18, finishOrder: 8, prettiestShip: 4, lostTiles: -6 },
      },
      {
        playId: play2.id,
        playerId: pDima.id,
        score: 39,
        isWinner: false,
        roleOrFaction: "Blue Captain",
        scoreBreakdown: { flightCredits: 20, cargo: 16, finishOrder: 6, prettiestShip: 0, lostTiles: -3 },
      },
      {
        playId: play2.id,
        playerId: pMasha.id,
        score: 31,
        isWinner: false,
        roleOrFaction: "Green Captain",
        scoreBreakdown: { flightCredits: 15, cargo: 14, finishOrder: 4, prettiestShip: 2, lostTiles: -4 },
      },
      {
        playId: play2.id,
        playerId: pKirill.id,
        score: 18,
        isWinner: false,
        roleOrFaction: "Red Captain",
        scoreBreakdown: { flightCredits: 14, cargo: 12, finishOrder: 0, prettiestShip: 0, lostTiles: -8 },
      },
    ])
    .run();

  const [play3] = customDb
    .insert(plays)
    .values({
      ownerId: alex.id,
      gameId: flamecraft.id,
      playedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      durationMin: 65,
      expansionsUsed: [],
      notes: "Cozy Sunday session — Masha hoarded 11 coins and 3 Moon Fancy Dragons.",
    })
    .returning()
    .all();

  customDb
    .insert(playResults)
    .values([
      {
        playId: play3.id,
        playerId: pMasha.id,
        score: 64,
        isWinner: true,
        roleOrFaction: "Pink Flamekeeper",
        scoreBreakdown: { reputation: 42, coins: 11, fancyDragons: 11 },
      },
      {
        playId: play3.id,
        playerId: pAlex.id,
        score: 58,
        isWinner: false,
        roleOrFaction: "Gold Flamekeeper",
        scoreBreakdown: { reputation: 43, coins: 7, fancyDragons: 8 },
      },
      {
        playId: play3.id,
        playerId: pDima.id,
        score: 51,
        isWinner: false,
        roleOrFaction: "Teal Flamekeeper",
        scoreBreakdown: { reputation: 38, coins: 6, fancyDragons: 7 },
      },
    ])
    .run();

  // Sample Game Night event (/night/sunday-woodland)
  const [sundayNight] = customDb
    .insert(events)
    .values({
      ownerId: alex.id,
      slug: "sunday-woodland",
      title: "Воскресная игротека у Алекса / Sunday Table",
      scheduledAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      location: "Kitchen Table · 18:30",
      targetPlayers: 4,
      maxDurationMin: 120,
      notes: "Pick 1 heavy main event + 1 quick closer! Pizza arrives at 19:00.",
      status: "open",
    })
    .returning()
    .all();

  customDb
    .insert(eventRsvps)
    .values([
      { eventId: sundayNight.id, guestName: "Alex", guestToken: "seed-alex", status: "going" },
      { eventId: sundayNight.id, guestName: "Masha", guestToken: "seed-masha", status: "going" },
      { eventId: sundayNight.id, guestName: "Dima", guestToken: "seed-dima", status: "going" },
    ])
    .run();

  customDb
    .insert(eventVotes)
    .values([
      { eventId: sundayNight.id, gameId: rootGame.id, guestName: "Alex", guestToken: "seed-alex" },
      { eventId: sundayNight.id, gameId: rootGame.id, guestName: "Dima", guestToken: "seed-dima" },
      { eventId: sundayNight.id, gameId: arcsGame.id, guestName: "Alex", guestToken: "seed-alex" },
      { eventId: sundayNight.id, gameId: flamecraft.id, guestName: "Masha", guestToken: "seed-masha" },
      { eventId: sundayNight.id, gameId: galaxyTrucker.id, guestName: "Dima", guestToken: "seed-dima" },
      { eventId: sundayNight.id, gameId: galaxyTrucker.id, guestName: "Masha", guestToken: "seed-masha" },
    ])
    .run();

  const totalGames = customDb.select().from(games).where(eq(games.ownerId, alex.id)).all().length;
  console.log(`Seeded Polka DB: 2 users (@alex, @masha), ${totalGames} games+expansions on @alex, 3 plays, 1 game night.`);
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seedDatabase().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
