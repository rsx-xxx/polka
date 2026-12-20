import { NextResponse } from "next/server";
import {
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { db } from "@/db";
import { passkeys } from "@/db/schema";
import { getCurrentUser, getRelyingParty, consumeAuthChallenge } from "@/lib/auth";

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { response, challengeId, deviceName } = (await req.json()) as {
    response: RegistrationResponseJSON;
    challengeId: string;
    deviceName?: string;
  };

  const stored = consumeAuthChallenge(challengeId, "register");
  if (!stored || stored.userId !== user.id) {
    return NextResponse.json({ error: "Registration challenge expired" }, { status: 400 });
  }

  const { rpID, expectedOrigin } = await getRelyingParty();
  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: stored.challenge,
    expectedOrigin,
    expectedRPID: rpID,
    requireUserVerification: false,
  });

  if (!verification.verified || !verification.registrationInfo) {
    return NextResponse.json({ error: "Passkey verification failed" }, { status: 400 });
  }

  const { credential } = verification.registrationInfo;

  db.insert(passkeys)
    .values({
      id: credential.id,
      userId: user.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter,
      transports: credential.transports ?? [],
      deviceName: deviceName?.trim() || "Passkey",
    })
    .run();

  return NextResponse.json({ verified: true });
}
