"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import { Boxes, Fingerprint, KeyRound, Loader2, ArrowLeft } from "lucide-react";
import { useUI } from "@/lib/i18n";

export default function LoginPage() {
  const { lang } = useUI();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"passkey" | "password" | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      router.push(`/u/${data.user.username}`);
      router.refresh();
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
      router.push(`/u/${data.user.username}`);
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{lang === "ru" ? "На полку" : "Back to shelf"}</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-fg-subtle">
            <Boxes className="h-3.5 w-3.5 text-accent" />
            Polka
          </span>
        </div>

        <div className="rounded-xl border border-border-strong bg-surface p-6 space-y-5 shadow-2xl">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-fg">
              {lang === "ru" ? "Вход в личную полку" : "Sign in to your shelf"}
            </h1>
            <p className="text-xs text-fg-muted">
              {lang === "ru"
                ? "Один тап по FaceID / TouchID (Passkey) или вход по паролю."
                : "Instant biometric Passkey sign-in or passphrase fallback."}
            </p>
          </div>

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

          <a
            href="/api/auth/google"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-bg px-4 py-2.5 text-xs font-medium text-fg hover:bg-surface-hover transition-colors"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            <span>
              {lang === "ru" ? "Войти через Google" : "Sign in with Google"}
            </span>
          </a>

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
        </div>

        <p className="text-center text-[11px] text-fg-subtle">
          {lang === "ru"
            ? "Хотите завести свою полку? Попросите инвайт-ссылку у друга из клуба."
            : "Want your own library? Grab an invite link from a friend on Polka."}
        </p>
      </div>
    </main>
  );
}
