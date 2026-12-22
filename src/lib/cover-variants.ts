import { bestCoverSource, bggImageId, type CoverSize } from "@/lib/covers";

type BggImages = Record<string, { url?: string } | undefined>;

const MAX_CACHED = 3000;
const VARIANTS: Record<CoverSize, string[]> = {
  thumb: ["medium", "itempage", "large"],
  card: ["large", "imagepagezoom", "original"],
  full: ["expanded", "original", "large"],
};

// BGG image URLs are signed per size, so other sizes must be looked up by image id.
const cache = new Map<string, Promise<BggImages | null>>();

async function loadBggImages(id: string): Promise<BggImages | null> {
  try {
    const res = await fetch(`https://api.geekdo.com/api/image/${id}`, {
      headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return ((await res.json()) as { images?: BggImages }).images ?? null;
  } catch {
    return null;
  }
}

function bggImages(id: string): Promise<BggImages | null> {
  const hit = cache.get(id);
  if (hit) return hit;
  const pending = loadBggImages(id).then((images) => {
    if (!images) cache.delete(id);
    return images;
  });
  cache.set(id, pending);
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value!);
  return pending;
}

/** Upstream URLs to try, best match first; the stored URL is always the last resort. */
export async function coverSources(url: string, size: CoverSize): Promise<string[]> {
  const out: string[] = [];
  const id = bggImageId(url);
  if (id) {
    const images = await bggImages(id);
    const variant = VARIANTS[size].map((name) => images?.[name]?.url).find(Boolean);
    if (variant && new URL(variant).hostname === "cf.geekdo-images.com") out.push(variant);
  }
  out.push(bestCoverSource(url), url);
  return Array.from(new Set(out));
}
