"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import { Fingerprint, LifeBuoy, Loader2 } from "lucide-react";
import { useUI } from "@/lib/i18n";
import { TelegramLoginButton } from "@/components/telegram-login-button";

/** Passkey, Telegram, and one-time recovery code sign-in for an existing account. */
export function SignInForm() {
  const { lang } = useUI();
  const router = useRouter();
  const [showRecovery, setShowRecovery] = useState(false);
  const [username, setUsername] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [busy, setBusy] = useState<"passkey" | "recovery" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isMobileFlow =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mobile") === "1";

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get("error");
    if (err === "invalid_recovery") {
      setError(
        lang === "ru"
          ? "Ссылка восстановления недействительна или истекла."
          : "Recovery link is invalid or has expired."
      );
    }
  }, [lang]);

  const finishSignIn = (signedInUsername: string, recovered = false) => {
    if (isMobileFlow) {
      window.location.href = "/api/auth/mobile-callback";
      return;
    }
    router.push(recovered ? "/settings?recovered=1" : `/u/${signedInUsername}`);
    router.refresh();
  };

  const handlePasskeySignIn = async () => {
    setBusy("passkey");
    setError(null);
    try {
      const optRes = await fetch("/api/auth/passkey/login-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim() || undefined }),
      });
      if (!optRes.ok) throw new Error("Could not initialize Passkey login");
      const { options, challengeId } = await optRes.json();

      const authResp = await startAuthentication({ optionsJSON: options });
      const verRes = await fetch("/api/auth/passkey/login-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: authResp, challengeId }),
      });
      const data = await verRes.json();
      if (!verRes.ok) {
        throw new Error(data.error || "Passkey login failed");
      }
      finishSignIn(data.user.username);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === "ru"
            ? "Не удалось войти по Passkey"
            : "Passkey sign-in cancelled or failed"
      );
    } finally {
      setBusy(null);
    }
  };

  const handleRecoverySignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("recovery");
    setError(null);
    try {
      const res = await fetch("/api/auth/recover/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, code: recoveryCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid username or recovery code");
        return;
      }
      finishSignIn(data.user.username, true);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy !== null}
        onClick={handlePasskeySignIn}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-accent-fg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
      >
        {busy === "passkey" ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Fingerprint className="h-4 w-4" strokeWidth={1.75} />
        )}
        <span>
          {lang === "ru" ? "Войти по Passkey (FaceID / TouchID)" : "Sign in with Passkey"}
        </span>
      </button>

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-border" />
        <span className="mx-3 shrink-0 font-mono text-[10px] uppercase text-fg-subtle">
          {lang === "ru" ? "или" : "or"}
        </span>
        <div className="flex-grow border-t border-border" />
      </div>

      <div className="flex justify-center">
        <TelegramLoginButton mode="login" />
      </div>

      {error && <p className="text-xs text-danger text-center">{error}</p>}

      <div className="pt-2 border-t border-border">
        <button
          type="button"
          onClick={() => {
            setShowRecovery((v) => !v);
            setError(null);
          }}
          className="flex w-full items-center justify-center gap-1.5 text-[11px] text-fg-subtle hover:text-fg transition-colors cursor-pointer"
        >
          <LifeBuoy className="h-3.5 w-3.5" />
          <span>
            {lang === "ru"
              ? "Потеряли доступ? Войти по коду восстановления"
              : "Lost access? Use a recovery code"}
          </span>
        </button>

        {showRecovery && (
          <form onSubmit={handleRecoverySignIn} className="mt-3 space-y-3">
            <div>
              <label className="block text-[11px] text-fg-subtle mb-1">
                {lang === "ru" ? "Логин" : "Username"}
              </label>
              <input
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="alex"
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-[11px] text-fg-subtle mb-1">
                {lang === "ru" ? "Одноразовый код восстановления" : "One-time recovery code"}
              </label>
              <input
                required
                autoComplete="one-time-code"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="XXXX-XXXX"
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-xs uppercase text-fg outline-none focus:border-accent"
              />
            </div>

            <button
              type="submit"
              disabled={busy !== null}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-bg px-4 py-2 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
            >
              {busy === "recovery" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{lang === "ru" ? "Восстановить доступ" : "Recover account"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
