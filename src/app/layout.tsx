import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { cookies } from "next/headers";
import { Geist, Onest, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import type { Lang, ThemeMode } from "@/lib/i18n";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const onest = Onest({
  subsets: ["latin", "cyrillic"],
  variable: "--font-onest",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Polka — Board Game Shelf, Rules & Table Nights",
  description:
    "Self-hosted tabletop collection, bilingual EN/RU rules & expansion references, modular score sheets, and game night voting.",
};

export const viewport: Viewport = {
  themeColor: "#0f0f11",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  const savedLang = jar.get("polka_lang")?.value;
  const initialLang: Lang = savedLang === "en" ? "en" : "ru";
  const savedTheme = jar.get("polka_theme")?.value;
  const initialTheme: ThemeMode = savedTheme === "light" ? "light" : "dark";

  return (
    <html
      lang={initialLang}
      data-theme={initialTheme}
      suppressHydrationWarning
      className={`${geist.variable} ${onest.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-bg text-fg antialiased selection:bg-accent selection:text-accent-fg">
        <Script
          src="https://telegram.org/js/telegram-web-app.js"
          strategy="beforeInteractive"
        />
        <Providers initialLang={initialLang} initialTheme={initialTheme}>{children}</Providers>
      </body>
    </html>
  );
}
