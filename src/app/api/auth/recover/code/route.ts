import { NextResponse } from "next/server";
import { z } from "zod";
import { createSession, setSessionCookie, toPublicUser } from "@/lib/auth";
import { consumeRecoveryCode } from "@/lib/recovery";

const recoverCodeSchema = z.object({
  username: z.string().trim().min(2).max(32),
  code: z.string().trim().min(6).max(32),
});

export async function POST(req: Request) {
  try {
    const body = recoverCodeSchema.parse(await req.json());
    const user = consumeRecoveryCode(body.username, body.code);
    if (!user) {
      return NextResponse.json(
        { error: "Invalid username or recovery code" },
        { status: 401 }
      );
    }

    const { token, expiresAt } = createSession(user.id);
    await setSessionCookie(token, expiresAt);

    return NextResponse.json({ user: toPublicUser(user), recovered: true });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    return NextResponse.json({ error: "Recovery failed" }, { status: 500 });
  }
}
