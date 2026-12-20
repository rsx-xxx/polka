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
  Users,
  ChevronDown,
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
  const { lang, theme, toggleTheme, t, setCmdOpen } = useUI();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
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
            href={currentUser ? `/u/${currentUser.username}` : "/"}
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-fg shrink-0 hover:opacity-90 transition-opacity"
          >
            <span className="h-2.5 w-2.5 rounded-xs bg-accent" />
            <span className="font-mono tracking-widest uppercase text-xs font-semibold">
              Polka
            </span>
          </Link>

          {(() => {
            const friendShelves = shelves.filter((s) => s.id !== currentUser?.id);
            if (friendShelves.length === 0) return null;
            return (
              <div className="relative ml-1 pl-2.5 border-l border-border">
                <button
                  type="button"
                  onClick={() => setFriendsOpen((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition-colors",
                    friendsOpen
                      ? "border-accent bg-accent-muted text-accent font-medium"
                      : "border-border bg-surface text-fg-muted hover:text-fg hover:border-border-strong"
                  )}
                >
                  <Users className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{lang === "ru" ? "Друзья" : "Friends"}</span>
                  <span className="font-mono text-[10px] text-fg-subtle tabular-nums">
                    {friendShelves.length}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3 w-3 shrink-0 transition-transform",
                      friendsOpen && "rotate-180"
                    )}
                    strokeWidth={1.75}
                  />
                </button>

                {friendsOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setFriendsOpen(false)}
                    />
                    <div className="absolute left-0 top-full mt-2 z-40 w-60 rounded-xl border border-border-strong bg-surface p-1.5 shadow-xl space-y-0.5">
                      {friendShelves.map((s) => {
                        const isActive = activeOwner?.username === s.username;
                        return (
                          <Link
                            key={s.id}
                            href={`/u/${s.username}`}
                            onClick={() => setFriendsOpen(false)}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors",
                              isActive
                                ? "bg-surface-active text-fg font-medium"
                                : "text-fg-muted hover:text-fg hover:bg-surface-hover"
                            )}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              {s.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={s.avatarUrl}
                                  alt={s.displayName}
                                  className="h-5 w-5 rounded-full object-cover shrink-0 border border-border"
                                />
                              ) : (
                                <span
                                  className="h-5 w-5 rounded-full shrink-0 inline-flex items-center justify-center text-[10px] font-semibold text-black/80"
                                  style={{ backgroundColor: s.avatarColor }}
                                >
                                  {s.displayName.charAt(0).toUpperCase()}
                                </span>
                              )}
                              <span className="truncate">@{s.username}</span>
                            </span>
                            <span className="font-mono text-[10px] text-fg-subtle tabular-nums shrink-0">
                              {s.gameCount}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            );
          })()}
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
                  <div className="absolute right-0 mt-2 z-50 w-64 rounded-xl border border-border-strong bg-surface p-2 shadow-2xl space-y-1">
                    <Link
                      href={`/u/${currentUser.username}`}
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-2.5 py-1.5 border-b border-border hover:bg-surface-hover transition-colors"
                    >
                      <p className="text-xs font-medium text-fg">{currentUser.displayName}</p>
                      <p className="font-mono text-[11px] text-fg-subtle">
                        @{currentUser.username}
                      </p>
                    </Link>

                    <Link
                      href="/settings"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-fg-muted hover:bg-surface-hover hover:text-fg"
                    >
                      <Settings className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{lang === "ru" ? "Аккаунт" : "Account"}</span>
                    </Link>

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
