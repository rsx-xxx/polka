import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, rulebooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { slugify } from "@/lib/utils";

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

  const effectiveTitleEn = titleEn || titleRu!;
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
    coverUrl = remoteCoverRaw;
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

  // If the Telegram link points to a specific post (e.g. https://t.me/RussianPoliticum/107),
  // also attach it as a direct readable rulebook entry.
  if (telegramUrl && /^https?:\/\/(t\.me|telegram\.me)\/[a-z0-9_]+\/\d+/i.test(telegramUrl)) {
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

  // Optional direct PDF rules URL / uploaded PDF file
  const rulesPdfUrl = String(form.get("rulesPdfUrl") || "").trim();
  if (rulesPdfUrl && /^https?:\/\//i.test(rulesPdfUrl)) {
    db.insert(rulebooks)
      .values({
        gameId: created.id,
        language: titleRu ? "ru" : "en",
        category: "base",
        title: titleRu ? "Правила (PDF)" : "Rulebook (PDF)",
        urlOrPath: rulesPdfUrl,
        type: "pdf",
      })
      .run();
  }
  const rulesPdfFile = form.get("rulesPdf");
  if (rulesPdfFile instanceof File && rulesPdfFile.size > 0 && rulesPdfFile.size <= 30 * 1024 * 1024) {
    const uploadsRoot = process.env.UPLOADS_DIR || "./data/uploads";
    const pdfDir = path.resolve(/*turbopackIgnore: true*/ uploadsRoot, "rulebooks");
    fs.mkdirSync(/*turbopackIgnore: true*/ pdfDir, { recursive: true });
    const bytes = Buffer.from(await rulesPdfFile.arrayBuffer());
    const isPdf = bytes.length >= 4 && bytes.subarray(0, 4).toString("ascii") === "%PDF";
    if (isPdf) {
      const pdfName = `rb-${created.id}-${Date.now()}.pdf`;
      fs.writeFileSync(/*turbopackIgnore: true*/ path.join(pdfDir, pdfName), bytes);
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

  // Optional YouTube / video rules link
  const rulesVideoUrl = String(form.get("rulesVideoUrl") || "").trim();
  if (rulesVideoUrl && /^https?:\/\//i.test(rulesVideoUrl)) {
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

  return NextResponse.json({ game: created }, { status: 201 });
}
