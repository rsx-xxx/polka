import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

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

  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: "Only JPG, PNG, WebP, or GIF images are allowed" },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image must be 4 MB or smaller" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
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
