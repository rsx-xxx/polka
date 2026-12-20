import { NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, passkeys } from "@/db/schema";
import { getRelyingParty, storeAuthChallenge } from "@/lib/auth";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
  const { rpID } = await getRelyingParty();

  let allowCredentials: { id: string; transports?: AuthenticatorTransportFuture[] }[] | undefined;
  let userId: number | undefined;

  if (username) {
    const user = db.select().from(users).where(eq(users.username, username)).get();
    if (user) {
      userId = user.id;
      const creds = db.select().from(passkeys).where(eq(passkeys.userId, user.id)).all();
      if (creds.length > 0) {
        allowCredentials = creds.map((c) => ({
          id: c.id,
          transports: (c.transports || []) as AuthenticatorTransportFuture[],
        }));
      }
    }
  }

  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    allowCredentials,
  });

  const challengeId = storeAuthChallenge(options.challenge, "authenticate", userId);
  return NextResponse.json({ options, challengeId });
}
