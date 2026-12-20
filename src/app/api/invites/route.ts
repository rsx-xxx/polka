import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { invites } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const list = db
    .select()
    .from(invites)
    .where(eq(invites.createdById, user.id))
    .orderBy(desc(invites.createdAt))
    .limit(10)
    .all();

  return NextResponse.json({ invites: list });
}

const createInviteSchema = z.object({
  note: z.string().trim().max(60).optional(),
  maxUses: z.number().int().min(1).max(50).default(5),
  daysValid: z.number().int().min(1).max(90).default(14),
});

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = createInviteSchema.parse(await req.json().catch(() => ({})));
  const code = crypto.randomBytes(9).toString("base64url");
  const expiresAt = new Date(Date.now() + body.daysValid * 24 * 60 * 60 * 1000);

  const [invite] = db
    .insert(invites)
    .values({
      code,
      createdById: user.id,
      note: body.note || `${user.displayName}'s invite`,
      maxUses: body.maxUses,
      expiresAt,
    })
    .returning()
    .all();

  return NextResponse.json({ invite }, { status: 201 });
}
