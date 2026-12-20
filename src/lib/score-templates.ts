export interface ScoreFieldSpec {
  key: string;
  labelEn: string;
  labelRu: string;
  multiplier?: number;
  type: "number" | "boolean";
}

export interface ScoreTemplateDefinition {
  key: string;
  nameEn: string;
  nameRu: string;
  roleLabelEn: string;
  roleLabelRu: string;
  roleOptions?: string[];
  winCondition: "highest" | "root-dominance";
  fields: ScoreFieldSpec[];
}

export const SCORE_TEMPLATES: Record<string, ScoreTemplateDefinition> = {
  root: {
    key: "root",
    nameEn: "Root — Woodland Warfare",
    nameRu: "Корни — Война фракций",
    roleLabelEn: "Faction",
    roleLabelRu: "Фракция",
    roleOptions: [
      "Marquise de Cat",
      "Eyrie Dynasties",
      "Woodland Alliance",
      "Vagabond",
      "Riverfolk Company",
      "Lizard Cult",
      "Underground Duchy",
      "Corvid Conspiracy",
      "Lord of the Hundreds",
      "Keepers in Iron",
    ],
    winCondition: "root-dominance",
    fields: [
      { key: "vpTrack", labelEn: "Victory Points (0–30)", labelRu: "Трек ПО (0–30)", type: "number" },
      {
        key: "dominance",
        labelEn: "Dominance Fulfilled",
        labelRu: "Победа Превосходством",
        type: "boolean",
      },
    ],
  },
  "galaxy-trucker": {
    key: "galaxy-trucker",
    nameEn: "Galaxy Trucker — Cosmic Credits",
    nameRu: "Космобюро — Космокредиты",
    roleLabelEn: "Ship Color",
    roleLabelRu: "Цвет корабля",
    roleOptions: ["Yellow Captain", "Blue Captain", "Green Captain", "Red Captain"],
    winCondition: "highest",
    fields: [
      {
        key: "flightCredits",
        labelEn: "Adventure Credits",
        labelRu: "Кредиты в полёте",
        type: "number",
      },
      { key: "cargo", labelEn: "Cargo Blocks Sold", labelRu: "Продажа грузов", type: "number" },
      {
        key: "finishOrder",
        labelEn: "Finish Order Bonus",
        labelRu: "Бонус за порядок финиша",
        type: "number",
      },
      {
        key: "prettiestShip",
        labelEn: "Best Looking Ship",
        labelRu: "Самый красивый корабль",
        type: "number",
      },
      {
        key: "lostTiles",
        labelEn: "Lost Tiles (−1 each)",
        labelRu: "Отвалившиеся тайлы (−1)",
        multiplier: -1,
        type: "number",
      },
    ],
  },
  flamecraft: {
    key: "flamecraft",
    nameEn: "Flamecraft — Reputation",
    nameRu: "Мастера пламени — Репутация",
    roleLabelEn: "Flamekeeper",
    roleLabelRu: "Хранитель",
    roleOptions: [
      "Red Flamekeeper",
      "Blue Flamekeeper",
      "Yellow Flamekeeper",
      "Pink Flamekeeper",
      "Teal Flamekeeper",
    ],
    winCondition: "highest",
    fields: [
      {
        key: "reputation",
        labelEn: "Reputation Track",
        labelRu: "Трек репутации",
        type: "number",
      },
      {
        key: "coins",
        labelEn: "Gold Coins (1 VP each)",
        labelRu: "Золотые монеты (по 1 ПО)",
        type: "number",
      },
      {
        key: "fancyDragons",
        labelEn: "Fancy Dragons (Moon)",
        labelRu: "Причудливые драконы (Луны)",
        type: "number",
      },
    ],
  },
};

export function computePlayerTotal(
  template: ScoreTemplateDefinition | null,
  values: Record<string, number | boolean>,
  rounds: number[]
): number {
  if (!template) {
    return rounds.reduce((acc, n) => acc + (Number(n) || 0), 0);
  }
  return template.fields.reduce((sum, f) => {
    if (f.type === "boolean") return sum;
    const raw = Number(values[f.key] || 0);
    return sum + raw * (f.multiplier ?? 1);
  }, 0);
}
