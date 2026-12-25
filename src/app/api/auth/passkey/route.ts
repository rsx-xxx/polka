import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { passkeys } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { canRemoveAuthMethod } from "@/lib/recovery";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const list = db
    .select({
      id: passkeys.id,
      deviceName: passkeys.deviceName,
      createdAt: passkeys.createdAt,
    })
    .from(passkeys)
    .where(eq(passkeys.userId, user.id))
    .orderBy(desc(passkeys.createdAt))
    .all();

  return NextResponse.json({ passkeys: list });
}

export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = new URL(req.url).searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing passkey id" }, { status: 400 });
  }

  const existing = db
    .select({ id: passkeys.id })
    .from(passkeys)
    .where(and(eq(passkeys.id, id), eq(passkeys.userId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Passkey not found" }, { status: 404 });
  }

  if (!canRemoveAuthMethod(user.id, "passkey")) {
    return NextResponse.json(
      { error: "Link Telegram or add another passkey before deleting your last passkey." },
      { status: 400 }
    );
  }

  db.delete(passkeys)
    .where(and(eq(passkeys.id, id), eq(passkeys.userId, user.id)))
    .run();

  return NextResponse.json({ deleted: true });
}
