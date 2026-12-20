"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import { Fingerprint, ArrowRight, Loader2 } from "lucide-react";
import { useUI } from "@/lib/i18n";

export default function JoinInvitePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const { lang } = useUI();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [createdUsername, setCreatedUsername] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          displayName: displayName.trim() || username.trim(),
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
            <div className="space-y-1">
              <h1 className="text-lg font-semibold tracking-tight text-fg">
                {lang === "ru" ? "Создать полку" : "Create your shelf"}
              </h1>
              <p className="text-xs text-fg-muted leading-relaxed">
                {lang === "ru"
                  ? "Личная библиотека настолок, правила и учёт партий."
                  : "Your personal board game shelf, rules, and play log."}
              </p>
            </div>

            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="join-username"
                  className="block text-xs font-medium text-fg-muted"
                >
                  {lang === "ru" ? "Логин" : "Username"}
                </label>
                <div className="flex items-center rounded-md border border-border bg-bg px-3 py-2 focus-within:border-border-strong transition-colors">
                  <span className="shrink-0 whitespace-nowrap select-none font-mono text-xs text-fg-subtle mr-1">
                    /u/
                  </span>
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
                    className="min-w-0 flex-1 bg-transparent font-mono text-sm text-fg placeholder:text-fg-subtle outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="join-display-name"
                  className="block text-xs font-medium text-fg-muted"
                >
                  {lang === "ru" ? "Имя" : "Display name"}
                </label>
                <input
                  id="join-display-name"
                  name="name"
                  autoComplete="name"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={lang === "ru" ? "Дима" : "Dima"}
                  className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong transition-colors"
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
