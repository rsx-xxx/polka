import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { games } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { proxyCover } from "@/lib/covers";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const MAX_BYTES = 10 * 1024 * 1024;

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

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const gameId = Number(id);
  if (!Number.isInteger(gameId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  const existing = db.select().from(games).where(eq(games.id, gameId)).get();
  if (!existing || existing.ownerId !== user.id) {
    return NextResponse.json({ error: "Game not found on your shelf" }, { status: 404 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Photo file is required" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Photo must be 10 MB or smaller" }, { status: 400 });
  }

  const rawExt = (file.name.split(".").pop() || "").toLowerCase();
  const ext =
    ALLOWED_TYPES[file.type.toLowerCase()] ||
    (["jpg", "jpeg", "png", "webp", "gif", "avif"].includes(rawExt)
      ? rawExt === "jpeg"
        ? "jpg"
        : rawExt
      : "");
  if (!ext) {
    return NextResponse.json({ error: "Unsupported image format" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!isValidImageBytes(bytes)) {
    return NextResponse.json({ error: "Invalid image file content" }, { status: 400 });
  }

  const filename = `g-${gameId}-${Date.now()}.${ext}`;
  fs.writeFileSync(/*turbopackIgnore: true*/ path.join(coversDir(), filename), bytes);
  const url = `/api/covers/${filename}`;

  // Re-read: the gallery may have changed while the upload was streaming in
  const fresh = db.select().from(games).where(eq(games.id, gameId)).get() ?? existing;
  const nextGallery = [...(fresh.galleryUrls || []), url].slice(0, 20);

  db.update(games)
    .set({ galleryUrls: nextGallery, galleryInitialized: true })
    .where(eq(games.id, gameId))
    .run();

  return NextResponse.json({ url, galleryUrls: nextGallery }, { status: 201 });
}

/** Removes one photo from the current gallery, so quick successive deletes cannot undo each other. */
export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const gameId = Number((await context.params).id);
  if (!Number.isInteger(gameId)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }
  const body = (await req.json().catch(() => null)) as { url?: unknown } | null;
  if (typeof body?.url !== "string" || !body.url) {
    return NextResponse.json({ error: "Photo URL is required" }, { status: 400 });
  }

  const existing = db.select().from(games).where(eq(games.id, gameId)).get();
  if (!existing || existing.ownerId !== user.id) {
    return NextResponse.json({ error: "Game not found on your shelf" }, { status: 404 });
  }

  // Clients see proxied URLs while the database may hold the original ones
  const target = proxyCover(body.url);
  const galleryUrls = (existing.galleryUrls || []).filter((u) => proxyCover(u) !== target);
  db.update(games)
    .set({ galleryUrls, galleryInitialized: true })
    .where(eq(games.id, gameId))
    .run();

  return NextResponse.json({ galleryUrls });
}
