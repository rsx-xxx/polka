import { NextResponse } from "next/server";
import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { passkeys, users } from "@/db/schema";
import {
  getRelyingParty,
  consumeAuthChallenge,
  createSession,
  setSessionCookie,
  toPublicUser,
} from "@/lib/auth";

export async function POST(req: Request) {
  const { response, challengeId } = (await req.json()) as {
    response: AuthenticationResponseJSON;
    challengeId: string;
  };

  const stored = consumeAuthChallenge(challengeId, "authenticate");
  if (!stored) {
    return NextResponse.json({ error: "Login challenge expired" }, { status: 400 });
  }

  const credRow = db.select().from(passkeys).where(eq(passkeys.id, response.id)).get();
  if (!credRow) {
    return NextResponse.json({ error: "Passkey not recognized" }, { status: 401 });
  }

  const user = db.select().from(users).where(eq(users.id, credRow.userId)).get();
  if (!user) {
    return NextResponse.json({ error: "Account not found" }, { status: 401 });
  }

  const { rpID, expectedOrigin } = await getRelyingParty();
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: stored.challenge,
    expectedOrigin,
    expectedRPID: rpID,
    credential: {
      id: credRow.id,
      publicKey: new Uint8Array(Buffer.from(credRow.publicKey, "base64url")),
      counter: credRow.counter,
      transports: (credRow.transports || []) as AuthenticatorTransportFuture[],
    },
    requireUserVerification: false,
  });

  if (!verification.verified) {
    return NextResponse.json({ error: "Passkey assertion failed" }, { status: 401 });
  }

  db.update(passkeys)
    .set({ counter: verification.authenticationInfo.newCounter })
    .where(eq(passkeys.id, credRow.id))
    .run();

  const { token, expiresAt } = createSession(user.id);
  await setSessionCookie(token, expiresAt);

  return NextResponse.json({ user: toPublicUser(user) });
}
