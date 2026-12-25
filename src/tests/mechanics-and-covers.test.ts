import { describe, expect, it } from "vitest";
import {
  gameHasMechanic,
  mechanicSearchTerms,
  normalizeMechanicLabel,
  normalizeMechanics,
} from "@/lib/mechanics";
import { isPlaceholderCover, proxyCover, unproxyCover } from "@/lib/covers";
import { imageExtension, isPublicAddress, saveRemoteCover } from "@/lib/cover-store";
import { isSameTitle } from "@/lib/importers/covers-fallback";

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

describe("cover search", () => {
  const MYTHS = "Avalon: The Riven Veil – Myths & Monsters Expansion";

  it("accepts the same product under a shop's title", () => {
    expect(isSameTitle(MYTHS, "Avalon: The Riven Veil - Retail Myths and Monsters Expansion", true)).toBe(true);
    // Not every expansion on a shelf is linked to its base game
    expect(isSameTitle(MYTHS, "Avalon: The Riven Veil – Retail Myths and Monsters Expansion", false)).toBe(true);
    expect(isSameTitle("Звёздные империи", "Звездные Империи", false)).toBe(true);
  });

  it("rejects related products", () => {
    expect(isSameTitle(MYTHS, "Avalon: The Riven Veil - Standard Edition", true)).toBe(false);
    expect(isSameTitle(MYTHS, "Avalon: The Riven Veil Add-ons Bundle (The Fey + Myths & Monster + Mistwalkers)", true)).toBe(false);
    expect(isSameTitle("Challengers!", "Challengers! Expansion", false)).toBe(false);
    expect(isSameTitle("Challengers! Lucky Coins Promo", "Challengers!", true)).toBe(false);
  });

  it("hides placeholders and unwraps proxied covers", () => {
    const url = "https://cf.geekdo-images.com/a/pic1.jpg";
    expect(proxyCover("https://cf.geekdo-images.com/x/pic1657689.jpg")).toBeNull();
    expect(unproxyCover(proxyCover(url)!)).toBe(url);
  });

  it("never downloads from private addresses", async () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.1", "::1", "fd00::1", "::ffff:127.0.0.1", "2002:7f00:1::"]) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
    expect(isPublicAddress("5.222.139.233")).toBe(true);
    expect(isPublicAddress("2a01:4f9::1")).toBe(true);
    expect(await saveRemoteCover("https://localhost/a.jpg", 1)).toBeNull();
    expect(await saveRemoteCover("https://127.0.0.1/a.jpg", 1)).toBeNull();
    expect(await saveRemoteCover("http://example.com/a.jpg", 1)).toBeNull();
  });

  it("recognises images by content", () => {
    expect(imageExtension(Buffer.from("<html>not an image</html>"))).toBeNull();
    expect(imageExtension(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(16)]))).toBe("jpg");
  });
});
