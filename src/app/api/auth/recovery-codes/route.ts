import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { countUnusedRecoveryCodes, generateRecoveryCodes } from "@/lib/recovery";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  return NextResponse.json({ remaining: countUnusedRecoveryCodes(user.id) });
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const codes = generateRecoveryCodes(user.id);
  return NextResponse.json({ codes, remaining: codes.length });
}
