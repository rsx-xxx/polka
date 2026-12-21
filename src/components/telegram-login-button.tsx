"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUI } from "@/lib/i18n";

declare global {
  interface Window {
    onPolkaTelegramAuth?: (user: Record<string, unknown>) => void;
  }
}

export function TelegramLoginButton({
  mode = "login",
  inviteCode,
}: {
  mode?: "login" | "link";
  inviteCode?: string;
}) {
  const { lang } = useUI();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [botUsername, setBotUsername] = useState(
    (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "").replace(/^@/, "")
  );

  useEffect(() => {
    let active = true;
    fetch("/api/auth/telegram")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const name = (data?.botUsername || "").replace(/^@/, "").trim();
        if (active && name) setBotUsername(name);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!botUsername || !containerRef.current) return;

    window.onPolkaTelegramAuth = async (tgUser: Record<string, unknown>) => {
      setStatus(null);
      try {
        const res = await fetch("/api/auth/telegram", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(inviteCode ? { ...tgUser, inviteCode } : tgUser),
        });
        const data = await res.json();
        if (!res.ok) {
          setStatus({ ok: false, text: data.error || "Telegram auth failed" });
          return;
        }
        if (mode === "link") {
          setStatus({
            ok: true,
            text:
              lang === "ru"
                ? `Telegram привязан (@${data.user.username})`
                : `Telegram linked (@${data.user.username})`,
          });
          router.refresh();
        } else {
          const isMobileFlow =
            typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("mobile") === "1";
          if (isMobileFlow) {
            window.location.href = "/api/auth/mobile-callback";
          } else {
            router.push(`/u/${data.user.username}`);
            router.refresh();
          }
        }
      } catch {
        setStatus({ ok: false, text: lang === "ru" ? "Ошибка сети" : "Network error" });
      }
    };

    const el = containerRef.current;
    el.innerHTML = "";
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-widget.js?22";
    script.async = true;
    script.setAttribute("data-telegram-login", botUsername);
    script.setAttribute("data-size", "medium");
    script.setAttribute("data-radius", "8");
    script.setAttribute("data-onauth", "onPolkaTelegramAuth(user)");
    script.setAttribute("data-request-access", "write");
    el.appendChild(script);

    return () => {
      delete window.onPolkaTelegramAuth;
    };
  }, [botUsername, lang, mode, router]);

  if (!botUsername) {
    if (mode === "login") return null;
    return (
      <p className="text-xs text-fg-subtle">
        {lang === "ru"
          ? "Для входа через Telegram и отслеживания опросов задайте TELEGRAM_BOT_TOKEN и NEXT_PUBLIC_TELEGRAM_BOT_USERNAME на сервере."
          : "Set TELEGRAM_BOT_TOKEN and NEXT_PUBLIC_TELEGRAM_BOT_USERNAME on the server to enable Telegram login & poll sync."}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div ref={containerRef} className="flex items-center" />
      {status && (
        <p className={status.ok ? "text-xs text-success" : "text-xs text-danger"}>
          {status.text}
        </p>
      )}
    </div>
  );
}
