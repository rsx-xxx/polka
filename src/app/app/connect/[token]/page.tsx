import { headers } from "next/headers";
import Link from "next/link";
import { peekMobileConnectToken } from "@/lib/mobile-connect";
import { MobileConnectClient } from "@/components/mobile-connect-client";

export const dynamic = "force-dynamic";

async function resolveOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  const h = await headers();
  const proto = h.get("x-forwarded-proto") || "https";
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export default async function MobileConnectPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const info = peekMobileConnectToken(token);

  if (!info) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12 text-center">
        <div className="w-full max-w-sm rounded-2xl border border-border-strong bg-surface p-6 space-y-4">
          <h1 className="text-base font-semibold text-fg">Connect link expired</h1>
          <p className="text-xs text-fg-muted leading-relaxed">
            This one-time Android connect link has expired or was already used. Generate a fresh QR
            code in Settings or via <code className="font-mono">/app</code> in Telegram.
          </p>
          <Link
            href="/settings"
            className="inline-flex items-center justify-center rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-fg hover:opacity-90"
          >
            Open Settings
          </Link>
        </div>
      </main>
    );
  }

  const origin = await resolveOrigin();
  const deepLink = `polka://connect?server=${encodeURIComponent(origin)}&token=${encodeURIComponent(token)}`;

  return (
    <MobileConnectClient
      username={info.username}
      displayName={info.displayName}
      deepLink={deepLink}
    />
  );
}
