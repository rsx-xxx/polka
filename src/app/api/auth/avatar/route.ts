import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/heic": "heic",
  "image/heif": "heif",
};

const EXT_FALLBACK = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "heic", "heif"]);
const MAX_BYTES = 12 * 1024 * 1024; // 12 MB

function avatarsDir(): string {
  const uploadsRoot = process.env.UPLOADS_DIR || "./data/uploads";
  const dir = path.resolve(/*turbopackIgnore: true*/ uploadsRoot, "avatars");
  fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  return dir;
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing image file" }, { status: 400 });
  }

  const rawExt = (file.name.split(".").pop() || "").toLowerCase();
  const ext =
    ALLOWED_TYPES[file.type.toLowerCase()] ||
    (EXT_FALLBACK.has(rawExt) ? (rawExt === "jpeg" ? "jpg" : rawExt) : "");
  if (!ext) {
    return NextResponse.json(
      { error: "Only JPG, PNG, WebP, GIF, AVIF, or HEIC images are allowed" },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image must be 12 MB or smaller" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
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
  if (!isJpeg && !isPng && !isGif && !isWebp && !isFtyp) {
    return NextResponse.json({ error: "Invalid image file content" }, { status: 400 });
  }

  const filename = `u-${user.id}-${Date.now()}.${ext}`;
  const fullPath = path.join(avatarsDir(), filename);
  fs.writeFileSync(/*turbopackIgnore: true*/ fullPath, bytes);

  const avatarUrl = `/api/avatars/${filename}`;
  db.update(users).set({ avatarUrl }).where(eq(users.id, user.id)).run();

  return NextResponse.json({ avatarUrl });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  db.update(users).set({ avatarUrl: null }).where(eq(users.id, user.id)).run();
  return NextResponse.json({ avatarUrl: null });
}
