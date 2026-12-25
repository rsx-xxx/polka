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
  const [oidcEnabled, setOidcEnabled] = useState<boolean | null>(null);
  const [botUsername, setBotUsername] = useState(
    (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "").replace(/^@/, "")
  );

  useEffect(() => {
    let active = true;
    fetch("/api/auth/telegram")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const name = (data.botUsername || "").replace(/^@/, "").trim();
        if (name) setBotUsername(name);
        setOidcEnabled(Boolean(data.oidcEnabled));
      })
      .catch(() => {
        if (active) setOidcEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tgErr = params.get("tg_error");
    const tgOk = params.get("tg");
    if (tgOk === "linked" && mode === "link") {
      setStatus({
        ok: true,
        text: lang === "ru" ? "Telegram привязан" : "Telegram linked",
      });
    } else if (tgErr) {
      const msg =
        tgErr === "not_linked"
          ? lang === "ru"
            ? "Этот Telegram не привязан к полке. Войдите иначе или по инвайту."
            : "No shelf is linked to this Telegram account. Sign in another way or use an invite link."
          : tgErr === "already_linked"
            ? lang === "ru"
              ? "Этот Telegram уже привязан к другому профилю."
              : "This Telegram account is already linked to another profile."
            : tgErr === "relink_required"
              ? lang === "ru"
                ? "Войдите через Telegram здесь один раз, чтобы открыть свою полку в мини-приложении."
                : "Sign in with Telegram here once to open your shelf in the Mini App."
            : lang === "ru"
              ? "Не удалось войти через Telegram"
              : "Telegram sign-in failed";
      setStatus({ ok: false, text: msg });
    }
  }, [lang, mode]);

  useEffect(() => {
    if (oidcEnabled !== false || !botUsername || !containerRef.current) return;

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
  }, [oidcEnabled, botUsername, inviteCode, lang, mode, router]);

  const startOidc = () => {
    const params = new URLSearchParams({ mode });
    if (inviteCode) params.set("inviteCode", inviteCode);
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("mobile") === "1"
    ) {
      params.set("mobile", "1");
    }
    window.location.href = `/api/auth/telegram/oidc?${params.toString()}`;
  };

  if (!botUsername && oidcEnabled === false) {
    if (mode === "login") return null;
    return (
      <p className="text-xs text-fg-subtle">
        {lang === "ru"
          ? "Для входа через Telegram задайте TELEGRAM_OIDC_CLIENT_ID / TELEGRAM_OIDC_CLIENT_SECRET на сервере."
          : "Set TELEGRAM_OIDC_CLIENT_ID / TELEGRAM_OIDC_CLIENT_SECRET on the server to enable Telegram login."}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {oidcEnabled ? (
        <button
          type="button"
          onClick={startOidc}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2AABEE] px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-[#229ED9] active:scale-[0.99]"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
            <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
          </svg>
          {mode === "link"
            ? lang === "ru"
              ? "Привязать Telegram"
              : "Link Telegram"
            : lang === "ru"
              ? "Войти через Telegram"
              : "Log in with Telegram"}
        </button>
      ) : (
        <div ref={containerRef} className="flex items-center" />
      )}
      {status && (
        <p className={status.ok ? "text-xs text-success" : "text-xs text-danger"}>
          {status.text}
        </p>
      )}
    </div>
  );
}
