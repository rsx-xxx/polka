import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isSafeTelegramPhotoUrl } from "@/lib/telegram";
import { tryDownloadTelegramPostPdfViaMtproto } from "@/lib/telegram-mtproto";
import { cleanGameTitle, sanitizeEnRuText } from "@/lib/utils";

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

function extractTelegramMediaUrls(html: string): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();

  // 1. Post & channel photo wraps: background-image:url('https://cdn4.telesco.pe/file/...')
  const bgRegex = /tgme_widget_message_(?:photo|video_thumb)[^>]*style=["'][^"']*url\(['"]?(https:\/\/[^'")\s]+)['"]?\)/gi;
  let m: RegExpExecArray | null;
  while ((m = bgRegex.exec(html)) !== null) {
    const safe = isSafeTelegramPhotoUrl(decodeEntities(m[1]));
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      urls.push(safe);
    }
  }

  // 2. Fallback: any telesco.pe / cdn-telegram.org image URLs in photo elements
  const anyImgRegex = /https:\/\/[a-z0-9.-]*(?:telesco\.pe|cdn-telegram\.org)\/file\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)/gi;
  while ((m = anyImgRegex.exec(html)) !== null) {
    const safe = isSafeTelegramPhotoUrl(m[0]);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      urls.push(safe);
    }
  }

  return urls;
}

function extractPostText(html: string): string | null {
  const m = html.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
  if (!m?.[1]) return null;
  const plain = m[1]
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
  return decodeEntities(plain) || null;
}

function extractDocumentTitle(html: string): string | null {
  const m = html.match(/<div class="tgme_widget_message_document_title[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
  if (!m?.[1]) return null;
  return decodeEntities(m[1].replace(/<[^>]+>/g, "")) || null;
}

function extractVideoLinksFromChannel(html: string, channel: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();

  // 1. Direct YouTube / VK / RuTube links mentioned in channel posts
  const extRe =
    /https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=[a-zA-Z0-9_-]{11}|youtu\.be\/[a-zA-Z0-9_-]{11}|vk\.com\/video-?\d+_\d+|rutube\.ru\/video\/[a-zA-Z0-9]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = extRe.exec(html)) !== null) {
    if (!seen.has(m[0])) {
      seen.add(m[0]);
      found.push(m[0]);
    }
  }

  // 2. Native Telegram video posts in the channel feed
  const tgVidRe = new RegExp(
    `href=["'](https:\\/\\/t\\.me\\/${channel}\\/(\\d+))["'][^>]*class=["'][^"']*tgme_widget_message_video_player`,
    "gi"
  );
  while ((m = tgVidRe.exec(html)) !== null) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      found.push(m[1]);
    }
  }
  const tgVidRe2 = new RegExp(
    `class=["'][^"']*tgme_widget_message_video_player[^"']*["'][^>]*href=["'](https:\\/\\/t\\.me\\/${channel}\\/(\\d+))["']`,
    "gi"
  );
  while ((m = tgVidRe2.exec(html)) !== null) {
    if (!seen.has(m[1])) {
      seen.add(m[1]);
      found.push(m[1]);
    }
  }

  return found.slice(0, 8);
}

async function fetchHtmlSafe(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          `Mozilla/5.0 (compatible; PolkaBot/1.0; +${process.env.NEXT_PUBLIC_APP_URL || "https://github.com/rsx-xxx/polka"})`,
        Accept: "text/html",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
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

  const [mainHtml, embedHtml, channelFeedHtml] = await Promise.all([
    fetchHtmlSafe(canonicalUrl),
    postId ? fetchHtmlSafe(`https://t.me/${channel}/${postId}?embed=1`) : Promise.resolve(null),
    fetchHtmlSafe(`https://t.me/s/${channel}`),
  ]);

  if (!mainHtml && !embedHtml && !channelFeedHtml) {
    return NextResponse.json(
      { error: "Could not fetch preview from Telegram" },
      { status: 504 }
    );
  }

  const baseHtml = mainHtml || channelFeedHtml || embedHtml || "";
  const ogTitle = extractMeta(baseHtml, "og:title") || channel;
  const ogDesc = extractMeta(baseHtml, "og:description") || "";
  const ogImage = isSafeTelegramPhotoUrl(extractMeta(baseHtml, "og:image"));

  const postPhotos = embedHtml ? extractTelegramMediaUrls(embedHtml) : [];
  const channelPhotos = channelFeedHtml ? extractTelegramMediaUrls(channelFeedHtml) : [];

  // Deduplicate suggested images: post photos first, then channel feed photos, then og:image
  const suggestedImages: string[] = [];
  const seen = new Set<string>();
  for (const url of [...postPhotos, ...channelPhotos, ...(ogImage ? [ogImage] : [])]) {
    if (!seen.has(url)) {
      seen.add(url);
      suggestedImages.push(url);
      if (suggestedImages.length >= 16) break;
    }
  }

  // Prefer actual post photo over generic channel avatar
  const coverUrl = postPhotos[0] || channelPhotos[0] || ogImage || null;
  const postText = embedHtml ? extractPostText(embedHtml) : null;
  const description = sanitizeEnRuText(postText || ogDesc || "").slice(0, 1000);
  const documentTitle = embedHtml ? extractDocumentTitle(embedHtml) : null;
  const videoUrls = [
    ...(embedHtml ? extractVideoLinksFromChannel(embedHtml, channel) : []),
    ...(channelFeedHtml ? extractVideoLinksFromChannel(channelFeedHtml, channel) : []),
  ];
  const uniqueVideos = Array.from(new Set(videoUrls));

  // Clean Telegram's default "Telegram: Contact @..." prefix and generic "Board Game / Карточная игра" words
  const cleanTitle = cleanGameTitle(
    sanitizeEnRuText(
      ogTitle
        .replace(/^Telegram:\s*(Contact|View)\s*@?/i, "")
        .replace(/\s*[–—-]\s*Telegram$/i, "")
        .trim()
    )
  );

  const isCyrillic = /[а-яё]/i.test(cleanTitle);

  // If MTProto session credentials are configured on the server and this post has a PDF,
  // download the real PDF locally automatically (otherwise fall back to the t.me link + DM forward).
  let resolvedPdfUrl: string | null = documentTitle || postId ? canonicalUrl : null;
  let resolvedPdfTitle: string | null = documentTitle;
  let pdfDownloadedLocally = false;
  if (postId && (!documentTitle || /\.pdf$/i.test(documentTitle))) {
    const mt = await tryDownloadTelegramPostPdfViaMtproto(channel, Number(postId));
    if (mt) {
      resolvedPdfUrl = mt.localUrl;
      resolvedPdfTitle = mt.fileName || documentTitle;
      pdfDownloadedLocally = true;
    }
  }

  return NextResponse.json({
    telegramUrl: canonicalUrl,
    isPost: Boolean(postId),
    titleEn: isCyrillic ? "" : cleanTitle,
    titleRu: isCyrillic ? cleanTitle : "",
    description,
    coverUrl,
    suggestedImages,
    rulesPdfUrl: resolvedPdfUrl,
    rulesPdfTitle: resolvedPdfTitle,
    pdfDownloadedLocally,
    rulesVideoUrl: uniqueVideos[0] || null,
    videoUrls: uniqueVideos,
  });
}
