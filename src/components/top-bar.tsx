"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import {
  Plus,
  Sun,
  Moon,
  KeyRound,
  UserPlus,
  LogOut,
  Check,
  Copy,
  Boxes,
  Fingerprint,
  ImagePlus,
  Settings,
} from "lucide-react";
import { useUI } from "@/lib/i18n";
import type { PublicUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

interface ShelfSummary extends PublicUser {
  gameCount: number;
}

export function TopBar({
  currentUser,
  activeOwner,
  shelves,
}: {
  currentUser: PublicUser | null;
  activeOwner?: PublicUser | null;
  shelves: ShelfSummary[];
}) {
  const { lang, setLang, theme, toggleTheme, t, setCmdOpen } = useUI();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [passkeyStatus, setPasskeyStatus] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/auth/avatar", { method: "POST", body: fd });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setAvatarBusy(false);
      e.target.value = "";
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setMenuOpen(false);
    router.refresh();
  };

  const handleCreateInvite = async () => {
    const res = await fetch("/api/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ maxUses: 10, daysValid: 14 }),
    });
    if (!res.ok) return;
    const { invite } = await res.json();
    const url = `${window.location.origin}/join/${invite.code}`;
    setInviteUrl(url);
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleRegisterPasskey = async () => {
    try {
      setPasskeyStatus(lang === "ru" ? "Ожидание биометрии…" : "Touch sensor…");
      const optRes = await fetch("/api/auth/passkey/register-options", { method: "POST" });
      if (!optRes.ok) throw new Error("Failed to start passkey setup");
      const { options, challengeId } = await optRes.json();

      const attResp = await startRegistration({ optionsJSON: options });
      const verRes = await fetch("/api/auth/passkey/register-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          response: attResp,
          challengeId,
          deviceName: navigator.platform || "Device Passkey",
        }),
      });
      if (!verRes.ok) throw new Error("Verification failed");
      setPasskeyStatus(lang === "ru" ? "Passkey привязан ✓" : "Passkey added ✓");
      setTimeout(() => setPasskeyStatus(null), 3000);
    } catch {
      setPasskeyStatus(lang === "ru" ? "Отменено" : "Cancelled");
      setTimeout(() => setPasskeyStatus(null), 2500);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg">
      <div className="mx-auto flex h-13 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Brand + Friend Library Switcher */}
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-fg shrink-0"
          >
            <span className="h-2.5 w-2.5 rounded-xs bg-accent" />
            <span className="font-mono tracking-widest uppercase text-xs font-semibold">
              Polka
            </span>
          </Link>

          {shelves.length > 0 && (
            <div className="hidden sm:flex items-center gap-1 pl-2 border-l border-border">
              {shelves.map((s) => {
                const isActive = activeOwner?.username === s.username;
                return (
                  <Link
                    key={s.id}
                    href={`/u/${s.username}`}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-colors",
                      isActive
                        ? "bg-surface-active text-fg font-medium border border-border-strong"
                        : "text-fg-muted hover:text-fg hover:bg-surface"
                    )}
                  >
                    {s.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={s.avatarUrl}
                        alt={s.displayName}
                        className="h-4 w-4 rounded-full object-cover"
                      />
                    ) : (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: s.avatarColor }}
                      />
                    )}
                    <span>@{s.username}</span>
                    <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
                      {s.gameCount}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {currentUser && activeOwner && currentUser.id === activeOwner.id && (
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} />
              <span className="hidden sm:inline">{t("addGame")}</span>
              <kbd className="hidden md:inline-block rounded border border-border bg-bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-fg-subtle">
                ⌘K
              </kbd>
            </button>
          )}

          {/* Instant EN | RU Switcher */}
          <div
            role="group"
            aria-label="Language switch"
            className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5 font-mono text-[11px]"
          >
            <button
              type="button"
              onClick={() => setLang("en")}
              className={cn(
                "rounded-md px-2 py-1 transition-colors cursor-pointer",
                lang === "en"
                  ? "bg-surface-active text-fg font-medium"
                  : "text-fg-subtle hover:text-fg-muted"
              )}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("ru")}
              className={cn(
                "rounded-md px-2 py-1 transition-colors cursor-pointer",
                lang === "ru"
                  ? "bg-surface-active text-fg font-medium"
                  : "text-fg-subtle hover:text-fg-muted"
              )}
            >
              RU
            </button>
          </div>

          {/* Light / Dark Tactile Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors cursor-pointer"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" strokeWidth={1.5} />
            ) : (
              <Moon className="h-3.5 w-3.5" strokeWidth={1.5} />
            )}
          </button>

          {/* Account / Auth */}
          {currentUser ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer"
              >
                {currentUser.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.displayName}
                    className="h-4 w-4 rounded-full object-cover"
                  />
                ) : (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: currentUser.avatarColor }}
                  />
                )}
                <span className="max-w-[96px] truncate">@{currentUser.username}</span>
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 z-50 w-68 rounded-xl border border-border-strong bg-surface p-2 shadow-2xl space-y-1">
                    <div className="px-2.5 py-1.5 border-b border-border">
                      <p className="text-xs font-medium text-fg">{currentUser.displayName}</p>
                      <p className="font-mono text-[11px] text-fg-subtle">
                        /u/{currentUser.username}
                      </p>
                    </div>

                    <Link
                      href={`/u/${currentUser.username}`}
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg"
                    >
                      <Boxes className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{t("myShelf")}</span>
                    </Link>

                    <Link
                      href="/settings"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg"
                    >
                      <Settings className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{lang === "ru" ? "Аккаунт и Passkey" : "Account & Passkeys"}</span>
                    </Link>

                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => avatarInputRef.current?.click()}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>
                        {avatarBusy
                          ? lang === "ru"
                            ? "Загрузка…"
                            : "Uploading…"
                          : currentUser.avatarUrl
                            ? lang === "ru"
                              ? "Сменить аватар"
                              : "Change avatar"
                            : lang === "ru"
                              ? "Добавить аватар"
                              : "Upload avatar"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleRegisterPasskey}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Fingerprint className="h-3.5 w-3.5 text-accent" strokeWidth={1.5} />
                        <span>
                          {passkeyStatus ||
                            (lang === "ru" ? "Привязать Passkey (FaceID)" : "Add Passkey (FaceID)")}
                        </span>
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCreateInvite}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <UserPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>{t("inviteFriend")}</span>
                      </span>
                      {copied && <Check className="h-3.5 w-3.5 text-success" />}
                    </button>

                    {inviteUrl && (
                      <div className="mx-1 rounded-lg border border-border bg-bg-subtle p-2">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            readOnly
                            value={inviteUrl}
                            className="w-full bg-transparent font-mono text-[10px] text-fg-muted outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(inviteUrl);
                              setCopied(true);
                            }}
                            className="text-fg-muted hover:text-fg cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-danger hover:bg-surface-hover cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{t("signOut")}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors"
            >
              <KeyRound className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{t("signIn")}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
