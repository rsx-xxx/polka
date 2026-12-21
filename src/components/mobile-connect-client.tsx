"use client";

import React, { useEffect, useState } from "react";
import { Download, Smartphone, CheckCircle2, ExternalLink } from "lucide-react";
import { useUI } from "@/lib/i18n";

const LATEST_APK_URL = "https://github.com/rsx-xxx/polka/releases/latest";

export function MobileConnectClient({
  username,
  displayName,
  deepLink,
}: {
  username: string;
  displayName: string;
  deepLink: string;
}) {
  const { lang } = useUI();
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAttempted(true);
      window.location.href = deepLink;
    }, 350);
    return () => clearTimeout(timer);
  }, [deepLink]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-border-strong bg-surface p-6 space-y-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-fg">
              {lang === "ru" ? "Подключение Polka Android" : "Connect Polka Android"}
            </h1>
            <p className="text-xs text-fg-muted">
              {displayName} <span className="font-mono text-fg-subtle">@{username}</span>
            </p>
          </div>
        </div>

        <p className="text-xs text-fg-muted leading-relaxed">
          {attempted
            ? lang === "ru"
              ? "Если приложение уже установлено, оно откроется автоматически. Если ещё нет — установите APK ниже и нажмите «Открыть и войти»."
              : "If Polka is already installed, it will open automatically. Otherwise install the APK below, then tap Open & Sign In."
            : lang === "ru"
              ? "Открываем приложение Polka…"
              : "Opening Polka app…"}
        </p>

        <div className="space-y-3">
          <a
            href={deepLink}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 text-sm font-medium text-accent-fg hover:opacity-90 transition-opacity"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {lang === "ru"
                ? `Открыть и войти как @${username}`
                : `Open & sign in as @${username}`}
            </span>
          </a>

          <a
            href={LATEST_APK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-bg px-4 py-2.5 text-sm font-medium text-fg hover:border-border-strong transition-colors"
          >
            <Download className="h-4 w-4 text-accent" />
            <span>
              {lang === "ru" ? "Скачать и установить Polka APK" : "Download & install Polka APK"}
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-fg-subtle" />
          </a>
        </div>

        <p className="text-[11px] text-fg-subtle text-center">
          {lang === "ru"
            ? "Одноразовая ссылка действует 15 минут."
            : "One-time connect link expires in 15 minutes."}
        </p>
      </div>
    </main>
  );
}
