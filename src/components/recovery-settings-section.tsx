"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, LifeBuoy, Link2, Loader2, ShieldAlert } from "lucide-react";
import { useUI } from "@/lib/i18n";

interface AdminUserSummary {
  id: number;
  username: string;
  displayName: string;
  telegramLinked: boolean;
  passkeyCount: number;
}

export function RecoverySettingsSection({ isAdmin }: { isAdmin: boolean }) {
  const { lang } = useUI();

  const [remaining, setRemaining] = useState<number | null>(null);
  const [generatedCodes, setGeneratedCodes] = useState<string[] | null>(null);
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [codesErr, setCodesErr] = useState<string | null>(null);

  const [adminUsers, setAdminUsers] = useState<AdminUserSummary[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [creatingLink, setCreatingLink] = useState(false);
  const [recoveryUrl, setRecoveryUrl] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [linkErr, setLinkErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/recovery-codes")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.remaining === "number") setRemaining(d.remaining);
      })
      .catch(() => {});

    if (isAdmin) {
      fetch("/api/auth/recovery-link")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.users) {
            setAdminUsers(d.users);
            if (d.users.length > 0) setSelectedUserId(String(d.users[0].id));
          }
        })
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleGenerateCodes = async () => {
    setGeneratingCodes(true);
    setCodesErr(null);
    try {
      const res = await fetch("/api/auth/recovery-codes", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setCodesErr(data.error || "Could not generate recovery codes");
        return;
      }
      setGeneratedCodes(data.codes);
      setRemaining(data.remaining);
      setCopiedCodes(false);
    } finally {
      setGeneratingCodes(false);
    }
  };

  const handleCopyCodes = async () => {
    if (!generatedCodes) return;
    await navigator.clipboard.writeText(generatedCodes.join("\n"));
    setCopiedCodes(true);
    setTimeout(() => setCopiedCodes(false), 2000);
  };

  const handleCreateRecoveryLink = async () => {
    if (!selectedUserId) return;
    setCreatingLink(true);
    setLinkErr(null);
    setRecoveryUrl(null);
    try {
      const res = await fetch("/api/auth/recovery-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: Number(selectedUserId) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLinkErr(data.error || "Could not create recovery link");
        return;
      }
      setRecoveryUrl(`${window.location.origin}${data.path}`);
      setCopiedLink(false);
    } finally {
      setCreatingLink(false);
    }
  };

  const handleCopyLink = async () => {
    if (!recoveryUrl) return;
    await navigator.clipboard.writeText(recoveryUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <>
      <div className="border-t border-border pt-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-accent" strokeWidth={1.75} />
              <h2 className="text-sm font-semibold text-fg">
                {lang === "ru" ? "Коды восстановления" : "Recovery Codes"}
              </h2>
            </div>
            <p className="text-xs text-fg-muted">
              {lang === "ru"
                ? "Одноразовые коды на случай потери Telegram и всех Passkey."
                : "One-time codes in case you lose both Telegram and all Passkeys."}
            </p>
          </div>
          <button
            type="button"
            disabled={generatingCodes}
            onClick={handleGenerateCodes}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-bg px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
          >
            {generatingCodes && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {remaining && remaining > 0
                ? lang === "ru"
                  ? "Перевыпустить коды"
                  : "Regenerate codes"
                : lang === "ru"
                  ? "Создать коды"
                  : "Generate codes"}
            </span>
          </button>
        </div>

        {remaining !== null && !generatedCodes && (
          <p className="text-xs text-fg-subtle">
            {remaining > 0
              ? lang === "ru"
                ? `Осталось активных кодов: ${remaining}`
                : `Unused recovery codes remaining: ${remaining}`
              : lang === "ru"
                ? "Активных кодов восстановления нет. Рекомендуем создать и сохранить их."
                : "No active recovery codes yet. Generate a set and store them somewhere safe."}
          </p>
        )}

        {codesErr && <p className="text-xs text-danger">{codesErr}</p>}

        {generatedCodes && (
          <div className="space-y-3 rounded-lg border border-border-strong bg-bg p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-fg">
                {lang === "ru"
                  ? "Сохраните эти коды — они показываются только один раз:"
                  : "Save these codes — they are shown only once:"}
              </p>
              <button
                type="button"
                onClick={handleCopyCodes}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-fg-muted hover:text-fg cursor-pointer"
              >
                {copiedCodes ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCodes ? (lang === "ru" ? "Скопировано" : "Copied") : (lang === "ru" ? "Копировать" : "Copy all")}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-fg">
              {generatedCodes.map((c) => (
                <div key={c} className="rounded border border-border bg-surface px-2.5 py-1.5 text-center">
                  {c}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="border-t border-border pt-5 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-accent" strokeWidth={1.75} />
              <h2 className="text-sm font-semibold text-fg">
                {lang === "ru" ? "Админ: ссылка восстановления" : "Admin: Account Recovery Link"}
              </h2>
            </div>
            <p className="text-xs text-fg-muted">
              {lang === "ru"
                ? "Одноразовая ссылка на 30 минут для пользователя, потерявшего доступ к аккаунту."
                : "Generate a 30-minute single-use sign-in link for a user who lost access."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="flex-1 min-w-[180px] rounded-md border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-border-strong"
            >
              {adminUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  @{u.username} ({u.displayName}) — TG: {u.telegramLinked ? "yes" : "no"}, Passkeys: {u.passkeyCount}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={creatingLink || !selectedUserId}
              onClick={handleCreateRecoveryLink}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-bg px-3 py-2 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
            >
              {creatingLink ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5 text-accent" />}
              <span>{lang === "ru" ? "Создать ссылку" : "Create link"}</span>
            </button>
          </div>

          {linkErr && <p className="text-xs text-danger">{linkErr}</p>}

          {recoveryUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-strong bg-bg px-3 py-2">
              <code className="text-[11px] text-fg break-all">{recoveryUrl}</code>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-fg-muted hover:text-fg cursor-pointer"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedLink ? (lang === "ru" ? "Скопировано" : "Copied") : (lang === "ru" ? "Копировать" : "Copy")}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
