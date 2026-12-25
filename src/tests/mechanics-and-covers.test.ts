import { describe, expect, it } from "vitest";
import {
  gameHasMechanic,
  mechanicSearchTerms,
  normalizeMechanicLabel,
  normalizeMechanics,
} from "@/lib/mechanics";
import { isPlaceholderCover } from "@/lib/importers/covers-fallback";

describe("mechanics recognition", () => {
  it("recognises Area Majority / Influence as Area Control", () => {
    expect(normalizeMechanicLabel("Area Majority / Influence")).toBe("Area Control");
    expect(normalizeMechanicLabel("Area Majority")).toBe("Area Control");
    expect(normalizeMechanicLabel("Area Control")).toBe("Area Control");
    expect(normalizeMechanics(["Hand Management", "Area Majority / Influence", "Area Control"])).toEqual([
      "Hand Management",
      "Area Control",
    ]);
    expect(gameHasMechanic(["Area Majority / Influence", "Dice Rolling"], "Area Control")).toBe(true);
    expect(mechanicSearchTerms(["Area Majority / Influence"]).toLowerCase()).toContain("area control");
  });
});

describe("cover placeholder detection", () => {
  it("flags empty and BGG no-image placeholders", () => {
    expect(isPlaceholderCover(null)).toBe(true);
    expect(isPlaceholderCover("https://cf.geekdo-images.com/zxVVmggUBHJHgnJgvyhEgQ__original/img/pic1657689.jpg")).toBe(true);
    expect(isPlaceholderCover("https://cf.geekdo-images.com/abc/real-cover.jpg")).toBe(false);
  });
});
