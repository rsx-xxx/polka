"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUI } from "@/lib/i18n";

interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id: number;
      username?: string;
      first_name?: string;
    };
  };
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (fn: () => void) => void;
    offClick: (fn: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred: (style: "light" | "medium" | "heavy" | "rigid" | "soft") => void;
    notificationOccurred: (type: "error" | "success" | "warning") => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function triggerTelegramHaptic(style: "light" | "medium" = "light") {
  try {
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(style);
  } catch {
    // Ignore outside Telegram
  }
}

export function TelegramWebAppBridge() {
  const router = useRouter();
  const pathname = usePathname();
  const { theme } = useUI();

  // Initialize Telegram Mini App & perform zero-click cryptographic auth
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (!tg || !tg.initData) return;

    tg.ready();
    tg.expand();

    const startParam = tg.initDataUnsafe?.start_param;
    if (startParam && !window.sessionStorage.getItem("polka_tg_deeplink_handled")) {
      window.sessionStorage.setItem("polka_tg_deeplink_handled", startParam);
      if (startParam.startsWith("night_")) {
        const slug = startParam.slice("night_".length);
        if (/^[a-z0-9-]+$/i.test(slug)) {
          router.replace(`/night/${slug}`);
        }
      } else if (startParam.startsWith("game_")) {
        const [u, slug] = startParam.slice("game_".length).split("__");
        if (u && slug && /^[a-z0-9_.-]+$/i.test(u) && /^[a-z0-9-]+$/i.test(slug)) {
          router.replace(`/u/${u}?game=${encodeURIComponent(slug)}`);
        }
      } else if (startParam.startsWith("score_")) {
        const [u, slug] = startParam.slice("score_".length).split("__");
        if (u && slug && /^[a-z0-9_.-]+$/i.test(u) && /^[a-z0-9-]+$/i.test(slug)) {
          router.replace(`/games/${encodeURIComponent(slug)}/score?u=${encodeURIComponent(u)}`);
        }
      } else if (startParam.startsWith("u_")) {
        const u = startParam.slice("u_".length);
        if (/^[a-z0-9_.-]+$/i.test(u)) {
          router.replace(`/u/${u}`);
        }
      }
    }

    const authMarker = `polka_tg_authed_${tg.initDataUnsafe?.user?.id || "0"}`;
    if (window.sessionStorage.getItem(authMarker)) return;

    let cancelled = false;
    fetch("/api/auth/telegram/webapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData: tg.initData }),
    })
      .then((res) => {
        if (!cancelled && res.ok) {
          window.sessionStorage.setItem(authMarker, "1");
          router.refresh();
        } else if (!cancelled && res.status === 409) {
          router.replace("/login?tg_error=relink_required");
        }
      })
      .catch(() => {
        // Non-fatal: user can still browse or sign in manually
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  // Sync native Telegram Mini App header/background colors with Polka theme
  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (!tg || !tg.initData) return;
    const bg = theme === "light" ? "#fafafa" : "#0f0f11";
    try {
      tg.setHeaderColor?.(bg);
      tg.setBackgroundColor?.(bg);
    } catch {
      // Older Telegram clients ignore custom hex colors
    }
  }, [theme]);

  // Wire Telegram native BackButton on sub-pages
  useEffect(() => {
    const bb = window.Telegram?.WebApp?.BackButton;
    if (!bb || !window.Telegram?.WebApp?.initData) return;

    const isSubPage = pathname !== "/" && !pathname.startsWith("/u/");
    if (!isSubPage) {
      bb.hide();
      return;
    }

    const onBack = () => router.back();
    bb.onClick(onBack);
    bb.show();
    return () => {
      bb.offClick(onBack);
    };
  }, [pathname, router]);

  return null;
}
