"use client";

import React, { useEffect, useState } from "react";
import { Smartphone, Copy, Check, RefreshCw, Download } from "lucide-react";
import { useUI } from "@/lib/i18n";

export function AndroidConnectCard() {
  const { lang } = useUI();
  const [connectUrl, setConnectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const generate = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mobile/connect-token", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setConnectUrl(data.url);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generate();
  }, []);

  const qrTarget = connectUrl || "https://github.com/rsx-xxx/polka/releases/latest";
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent(qrTarget)}`;

  return (
    <section className="rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2.5 min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-accent shrink-0" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-fg">
              {lang === "ru" ? "Polka для Android" : "Polka for Android"}
            </h2>
          </div>

          <p className="text-xs text-fg-muted max-w-md leading-relaxed">
            {lang === "ru"
              ? "Отсканируйте QR или откройте ссылку на телефоне: если приложение не установлено — предложит установить APK, а затем автоматически подключит и войдёт в ваш аккаунт."
              : "Scan the QR or open the link on your phone: if Polka isn't installed it prompts to install the APK, then automatically connects and signs into your account."}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {connectUrl && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(connectUrl).catch(() => {});
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-accent-fg hover:opacity-90 transition-opacity cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copied
                    ? lang === "ru"
                      ? "Ссылка скопирована"
                      : "Link copied"
                    : lang === "ru"
                      ? "Копировать ссылку входа"
                      : "Copy connect link"}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={generate}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-3 py-2 text-xs font-medium text-fg-muted hover:text-fg hover:border-border-strong transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{lang === "ru" ? "Обновить QR" : "Refresh QR"}</span>
            </button>

            <a
              href="https://github.com/rsx-xxx/polka/releases/latest"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg px-3 py-2 text-xs font-medium text-fg-muted hover:text-fg hover:border-border-strong transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>APK</span>
            </a>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <a
            href={qrTarget}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-white p-2.5 border border-border shadow-xs hover:scale-[1.02] transition-transform"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrSrc}
              alt="QR code to install & sign in to Polka Android"
              width={132}
              height={132}
              className="h-[132px] w-[132px] block"
            />
          </a>
          <span className="font-mono text-[10px] text-fg-subtle">
            {lang === "ru" ? "Установить и войти · 15 мин" : "Install & sign in · 15m"}
          </span>
        </div>
      </div>
    </section>
  );
}
