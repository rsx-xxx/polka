import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { games, rulebooks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { verifyResourceUrl } from "@/lib/importers/rulebooks";

const createRulebookSchema = z.object({
  gameId: z.number().int().positive(),
  language: z.enum(["en", "ru"]),
  category: z.enum(["base", "expansion", "cheatsheet"]).default("base"),
  title: z.string().trim().min(1).max(120),
  type: z.enum(["pdf", "markdown"]),
  urlOrPath: z.string().trim().max(1000).optional(),
  content: z.string().max(50000).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const gameId = Number(form.get("gameId"));
    const language = String(form.get("language") || "ru") as "en" | "ru";
    const category = String(form.get("category") || "base") as "base" | "expansion" | "cheatsheet";
    const title = String(form.get("title") || "Rulebook PDF").trim();
    const file = form.get("file");

    if (!Number.isInteger(gameId) || !(file instanceof File)) {
      return NextResponse.json({ error: "Missing gameId or PDF file" }, { status: 400 });
    }
    if (file.size > 45 * 1024 * 1024) {
      return NextResponse.json({ error: "PDF exceeds 45 MB limit" }, { status: 413 });
    }

    const ownedGame = db
      .select()
      .from(games)
      .where(and(eq(games.id, gameId), eq(games.ownerId, user.id)))
      .get();
    if (!ownedGame) {
      return NextResponse.json({ error: "Game not owned by you" }, { status: 403 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0, 4).toString("ascii") !== "%PDF") {
      return NextResponse.json({ error: "Uploaded file is not a valid PDF" }, { status: 400 });
    }

    const uploadsDir = path.resolve(
      /*turbopackIgnore: true*/ process.env.UPLOADS_DIR || "./data/uploads"
    );
    await fs.mkdir(/*turbopackIgnore: true*/ uploadsDir, { recursive: true });
    const safeId = `${ownedGame.slug}-${language}-${crypto.randomBytes(6).toString("hex")}.pdf`;
    await fs.writeFile(
      /*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ uploadsDir, safeId),
      bytes
    );

    const [created] = db
      .insert(rulebooks)
      .values({
        gameId,
        language: language === "en" ? "en" : "ru",
        category: ["base", "expansion", "cheatsheet"].includes(category) ? category : "base",
        title: title.slice(0, 120),
        type: "pdf",
        urlOrPath: `/api/rulebooks/files/${safeId}`,
      })
      .returning()
      .all();

    return NextResponse.json({ rulebook: created }, { status: 201 });
  }

  const body = createRulebookSchema.parse(await req.json());
  const ownedGame = db
    .select()
    .from(games)
    .where(and(eq(games.id, body.gameId), eq(games.ownerId, user.id)))
    .get();
  if (!ownedGame) {
    return NextResponse.json({ error: "Game not owned by you" }, { status: 403 });
  }

  if (body.type === "pdf" && body.urlOrPath && /^https?:\/\//i.test(body.urlOrPath)) {
    const check = await verifyResourceUrl(body.urlOrPath, false);
    if (!check.ok) {
      return NextResponse.json(
        { error: "That resource URL is unreachable (404 / blocked). Please check the link or upload the PDF directly." },
        { status: 400 }
      );
    }
    body.urlOrPath = check.finalUrl;
  }

  const [created] = db
    .insert(rulebooks)
    .values({
      gameId: body.gameId,
      language: body.language,
      category: body.category,
      title: body.title,
      type: body.type,
      urlOrPath: body.urlOrPath,
      content: body.content,
    })
    .returning()
    .all();

  return NextResponse.json({ rulebook: created }, { status: 201 });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid rulebook id" }, { status: 400 });
  }

  const row = db
    .select({ id: rulebooks.id, gameId: rulebooks.gameId })
    .from(rulebooks)
    .where(eq(rulebooks.id, id))
    .get();
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const ownedGame = db
    .select({ id: games.id })
    .from(games)
    .where(and(eq(games.id, row.gameId), eq(games.ownerId, user.id)))
    .get();
  if (!ownedGame) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  db.delete(rulebooks).where(eq(rulebooks.id, id)).run();
  return NextResponse.json({ deleted: true });
}
