import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, rulebooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { cleanGameTitle, slugify } from "@/lib/utils";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

function coversDir(): string {
  const uploadsRoot = process.env.UPLOADS_DIR || "./data/uploads";
  const dir = path.resolve(/*turbopackIgnore: true*/ uploadsRoot, "covers");
  fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  return dir;
}

function isValidImageBytes(bytes: Buffer): boolean {
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isGif =
    bytes.length >= 6 &&
    (bytes.subarray(0, 6).toString("ascii") === "GIF87a" ||
      bytes.subarray(0, 6).toString("ascii") === "GIF89a");
  const isWebp =
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP";
  const isFtyp = bytes.length >= 12 && bytes.subarray(4, 8).toString("ascii") === "ftyp";
  return isJpeg || isPng || isGif || isWebp || isFtyp;
}

function uniqueOwnerSlug(ownerId: number, desired: string): string {
  const base = slugify(desired) || "custom-game";
  let candidate = base;
  let suffix = 2;
  while (
    db
      .select({ id: games.id })
      .from(games)
      .where(and(eq(games.ownerId, ownerId), eq(games.slug, candidate)))
      .get()
  ) {
    candidate = `${base}-${suffix++}`;
  }
  return candidate;
}

async function persistTelegramCdnImage(url: string, userId: number, idx: number): Promise<string> {
  if (!/^https:\/\/([a-z0-9-]+\.)?(telesco\.pe|cdn-telegram\.org)\//i.test(url)) {
    return url;
  }
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
        Accept: "image/webp,image/jpeg,image/png,image/*;q=0.5",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return url;
    const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const ext = ALLOWED_TYPES[ct] || "jpg";
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_BYTES || !isValidImageBytes(bytes)) return url;
    const filename = `c-${userId}-${Date.now() + idx}.${ext}`;
    fs.writeFileSync(/*turbopackIgnore: true*/ path.join(coversDir(), filename), bytes);
    return `/api/covers/${filename}`;
  } catch {
    return url;
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const titleEn = String(form.get("titleEn") || "").trim().slice(0, 120);
  const titleRu = String(form.get("titleRu") || "").trim().slice(0, 120) || null;
  if (!titleEn && !titleRu) {
    return NextResponse.json({ error: "Game title is required" }, { status: 400 });
  }

  const effectiveTitleEn = cleanGameTitle(titleEn || titleRu!);
  const desc = String(form.get("description") || "").trim().slice(0, 1200) || null;
  const minPlayers = Math.max(1, Math.min(30, Number(form.get("minPlayers") || 2) || 2));
  const maxPlayers = Math.max(minPlayers, Math.min(30, Number(form.get("maxPlayers") || 4) || 4));
  const playTimeMin = Math.max(5, Math.min(1200, Number(form.get("playTimeMin") || 45) || 45));
  const weight = Math.max(0, Math.min(5, Number(form.get("weight") || 2.0) || 0));
  const yearRaw = Number(form.get("yearPublished") || 0);
  const yearPublished = yearRaw >= 1900 && yearRaw <= 2100 ? yearRaw : null;
  const isWishlisted = String(form.get("wishlist") || "false") === "true";
  const rawTgUrl = String(form.get("telegramUrl") || "").trim().slice(0, 300);
  const telegramUrl = rawTgUrl
    ? rawTgUrl.startsWith("@")
      ? `https://t.me/${rawTgUrl.slice(1)}`
      : /^https?:\/\/(t\.me|telegram\.me)\//i.test(rawTgUrl)
        ? rawTgUrl
        : null
    : null;
  const remoteCoverRaw = String(form.get("remoteCoverUrl") || "").trim();
  const rawGallery = String(form.get("galleryUrls") || "").trim();
  let galleryUrls: string[] = [];
  if (rawGallery) {
    try {
      const parsed = JSON.parse(rawGallery) as unknown;
      if (Array.isArray(parsed)) {
        galleryUrls = parsed
          .filter((u): u is string => typeof u === "string")
          .map((u) => u.trim())
          .filter((u) => /^https?:\/\/|^\/api\/covers\//i.test(u))
          .slice(0, 16);
      }
    } catch {
      // Ignore malformed gallery JSON
    }
  }

  let coverUrl: string | null = null;
  if (
    remoteCoverRaw &&
    /^https:\/\/([a-z0-9-]+\.)?(t\.me|telegram\.org|telesco\.pe|cdn-telegram\.org)\//i.test(
      remoteCoverRaw
    )
  ) {
    coverUrl = await persistTelegramCdnImage(remoteCoverRaw, user.id, 0);
  }
  if (galleryUrls.length > 0) {
    galleryUrls = await Promise.all(
      galleryUrls.map((u, idx) => persistTelegramCdnImage(u, user.id, idx + 1))
    );
  }
  const coverFile = form.get("cover");
  if (coverFile instanceof File && coverFile.size > 0) {
    if (coverFile.size > MAX_BYTES) {
      return NextResponse.json({ error: "Cover image must be 10 MB or smaller" }, { status: 400 });
    }
    const rawExt = (coverFile.name.split(".").pop() || "").toLowerCase();
    const ext =
      ALLOWED_TYPES[coverFile.type.toLowerCase()] ||
      (["jpg", "jpeg", "png", "webp", "gif", "avif"].includes(rawExt)
        ? rawExt === "jpeg"
          ? "jpg"
          : rawExt
        : "");
    if (!ext) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WebP, GIF, or AVIF cover images are allowed" },
        { status: 400 }
      );
    }
    const bytes = Buffer.from(await coverFile.arrayBuffer());
    if (!isValidImageBytes(bytes)) {
      return NextResponse.json({ error: "Invalid image file content" }, { status: 400 });
    }
    const filename = `c-${user.id}-${Date.now()}.${ext}`;
    fs.writeFileSync(/*turbopackIgnore: true*/ path.join(coversDir(), filename), bytes);
    coverUrl = `/api/covers/${filename}`;
  }

  const slug = uniqueOwnerSlug(user.id, effectiveTitleEn);
  const [created] = db
    .insert(games)
    .values({
      ownerId: user.id,
      slug,
      titleEn: effectiveTitleEn,
      titleRu,
      descEn: desc,
      descRu: titleRu ? desc : null,
      coverUrl,
      galleryUrls,
      yearPublished,
      minPlayers,
      maxPlayers,
      minPlayTime: playTimeMin,
      maxPlayTime: playTimeMin,
      playTimeMin,
      weight: Number(weight.toFixed(2)),
      isExpansion: false,
      isOwned: !isWishlisted,
      isWishlisted,
      telegramUrl,
      scoreTemplateKey: "generic",
    })
    .returning()
    .all();

  // Deduplicate attached rule URLs so the same link is never inserted twice
  const seenRuleUrls = new Set<string>();
  const normUrl = (u: string) =>
    u.trim().toLowerCase().replace(/^https?:\/\/telegram\.me\//, "https://t.me/").replace(/\/+$/, "");

  const rulesPdfUrl = String(form.get("rulesPdfUrl") || "").trim();
  const rulesPdfFile = form.get("rulesPdf");

  // 1. Uploaded PDF file takes priority
  if (rulesPdfFile instanceof File && rulesPdfFile.size > 0 && rulesPdfFile.size <= 30 * 1024 * 1024) {
    const uploadsRoot = process.env.UPLOADS_DIR || "./data/uploads";
    fs.mkdirSync(/*turbopackIgnore: true*/ path.resolve(/*turbopackIgnore: true*/ uploadsRoot), {
      recursive: true,
    });
    const bytes = Buffer.from(await rulesPdfFile.arrayBuffer());
    const isPdf = bytes.length >= 4 && bytes.subarray(0, 4).toString("ascii") === "%PDF";
    if (isPdf) {
      const pdfName = `${created.slug}-${titleRu ? "ru" : "en"}-${Date.now()}.pdf`;
      fs.writeFileSync(
        /*turbopackIgnore: true*/ path.join(
          path.resolve(/*turbopackIgnore: true*/ uploadsRoot),
          pdfName
        ),
        bytes
      );
      db.insert(rulebooks)
        .values({
          gameId: created.id,
          language: titleRu ? "ru" : "en",
          category: "base",
          title: titleRu ? "Правила (PDF)" : "Rulebook (PDF)",
          urlOrPath: `/api/rulebooks/files/${pdfName}`,
          type: "pdf",
        })
        .run();
    }
  }

  // 2. Direct PDF URL (if remote URL is a real PDF, download & cache locally!)
  if (rulesPdfUrl && /^https?:\/\//i.test(rulesPdfUrl)) {
    const k = normUrl(rulesPdfUrl);
    if (!seenRuleUrls.has(k)) {
      seenRuleUrls.add(k);
      let storedUrl = rulesPdfUrl;
      try {
        const res = await fetch(rulesPdfUrl, {
          redirect: "follow",
          signal: AbortSignal.timeout(10000),
        });
        if (res.ok && (res.headers.get("content-type") || "").toLowerCase().includes("application/pdf")) {
          const bytes = Buffer.from(await res.arrayBuffer());
          if (bytes.length >= 4 && bytes.length <= 30 * 1024 * 1024 && bytes.subarray(0, 4).toString("ascii") === "%PDF") {
            const uploadsRoot = process.env.UPLOADS_DIR || "./data/uploads";
            const dir = path.resolve(/*turbopackIgnore: true*/ uploadsRoot);
            fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
            const pdfName = `${created.slug}-${titleRu ? "ru" : "en"}-${Date.now()}.pdf`;
            fs.writeFileSync(/*turbopackIgnore: true*/ path.join(dir, pdfName), bytes);
            storedUrl = `/api/rulebooks/files/${pdfName}`;
          }
        }
      } catch {
        // Keep original URL if remote download fails
      }
      db.insert(rulebooks)
        .values({
          gameId: created.id,
          language: titleRu ? "ru" : "en",
          category: "base",
          title: titleRu ? "Правила (PDF)" : "Rulebook (PDF)",
          urlOrPath: storedUrl,
          type: "pdf",
        })
        .run();
    }
  }

  // 3. Telegram post link (only if not already added above)
  if (telegramUrl && /^https?:\/\/(t\.me|telegram\.me)\/[a-z0-9_]+\/\d+/i.test(telegramUrl)) {
    const k = normUrl(telegramUrl);
    if (!seenRuleUrls.has(k)) {
      seenRuleUrls.add(k);
      db.insert(rulebooks)
        .values({
          gameId: created.id,
          language: titleRu ? "ru" : "en",
          category: "base",
          title: titleRu ? "Правила в Telegram" : "Rules on Telegram",
          urlOrPath: telegramUrl,
          type: "pdf",
        })
        .run();
    }
  }

  // 4. Optional YouTube / video rules link (deduplicated)
  const rulesVideoUrl = String(form.get("rulesVideoUrl") || "").trim();
  if (rulesVideoUrl && /^https?:\/\//i.test(rulesVideoUrl)) {
    const k = normUrl(rulesVideoUrl);
    if (!seenRuleUrls.has(k)) {
      seenRuleUrls.add(k);
      db.insert(rulebooks)
        .values({
          gameId: created.id,
          language: titleRu ? "ru" : "en",
          category: "cheatsheet",
          title: titleRu ? "Видеоправила (YouTube)" : "How to Play (YouTube)",
          urlOrPath: rulesVideoUrl,
          type: "pdf",
        })
        .run();
    }
  }

  return NextResponse.json({ game: created }, { status: 201 });
}
