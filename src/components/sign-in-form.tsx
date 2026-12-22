"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import { Fingerprint, KeyRound, Loader2 } from "lucide-react";
import { useUI } from "@/lib/i18n";
import { TelegramLoginButton } from "@/components/telegram-login-button";

/** Passkey, password and Telegram sign-in for an existing account. */
export function SignInForm() {
  const { lang } = useUI();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"passkey" | "password" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isMobileFlow =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("mobile") === "1";

  const finishSignIn = (signedInUsername: string) => {
    if (isMobileFlow) {
      window.location.href = "/api/auth/mobile-callback";
      return;
    }
    router.push(`/u/${signedInUsername}`);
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

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("password");
    setError(null);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials");
        return;
      }
      finishSignIn(data.user.username);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Primary 1-Tap Passkey Button */}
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

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-border" />
        <span className="mx-3 shrink-0 font-mono text-[10px] uppercase text-fg-subtle">
          {lang === "ru" ? "или пароль" : "or passphrase"}
        </span>
        <div className="flex-grow border-t border-border" />
      </div>

      <form onSubmit={handlePasswordSignIn} className="space-y-3">
        <div>
          <label className="block text-[11px] text-fg-subtle mb-1">Username</label>
          <input
            required
            autoComplete="username webauthn"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="alex"
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-accent"
          />
        </div>

        <div>
          <label className="block text-[11px] text-fg-subtle mb-1">
            {lang === "ru" ? "Пароль" : "Passphrase"}
          </label>
          <input
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-accent"
          />
        </div>

        {error && <p className="text-xs text-danger">{error}</p>}

        <button
          type="submit"
          disabled={busy !== null}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-bg px-4 py-2 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
        >
          {busy === "password" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <KeyRound className="h-3.5 w-3.5" strokeWidth={1.5} />
          )}
          <span>{lang === "ru" ? "Войти" : "Continue"}</span>
        </button>
      </form>

      <div className="flex justify-center pt-1">
        <TelegramLoginButton mode="login" />
      </div>
    </div>
  );
}
