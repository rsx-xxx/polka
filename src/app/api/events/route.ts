import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { events } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { slugify } from "@/lib/utils";

const createEventSchema = z.object({
  title: z.string().trim().min(2).max(90),
  scheduledAt: z.string(),
  location: z.string().trim().max(80).optional(),
  targetPlayers: z.number().int().min(1).max(16).default(4),
  maxDurationMin: z.number().int().min(15).max(720).nullable().optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = createEventSchema.parse(await req.json());
  const slug = `${slugify(body.title).slice(0, 28)}-${crypto.randomBytes(3).toString("hex")}`;
  const scheduledDate = new Date(body.scheduledAt);
  if (Number.isNaN(scheduledDate.getTime())) {
    return NextResponse.json({ error: "Invalid date" }, { status: 400 });
  }

  const [created] = db
    .insert(events)
    .values({
      ownerId: user.id,
      slug,
      title: body.title,
      scheduledAt: scheduledDate,
      location: body.location || null,
      targetPlayers: body.targetPlayers,
      maxDurationMin: body.maxDurationMin ?? null,
      notes: body.notes || null,
    })
    .returning()
    .all();

  return NextResponse.json({ event: created }, { status: 201 });
}
