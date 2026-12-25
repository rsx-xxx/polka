import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safe = path.basename(filename);
  if (!safe || safe !== filename || !/^[cg]-\d+-\d+\.(jpg|jpeg|png|webp|gif|avif)$/i.test(safe)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const uploadsRoot = process.env.UPLOADS_DIR || "./data/uploads";
  const filePath = path.resolve(/*turbopackIgnore: true*/ uploadsRoot, "covers", safe);
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = path.extname(safe).toLowerCase();
  const data = fs.readFileSync(/*turbopackIgnore: true*/ filePath);

  return new NextResponse(data, {
    status: 200,
    headers: {
      "Content-Type": MIME_BY_EXT[ext] || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
