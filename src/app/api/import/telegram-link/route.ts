import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isSafeTelegramPhotoUrl } from "@/lib/telegram";

function decodeEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function extractMeta(html: string, property: string): string | null {
  const re1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`,
    "i"
  );
  const m = html.match(re1) || html.match(re2);
  return m?.[1] ? decodeEntities(m[1]) : null;
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let raw = "";
  try {
    const body = (await req.json()) as { input?: string };
    raw = String(body.input || "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (!raw) {
    return NextResponse.json({ error: "Provide a Telegram @handle or t.me link" }, { status: 400 });
  }

  // Normalize `@SnailDashaT` or `t.me/RussianPoliticum/107` -> strict https://t.me/...
  let normalized = raw;
  if (normalized.startsWith("@")) {
    normalized = `https://t.me/${normalized.slice(1)}`;
  } else if (/^(t\.me|telegram\.me)\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return NextResponse.json({ error: "Invalid Telegram link or handle" }, { status: 400 });
  }

  const host = parsed.hostname.toLowerCase();
  if (parsed.protocol !== "https:" || (host !== "t.me" && host !== "telegram.me")) {
    return NextResponse.json({ error: "Only t.me / telegram.me links are supported" }, { status: 400 });
  }

  const pathMatch = parsed.pathname.match(/^\/(?:s\/)?([a-z0-9_]{3,64})(?:\/(\d+))?\/?$/i);
  if (!pathMatch) {
    return NextResponse.json({ error: "Unsupported Telegram URL format" }, { status: 400 });
  }

  const channel = pathMatch[1];
  const postId = pathMatch[2] || null;
  const canonicalUrl = postId
    ? `https://t.me/${channel}/${postId}`
    : `https://t.me/${channel}`;

  try {
    const res = await fetch(canonicalUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; PolkaBot/1.0; +https://wiki.deltaclans.win)",
        Accept: "text/html",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Telegram returned HTTP ${res.status}` },
        { status: 502 }
      );
    }

    const html = await res.text();
    const ogTitle = extractMeta(html, "og:title") || channel;
    const ogDesc = extractMeta(html, "og:description") || "";
    const ogImage = isSafeTelegramPhotoUrl(extractMeta(html, "og:image"));

    // Clean Telegram's default "Telegram: Contact @..." prefix if present
    const cleanTitle = ogTitle
      .replace(/^Telegram:\s*(Contact|View)\s*@?/i, "")
      .replace(/\s*[–—-]\s*Telegram$/i, "")
      .trim();

    const isCyrillic = /[а-яё]/i.test(cleanTitle);

    return NextResponse.json({
      telegramUrl: canonicalUrl,
      isPost: Boolean(postId),
      titleEn: isCyrillic ? "" : cleanTitle,
      titleRu: isCyrillic ? cleanTitle : "",
      description: ogDesc.slice(0, 1000),
      coverUrl: ogImage,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not fetch preview from Telegram" },
      { status: 504 }
    );
  }
}
