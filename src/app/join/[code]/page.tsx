"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import { Fingerprint, ArrowRight, Loader2 } from "lucide-react";
import { useUI } from "@/lib/i18n";
import { SignInForm } from "@/components/sign-in-form";
import { TelegramLoginButton } from "@/components/telegram-login-button";

export default function JoinInvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const { lang } = useUI();
  const router = useRouter();

  const [mode, setMode] = useState<"register" | "login">("register");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [createdUsername, setCreatedUsername] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Known only in the browser; rendering it on the server breaks hydration.
  const [origin, setOrigin] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName: username.trim(),
          password,
          inviteCode: code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create account");
        return;
      }
      setCreatedUsername(data.user.username);
    } finally {
      setBusy(false);
    }
  };

  const handleBindPasskeyAndEnter = async () => {
    setBusy(true);
    try {
      const optRes = await fetch("/api/auth/passkey/register-options", { method: "POST" });
      if (optRes.ok) {
        const { options, challengeId } = await optRes.json();
        const attResp = await startRegistration({ optionsJSON: options });
        await fetch("/api/auth/passkey/register-verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            response: attResp,
            challengeId,
            deviceName: navigator.platform || "Passkey",
          }),
        });
      }
    } catch {
      // User can always add a passkey later from the top bar
    } finally {
      setBusy(false);
      router.push(`/u/${createdUsername}`);
      router.refresh();
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-border-strong bg-surface p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-fg">
            <span className="h-2.5 w-2.5 rounded-xs bg-accent" />
            <span className="font-mono text-xs font-semibold uppercase tracking-widest">
              Polka
            </span>
          </Link>
          <span className="font-mono text-[11px] uppercase tracking-wider text-fg-subtle">
            {lang === "ru" ? "Приглашение" : "Invite"}
          </span>
        </div>

        {!createdUsername ? (
          <>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-bg p-1">
              {(["register", "login"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    mode === value ? "bg-surface-hover text-fg" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {value === "register"
                    ? lang === "ru" ? "Регистрация" : "Create account"
                    : lang === "ru" ? "Вход" : "Sign in"}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <h1 className="text-lg font-semibold tracking-tight text-fg">
                {mode === "register"
                  ? lang === "ru" ? "Создать полку" : "Create your shelf"
                  : lang === "ru" ? "Вход в личную полку" : "Sign in to your shelf"}
              </h1>
              <p className="text-xs text-fg-muted leading-relaxed">
                {mode === "register"
                  ? lang === "ru"
                    ? "Личная библиотека настолок, правила и учёт партий."
                    : "Your personal board game shelf, rules, and play log."
                  : lang === "ru"
                    ? "Уже есть полка? Войдите, приглашение не потратится."
                    : "Already have a shelf? Signing in does not use up the invite."}
              </p>
            </div>

            {mode === "register" ? (
              <div className="space-y-4">
                <form onSubmit={handleCreateAccount} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="join-username"
                      className="block text-xs font-medium text-fg-muted"
                    >
                      {lang === "ru" ? "Логин" : "Username"}
                    </label>
                    <input
                      id="join-username"
                      name="username"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                      placeholder="dima"
                      className="w-full rounded-md border border-border bg-bg px-3 py-2 font-mono text-sm text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <label
                        htmlFor="join-password"
                        className="block text-xs font-medium text-fg-muted"
                      >
                        {lang === "ru" ? "Пароль" : "Password"}
                      </label>
                      <span className="font-mono text-[10px] text-fg-subtle">
                        {lang === "ru" ? "от 8 символов" : "8+ chars"}
                      </span>
                    </div>
                    <input
                      id="join-password"
                      name="new-password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong transition-colors"
                    />
                  </div>

                  {error && <p className="text-xs text-danger">{error}</p>}

                  <button
                    type="submit"
                    disabled={busy}
                    className="flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{lang === "ru" ? "Создать полку" : "Create shelf"}</span>
                  </button>
                </form>

                {/* The invite lets a new Telegram user register in one tap. */}
                <div className="flex justify-center">
                  <TelegramLoginButton key="register" mode="login" inviteCode={code} />
                </div>
              </div>
            ) : (
              <SignInForm />
            )}

            {origin && (
              <a
                href={`polka://join?server=${encodeURIComponent(origin)}&code=${encodeURIComponent(code)}`}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-bg px-4 py-2 text-xs font-medium text-fg-muted hover:text-fg hover:border-border-strong transition-colors"
              >
                <span>
                  {lang === "ru"
                    ? "Открыть приглашение в Polka Android"
                    : "Open invite in Polka Android"}
                </span>
              </a>
            )}
          </>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-fg">
                {lang === "ru"
                  ? `Полка /u/${createdUsername} готова`
                  : `Shelf /u/${createdUsername} is ready`}
              </h2>
              <p className="text-xs text-fg-muted leading-relaxed">
                {lang === "ru"
                  ? "Добавьте Passkey (Touch ID / Face ID), чтобы входить без пароля."
                  : "Add a Passkey (Touch ID / Face ID) for one-tap sign-in."}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleBindPasskeyAndEnter}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Fingerprint className="h-4 w-4" strokeWidth={1.75} />
              <span>
                {lang === "ru" ? "Подключить Passkey" : "Add Passkey"}
              </span>
            </button>

            <Link
              href={`/u/${createdUsername}`}
              className="flex w-full items-center justify-center gap-1 py-1 text-xs text-fg-muted hover:text-fg transition-colors"
            >
              <span>{lang === "ru" ? "Открыть полку без Passkey" : "Skip and open shelf"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
