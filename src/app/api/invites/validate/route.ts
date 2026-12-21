import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { invites, users } from "@/db/schema";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code")?.trim();
  if (!code) {
    return NextResponse.json(
      { valid: false, error: "Invite code is required" },
      { status: 400 }
    );
  }

  const invite = db
    .select()
    .from(invites)
    .where(eq(invites.code, code))
    .get();

  if (!invite) {
    return NextResponse.json(
      { valid: false, error: "Invalid invite link" },
      { status: 404 }
    );
  }

  if (invite.revoked) {
    return NextResponse.json(
      { valid: false, error: "This invite link has been revoked" },
      { status: 410 }
    );
  }

  if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
    return NextResponse.json(
      { valid: false, error: "This invite link has expired" },
      { status: 410 }
    );
  }

  if (invite.usesCount >= invite.maxUses) {
    return NextResponse.json(
      { valid: false, error: "This invite link has reached its usage limit" },
      { status: 410 }
    );
  }

  const inviter = db
    .select({ username: users.username, displayName: users.displayName })
    .from(users)
    .where(eq(users.id, invite.createdById))
    .get();

  return NextResponse.json({
    valid: true,
    code: invite.code,
    note: invite.note,
    inviter: inviter?.displayName || inviter?.username || null,
    usesRemaining: Math.max(0, invite.maxUses - invite.usesCount),
  });
}
