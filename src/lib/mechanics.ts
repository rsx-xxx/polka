/**
 * Recognises common board-game mechanic aliases (e.g. BGG's "Area Majority / Influence")
 * so users can find and filter them under the familiar name ("Area Control").
 */
const MECHANIC_ALIASES: Record<string, string> = {
  "area majority / influence": "Area Control",
  "area majority": "Area Control",
  "area influence": "Area Control",
  "area control": "Area Control",
  "контроль территорий": "Area Control",
};

export function normalizeMechanicLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  return MECHANIC_ALIASES[key] ?? raw.trim();
}

export function normalizeMechanics(mechanics: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of mechanics) {
    const label = normalizeMechanicLabel(m);
    if (label && !seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
  }
  return out;
}

export function gameHasMechanic(gameMechanics: string[], target: string): boolean {
  const want = normalizeMechanicLabel(target).toLowerCase();
  return gameMechanics.some((m) => normalizeMechanicLabel(m).toLowerCase() === want);
}

export function mechanicSearchTerms(gameMechanics: string[]): string {
  const terms = new Set<string>();
  for (const m of gameMechanics) {
    terms.add(m);
    const norm = normalizeMechanicLabel(m);
    terms.add(norm);
    if (norm === "Area Control") {
      terms.add("контроль территорий");
    }
  }
  return Array.from(terms).join(" ");
}
