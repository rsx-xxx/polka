/** thumb ≈ 500px, card ≈ 1024px, full = largest available (up to 2400px). */
export type CoverSize = "thumb" | "card" | "full";

export const COVER_HOSTS = new Set([
  "cf.geekdo-images.com",
  "s.tesera.ru",
  "teseraru.com",
  "images.unsplash.com",
]);

/** BGG's "no image available" picture. */
export const BGG_NO_IMAGE = "pic1657689";

export function isPlaceholderCover(url: string | null | undefined): boolean {
  return !url || url.includes(BGG_NO_IMAGE);
}

export function isAllowedCoverHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (COVER_HOSTS.has(host)) return true;
  return (
    host === "t.me" ||
    host === "telegram.org" ||
    host.endsWith(".telegram.org") ||
    host === "telesco.pe" ||
    host.endsWith(".telesco.pe") ||
    host === "cdn-telegram.org" ||
    host.endsWith(".cdn-telegram.org")
  );
}

export function parseCoverSize(raw: string | null | undefined): CoverSize {
  return raw === "thumb" || raw === "full" ? raw : "card";
}

/** Tesera serves the untouched upload when the "/200x200xpa/" resize segment is removed. */
export function bestCoverSource(url: string): string {
  return /^https?:\/\/s\.tesera\.ru\//i.test(url)
    ? url.replace(/\/\d+x\d+x[a-z]+\//i, "/")
    : url;
}

export function bggImageId(url: string): string | null {
  if (!/^https?:\/\/cf\.geekdo-images\.com\//i.test(url)) return null;
  return url.match(/\/pic(\d+)\.[a-z]+$/i)?.[1] ?? null;
}

/**
 * Routes external covers through same-origin /api/img, so clients never depend on
 * direct access to the BGG / Tesera CDNs. Local and unknown URLs are returned untouched.
 */
export function proxyCover(url: string | null | undefined, size: CoverSize = "card"): string | null {
  if (!url || isPlaceholderCover(url)) return null;
  if (url.startsWith("/")) return url;
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return url;
  }
  if (!isAllowedCoverHost(host)) return url;
  return `/api/img?u=${encodeURIComponent(url)}&s=${size}`;
}

/** The original address behind a proxied cover, for clients that send back the URL they were given. */
export function unproxyCover(url: string): string {
  if (!url.startsWith("/api/img?")) return url;
  return new URLSearchParams(url.slice("/api/img?".length)).get("u") || url;
}

/** Switches an already proxied cover to another size. */
export function sizedCover(url: string, size: CoverSize): string {
  if (!url.startsWith("/api/img?")) return url;
  const params = new URLSearchParams(url.slice("/api/img?".length));
  params.set("s", size);
  return `/api/img?${params.toString()}`;
}
