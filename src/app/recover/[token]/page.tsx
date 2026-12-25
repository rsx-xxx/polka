"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { useUI } from "@/lib/i18n";

/** Requires a click so link previews cannot consume the single-use token. */
export default function RecoverPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const { lang } = useUI();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const recover = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/auth/recover/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) throw new Error("Recovery failed");
      router.replace("/settings?recovered=1");
      router.refresh();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-4 rounded-lg border border-border-strong bg-surface p-6">
        <h1 className="text-lg font-semibold text-fg">
          {lang === "ru" ? "Восстановление доступа" : "Recover your account"}
        </h1>
        <button
          type="button"
          disabled={busy}
          onClick={recover}
          className="w-full rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg cursor-pointer disabled:opacity-50"
        >
          {lang === "ru" ? "Войти" : "Sign in"}
        </button>
        {failed && (
          <p className="text-xs text-danger">
            {lang === "ru" ? "Ссылка недействительна или истекла." : "This link is invalid or has expired."}
          </p>
        )}
      </div>
    </main>
  );
}
