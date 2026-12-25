import { execSync } from "node:child_process";
import path from "node:path";
import type { NextConfig } from "next";

function detectAppVersion(): string {
  if (process.env.NEXT_PUBLIC_APP_VERSION) return process.env.NEXT_PUBLIC_APP_VERSION;
  try {
    return execSync("git describe --tags --abbrev=0", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "v1.1.0";
  }
}

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["better-sqlite3"],
  env: {
    NEXT_PUBLIC_APP_VERSION: detectAppVersion(),
    NEXT_PUBLIC_TELEGRAM_BOT_USERNAME: (
      process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ||
      process.env.TG_BOT_USERNAME ||
      ""
    ).replace(/^@/, ""),
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cf.geekdo-images.com" },
      { protocol: "https", hostname: "s.tesera.ru" },
      { protocol: "https", hostname: "teseraru.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              process.env.NODE_ENV === "production"
                ? "script-src 'self' 'unsafe-inline' https://telegram.org"
                : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://telegram.org",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https://api.qrserver.com https://t.me https://*.telegram.org https://*.telesco.pe https://*.cdn-telegram.org https://cf.geekdo-images.com https://s.tesera.ru https://teseraru.com https://images.unsplash.com https://i.ytimg.com https://img.youtube.com https://upload.wikimedia.org",
              "font-src 'self' data:",
              "connect-src 'self' https://telegram.org",
              "frame-src 'self' https://oauth.telegram.org https://telegram.org https://www.youtube.com https://www.youtube-nocookie.com https://vk.com",
              "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
