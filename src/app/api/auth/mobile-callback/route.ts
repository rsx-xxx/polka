import { NextResponse } from "next/server";
import { createSession, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/mobile-callback
 * Bridges web Passkey / Telegram / Password login back into the native Android app
 * using Android's standard intent:// URI (honored by Chrome Custom Tabs & browsers)
 * plus a polka:// fallback link and copyable token.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    const loginUrl = new URL("/login?mobile=1", req.url);
    return NextResponse.redirect(loginUrl);
  }

  const { token } = createSession(user.id);
  const encToken = encodeURIComponent(token);
  const encUser = encodeURIComponent(user.username);
  const customScheme = `polka://auth?token=${encToken}&username=${encUser}`;
  const androidIntent = `intent://auth?token=${encToken}&username=${encUser}#Intent;scheme=polka;package=com.polka.app;end`;

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Return to Polka App</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0e0e10; color: #f4f4f5; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
    .card { max-width: 360px; width: 100%; background: #16161a; border: 1px solid #2e2e36; border-radius: 16px; padding: 24px; }
    h2 { margin: 0 0 8px; font-size: 20px; }
    p { margin: 0 0 20px; font-size: 14px; color: #a1a1aa; }
    .btn { display: block; width: 100%; box-sizing: border-box; background: #e5a94c; color: #14110b; font-weight: 700; text-decoration: none; padding: 14px 20px; border-radius: 12px; font-size: 15px; }
    .sub { display: inline-block; margin-top: 14px; color: #e5a94c; font-size: 13px; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Signed in as @${user.username}</h2>
    <p>Tap below to return to the Polka Android app.</p>
    <a id="open-btn" class="btn" href="${androidIntent}">Open Polka App</a>
    <a class="sub" href="${customScheme}">Alternative deep link</a>
  </div>
  <script>
    setTimeout(function() {
      window.location.href = ${JSON.stringify(androidIntent)};
    }, 150);
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
