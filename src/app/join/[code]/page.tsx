"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import { Boxes, Fingerprint, Sparkles, ArrowRight, Loader2 } from "lucide-react";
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
          displayName,
          password,
          inviteCode: code,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create shelf");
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
      <div className="w-full max-w-sm rounded-xl border border-border-strong bg-surface p-6 space-y-5 shadow-2xl">
        <div className="flex items-center gap-2 text-accent">
          <Boxes className="h-4 w-4" strokeWidth={1.75} />
          <span className="font-mono text-xs uppercase tracking-wider">Polka Invite</span>
        </div>

        {!createdUsername ? (
          <>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-fg">
                {lang === "ru" ? "Создать свою полку настолок" : "Claim your board game shelf"}
              </h1>
              <p className="text-xs text-fg-muted">
                {lang === "ru"
                  ? "Вы получите чистый адрес /u/имя, импорт с BGG + Tesera в 1 клик и учёт партий."
                  : "Get a clean /u/username shelf, 1-click BGG + Tesera imports, and play logs."}
              </p>
            </div>

            <form onSubmit={handleCreateAccount} className="space-y-3">
              <div>
                <label className="block text-[11px] text-fg-subtle mb-1">
                  {lang === "ru" ? "Адрес полки (@username)" : "Shelf handle (@username)"}
                </label>
                <div className="flex items-center rounded-lg border border-border bg-bg px-3 py-2 text-xs">
                  <span className="font-mono text-fg-subtle mr-1">/u/</span>
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase())}
                    placeholder="dima"
                    className="w-full bg-transparent font-mono text-fg outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-fg-subtle mb-1">
                  {lang === "ru" ? "Отображаемое имя" : "Display Name"}
                </label>
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Dima"
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="block text-[11px] text-fg-subtle mb-1">
                  {lang === "ru"
                    ? "Резервный пароль (мин. 8 символов)"
                    : "Backup passphrase (min 8 chars)"}
                </label>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-accent"
                />
              </div>

              {error && <p className="text-xs text-danger">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{lang === "ru" ? "Создать полку" : "Create My Shelf"}</span>
              </button>
            </form>
          </>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-fg">
                {lang === "ru"
                  ? `Полка /u/${createdUsername} готова!`
                  : `Shelf /u/${createdUsername} is live!`}
              </h2>
              <p className="text-xs text-fg-muted">
                {lang === "ru"
                  ? "Привяжите FaceID / TouchID прямо сейчас, чтобы входить за секунду без ввода пароля."
                  : "Add a FaceID / TouchID Passkey now so future sign-ins take one tap."}
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleBindPasskeyAndEnter}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-accent-fg cursor-pointer"
            >
              <Fingerprint className="h-4 w-4" />
              <span>
                {lang === "ru" ? "Привязать Passkey и открыть полку" : "Enable Passkey & Open Shelf"}
              </span>
            </button>

            <Link
              href={`/u/${createdUsername}`}
              className="flex w-full items-center justify-center gap-1 text-xs text-fg-subtle hover:text-fg"
            >
              <span>{lang === "ru" ? "Пропустить пока" : "Skip for now"}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
