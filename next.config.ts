import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname),
  serverExternalPackages: ["better-sqlite3"],
  env: {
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
};

export default nextConfig;
