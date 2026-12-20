import { NextResponse } from "next/server";
import {
  generateRegistrationOptions,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { passkeys } from "@/db/schema";
import { getCurrentUser, getRelyingParty, storeAuthChallenge } from "@/lib/auth";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { mode?: "any" | "cross-platform" };
  const isCrossPlatform = body.mode === "cross-platform";

  const { rpName, rpID } = await getRelyingParty();
  const existing = db.select().from(passkeys).where(eq(passkeys.userId, user.id)).all();

  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: user.username,
    userDisplayName: `@${user.username}`,
    userID: new TextEncoder().encode(String(user.id)),
    attestationType: "none",
    excludeCredentials: existing.map((cred) => ({
      id: cred.id,
      transports: (cred.transports || []) as AuthenticatorTransportFuture[],
    })),
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
      ...(isCrossPlatform ? { authenticatorAttachment: "cross-platform" as const } : {}),
    },
  });

  const challengeId = storeAuthChallenge(options.challenge, "register", user.id);
  return NextResponse.json({ options, challengeId });
}
