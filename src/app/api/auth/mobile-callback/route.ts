import { NextResponse } from "next/server";
import { createSession, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/mobile-callback
 * Bridges web Passkey / Telegram / Password login back into the native Android app
 * via a polka://auth?token=<sessionToken>&username=<username> deep link.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    const loginUrl = new URL("/login?mobile=1", req.url);
    return NextResponse.redirect(loginUrl);
  }

  const { token } = createSession(user.id);
  const deepLink = `polka://auth?token=${encodeURIComponent(token)}&username=${encodeURIComponent(user.username)}`;

  // Return an HTML bounce page that immediately triggers polka://auth AND provides a fallback button
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Returning to Polka...</title>
  <meta http-equiv="refresh" content="0;url=${deepLink}" />
  <style>
    body { font-family: system-ui, sans-serif; background: #0e0e10; color: #f4f4f5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
    a { display: inline-block; margin-top: 16px; background: #e5a94c; color: #14110b; font-weight: 600; text-decoration: none; padding: 12px 20px; border-radius: 10px; }
  </style>
</head>
<body>
  <div>
    <h2>Signed in as @${user.username}</h2>
    <p>Returning to the Polka app...</p>
    <a href="${deepLink}">Open Polka App</a>
  </div>
  <script>window.location.replace(${JSON.stringify(deepLink)});</script>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
