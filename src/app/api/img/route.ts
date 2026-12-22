import { NextResponse } from "next/server";
import { COVER_HOSTS, parseCoverSize } from "@/lib/covers";
import { coverSources } from "@/lib/cover-variants";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

async function fetchImage(url: string): Promise<{ body: ArrayBuffer; type: string } | number> {
  try {
    const upstream = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
        // No AVIF: Android below 12 cannot decode it, and Tesera sends it whenever it is offered.
        Accept: "image/webp,image/jpeg,image/png,image/*;q=0.5",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!upstream.ok) return upstream.status === 404 ? 404 : 502;
    const type = upstream.headers.get("content-type") || "image/jpeg";
    if (!type.toLowerCase().startsWith("image/")) return 502;
    if (Number(upstream.headers.get("content-length") || 0) > MAX_IMAGE_BYTES) return 413;
    const body = await upstream.arrayBuffer();
    return body.byteLength > MAX_IMAGE_BYTES ? 413 : { body, type };
  } catch {
    return 504;
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = searchParams.get("u")?.trim();
  if (!raw) {
    return NextResponse.json({ error: "Missing url" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return NextResponse.json({ error: "Invalid url" }, { status: 400 });
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return NextResponse.json({ error: "Unsupported protocol" }, { status: 400 });
  }
  if (!COVER_HOSTS.has(parsed.hostname.toLowerCase())) {
    return NextResponse.json({ error: "Host not allowed" }, { status: 403 });
  }

  const sources = await coverSources(parsed.toString(), parseCoverSize(searchParams.get("s")));
  let status = 502;
  for (const [index, source] of sources.entries()) {
    const result = await fetchImage(source);
    if (typeof result === "number") {
      status = result;
      continue;
    }
    return new NextResponse(result.body, {
      status: 200,
      headers: {
        "Content-Type": result.type,
        // A fallback may be low-res, so let clients pick up the better one soon.
        "Cache-Control":
          index === 0
            ? "public, max-age=2592000, stale-while-revalidate=86400"
            : "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  return new NextResponse(null, { status, headers: { "Cache-Control": "no-store" } });
}
