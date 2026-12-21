"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startRegistration } from "@simplewebauthn/browser";
import {
  ArrowLeft,
  Fingerprint,
  KeyRound,
  Trash2,
  User as UserIcon,
  ImagePlus,
  Loader2,
  Check,
  Languages,
  QrCode,
  Bell,
  Download,
  LogOut,
  Smartphone,
} from "lucide-react";
import { useUI } from "@/lib/i18n";
import type { PublicUser } from "@/lib/auth";
import { TelegramLoginButton } from "@/components/telegram-login-button";
import { BggLogo, TelegramLogo } from "@/components/brand-icons";

interface PasskeyItem {
  id: string;
  deviceName: string;
  createdAt: string;
}

export function AccountSettings({ user }: { user: PublicUser }) {
  const { lang, setLang } = useUI();
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Profile / Username state
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bioEn || user.bioRu || "сыс");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarErr, setAvatarErr] = useState<string | null>(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Passkeys state
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [addingKey, setAddingKey] = useState(false);
  const [keyMsg, setKeyMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // App update check state
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [bggUsername, setBggUsername] = useState(user.bggUsername || "");
  const [bggSyncing, setBggSyncing] = useState(false);
  const [bggMsg, setBggMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [notifyTgComments, setNotifyTgComments] = useState(Boolean(user.notifyTelegramComments));
  const [hideOtherComments, setHideOtherComments] = useState(Boolean(user.hideOtherComments));
  const [tgLinked, setTgLinked] = useState(Boolean(user.telegramLinked));
  const [unlinkingTg, setUnlinkingTg] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const handleSyncBggCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bggUsername.trim()) return;
    setBggSyncing(true);
    setBggMsg(null);
    try {
      const res = await fetch("/api/import/bgg-collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bggUsername: bggUsername.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBggMsg({ ok: false, text: data.error || "BGG sync failed" });
        return;
      }
      setBggMsg({
        ok: true,
        text:
          lang === "ru"
            ? `Готово: импортировано ${data.imported} из ${data.total} (уже на полке: ${data.skipped})`
            : `Synced: imported ${data.imported} of ${data.total} (already on shelf: ${data.skipped})`,
      });
      router.refresh();
    } catch {
      setBggMsg({ ok: false, text: lang === "ru" ? "Ошибка сети" : "Network error" });
    } finally {
      setBggSyncing(false);
    }
  };
  const [updateInfo, setUpdateInfo] = useState<{
    tag?: string;
    htmlUrl?: string;
    apkUrl?: string | null;
    error?: string;
  } | null>(null);

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateInfo(null);
    try {
      const res = await fetch("/api/app/latest-release");
      const data = await res.json();
      if (!res.ok) {
        setUpdateInfo({
          error:
            data.error ||
            (lang === "ru" ? "Не удалось проверить обновления" : "Failed to check updates"),
        });
      } else {
        setUpdateInfo({
          tag: data.tag,
          htmlUrl: data.htmlUrl,
          apkUrl: data.apkUrl,
        });
      }
    } catch {
      setUpdateInfo({
        error: lang === "ru" ? "Ошибка сети" : "Network error",
      });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const loadPasskeys = async () => {
    setLoadingKeys(true);
    try {
      const res = await fetch("/api/auth/passkey");
      if (res.ok) {
        const data = await res.json();
        setPasskeys(data.passkeys || []);
      }
    } finally {
      setLoadingKeys(false);
    }
  };

  useEffect(() => {
    loadPasskeys();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/auth/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          displayName: username,
          bioEn: bio.trim() || "сыс",
          bioRu: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileMsg({ ok: false, text: data.error || "Could not save profile" });
        return;
      }
      setProfileMsg({
        ok: true,
        text: lang === "ru" ? "Профиль сохранён" : "Profile saved",
      });
      router.refresh();
    } finally {
      setProfileBusy(false);
    }
  };

  // Resize & compress large phone photos client-side to 512px JPEG so mobile uploads always succeed
  const compressAvatar = async (file: File): Promise<File> => {
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.88)
      );
      if (!blob) return file;
      return new File([blob], "avatar.jpg", { type: "image/jpeg" });
    } catch {
      return file;
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarBusy(true);
    setAvatarErr(null);
    try {
      const prepared = await compressAvatar(file);
      const fd = new FormData();
      fd.set("file", prepared);
      const res = await fetch("/api/auth/avatar", { method: "POST", body: fd });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setAvatarErr(data.error || (lang === "ru" ? "Не удалось загрузить фото" : "Could not upload image"));
        return;
      }
      router.refresh();
    } catch {
      setAvatarErr(lang === "ru" ? "Ошибка сети при загрузке" : "Network error uploading image");
    } finally {
      setAvatarBusy(false);
      e.target.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarBusy(true);
    try {
      const res = await fetch("/api/auth/avatar", { method: "DELETE" });
      if (res.ok) router.refresh();
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword !== confirmPassword) {
      setPwMsg({
        ok: false,
        text: lang === "ru" ? "Пароли не совпадают" : "Passwords do not match",
      });
      return;
    }
    setPwBusy(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwMsg({ ok: false, text: data.error || "Could not update password" });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwMsg({
        ok: true,
        text: lang === "ru" ? "Пароль обновлён" : "Password updated",
      });
    } finally {
      setPwBusy(false);
    }
  };

  const handleAddPasskey = async (mode: "any" | "cross-platform" = "any") => {
    setAddingKey(true);
    setKeyMsg(null);
    try {
      const optRes = await fetch("/api/auth/passkey/register-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (!optRes.ok) throw new Error("Failed to start passkey registration");
      const { options, challengeId } = await optRes.json();
      const attResp = await startRegistration({ optionsJSON: options });
      const verRes = await fetch("/api/auth/passkey/register-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          response: attResp,
          challengeId,
          deviceName:
            mode === "cross-platform"
              ? "Phone / Security Key"
              : navigator.platform || "Device Passkey",
        }),
      });
      if (!verRes.ok) throw new Error("Passkey verification failed");
      setKeyMsg({
        ok: true,
        text: lang === "ru" ? "Passkey добавлен" : "Passkey added",
      });
      await loadPasskeys();
    } catch (err) {
      setKeyMsg({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : lang === "ru"
              ? "Отменено"
              : "Cancelled",
      });
    } finally {
      setAddingKey(false);
    }
  };

  const handleDeletePasskey = async (id: string) => {
    const res = await fetch(`/api/auth/passkey?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPasskeys((prev) => prev.filter((k) => k.id !== id));
      setKeyMsg({
        ok: true,
        text: lang === "ru" ? "Passkey удалён" : "Passkey removed",
      });
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex items-center justify-between border-b border-border pb-5">
        <div className="space-y-1">
          <Link
            href={`/u/${user.username}`}
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === "ru" ? "Назад к полке" : "Back to shelf"}</span>
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            {lang === "ru" ? "Аккаунт и безопасность" : "Account & Security"}
          </h1>
        </div>
      </div>

      {/* Section 0: Language Preference */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Languages className="h-4 w-4 text-accent shrink-0" strokeWidth={1.75} />
          <div>
            <h2 className="text-sm font-semibold text-fg">
              {lang === "ru" ? "Язык интерфейса" : "Interface Language"}
            </h2>
            <p className="text-xs text-fg-subtle">
              {lang === "ru" ? "Определяет язык меню и правил по умолчанию" : "Controls UI and default rulebook language"}
            </p>
          </div>
        </div>
        <div className="inline-flex items-center rounded-lg border border-border bg-bg p-0.5 font-mono text-xs shrink-0">
          <button
            type="button"
            onClick={() => setLang("en")}
            className={
              lang === "en"
                ? "rounded-md bg-accent px-3 py-1.5 font-semibold text-accent-fg cursor-pointer"
                : "rounded-md px-3 py-1.5 text-fg-muted hover:text-fg cursor-pointer"
            }
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLang("ru")}
            className={
              lang === "ru"
                ? "rounded-md bg-accent px-3 py-1.5 font-semibold text-accent-fg cursor-pointer"
                : "rounded-md px-3 py-1.5 text-fg-muted hover:text-fg cursor-pointer"
            }
          >
            RU
          </button>
        </div>
      </section>

      {/* Section 1: Username, Profile & Avatar */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <UserIcon className="h-4 w-4 text-accent" strokeWidth={1.75} />
          <h2 className="text-sm font-semibold text-fg">
            {lang === "ru" ? "Профиль и логин" : "Profile & Username"}
          </h2>
        </div>

        {/* Avatar row */}
        <div className="flex items-center gap-4 pb-4 border-b border-border">
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatarUrl}
              alt={`@${user.username}`}
              className="h-14 w-14 rounded-full object-cover border border-border-strong"
            />
          ) : (
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full font-mono text-lg font-semibold text-bg"
              style={{ backgroundColor: user.avatarColor }}
            >
              {user.username.slice(0, 1).toUpperCase()}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            <button
              type="button"
              disabled={avatarBusy}
              onClick={() => avatarInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-bg px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
            >
              <ImagePlus className="h-3.5 w-3.5 text-accent" />
              <span>
                {avatarBusy
                  ? lang === "ru"
                    ? "Загрузка…"
                    : "Uploading…"
                  : lang === "ru"
                    ? "Загрузить аватар"
                    : "Upload avatar"}
              </span>
            </button>
            {user.avatarUrl && (
              <button
                type="button"
                disabled={avatarBusy}
                onClick={handleRemoveAvatar}
                className="rounded-md px-2.5 py-1.5 text-xs text-fg-subtle hover:text-danger cursor-pointer"
              >
                {lang === "ru" ? "Удалить" : "Remove"}
              </button>
              )}
            </div>
            {avatarErr && <p className="text-xs text-danger">{avatarErr}</p>}
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-fg-muted">
              {lang === "ru" ? "Логин (@username)" : "Username"}
            </label>
            <input
              required
              value={username}
              onChange={(e) =>
                setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))
              }
              className="w-full rounded-md border border-border bg-bg px-3 py-2 font-mono text-sm text-fg outline-none focus:border-border-strong"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-fg-muted">
              {lang === "ru" ? "Био" : "Bio"}
            </label>
            <input
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="сыс"
              className="w-full rounded-md border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-border-strong"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            {profileMsg ? (
              <span className={profileMsg.ok ? "text-xs text-success" : "text-xs text-danger"}>
                {profileMsg.text}
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={profileBusy}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {profileBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              <span>{lang === "ru" ? "Сохранить профиль" : "Save profile"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Section 2: Passkeys (Touch ID / Face ID) */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Fingerprint className="h-4 w-4 text-accent" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-fg">
              {lang === "ru" ? "Passkeys (Touch ID / Face ID)" : "Passkeys (Touch ID / Face ID)"}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={addingKey}
              onClick={() => handleAddPasskey("any")}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {addingKey ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Fingerprint className="h-3.5 w-3.5" />
              )}
              <span>{lang === "ru" ? "Это устройство" : "This device"}</span>
            </button>
            <button
              type="button"
              disabled={addingKey}
              onClick={() => handleAddPasskey("cross-platform")}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-bg px-3 py-1.5 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
            >
              <QrCode className="h-3.5 w-3.5 text-accent" />
              <span>{lang === "ru" ? "Телефон (QR)" : "Phone (QR)"}</span>
            </button>
          </div>
        </div>

        {keyMsg && (
          <p className={keyMsg.ok ? "text-xs text-success" : "text-xs text-danger"}>
            {keyMsg.text}
          </p>
        )}

        {loadingKeys ? (
          <p className="text-xs text-fg-subtle py-2">Loading…</p>
        ) : passkeys.length === 0 ? (
          <p className="text-xs text-fg-muted py-2">
            {lang === "ru"
              ? "Пока нет привязанных Passkey. Добавьте Touch ID или Face ID для быстрого входа без пароля."
              : "No passkeys registered yet. Add Touch ID or Face ID for instant one-tap sign-in."}
          </p>
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border bg-bg">
            {passkeys.map((pk) => (
              <div
                key={pk.id}
                className="flex items-center justify-between gap-3 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-fg truncate">{pk.deviceName}</p>
                  <p className="font-mono text-[11px] text-fg-subtle">
                    {new Date(pk.createdAt).toLocaleDateString(
                      lang === "ru" ? "ru-RU" : "en-US",
                      { month: "short", day: "numeric", year: "numeric" }
                    )}
                    {" · "}
                    {pk.id.slice(0, 12)}…
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeletePasskey(pk.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-fg-muted hover:border-danger hover:text-danger cursor-pointer transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{lang === "ru" ? "Удалить" : "Delete"}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Change Password */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-accent" strokeWidth={1.75} />
          <h2 className="text-sm font-semibold text-fg">
            {lang === "ru" ? "Сменить пароль" : "Change Password"}
          </h2>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-fg-muted">
              {lang === "ru" ? "Текущий пароль" : "Current password"}
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-border-strong"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-fg-muted">
                {lang === "ru" ? "Новый пароль (от 8 символов)" : "New password (8+ chars)"}
              </label>
              <input
                required
                minLength={8}
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-border-strong"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-fg-muted">
                {lang === "ru" ? "Повторите пароль" : "Confirm new password"}
              </label>
              <input
                required
                minLength={8}
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-border-strong"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            {pwMsg ? (
              <span className={pwMsg.ok ? "text-xs text-success" : "text-xs text-danger"}>
                {pwMsg.text}
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={pwBusy}
              className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-bg px-4 py-2 text-xs font-medium text-fg hover:bg-surface-hover cursor-pointer disabled:opacity-50"
            >
              {pwBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{lang === "ru" ? "Обновить пароль" : "Update password"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* App Version, GitHub & Update Check */}
      <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-accent shrink-0" strokeWidth={1.75} />
              <h2 className="text-sm font-semibold text-fg">
                {lang === "ru" ? "Приложение и автообновления" : "App & Auto-Updates"}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-fg-subtle">
                Polka · {process.env.NEXT_PUBLIC_APP_VERSION || "v1.2.0"}
              </span>
              <a
                href="https://github.com/rsx-xxx/polka"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#30363d] bg-[#24292f] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#32383f] transition-colors"
              >
                <svg
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="h-3.5 w-3.5 fill-current shrink-0"
                >
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
                </svg>
                <span>rsx-xxx/polka</span>
              </a>
            </div>
            <p className="text-[11px] text-fg-subtle">
              {lang === "ru"
                ? "Android-приложение автоматически проверяет последнюю версию в фоне и предлагает установить APK."
                : "The Android app automatically checks for the latest release in the background and installs the signed APK."}
            </p>
          </div>
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={handleCheckUpdates}
            className="inline-flex items-center gap-1.5 rounded-md border border-border-strong bg-bg px-3.5 py-2 text-xs font-medium text-fg hover:border-accent hover:text-accent cursor-pointer disabled:opacity-50 transition-colors"
          >
            {checkingUpdate ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 text-accent" />
            )}
            <span>
              {lang === "ru" ? "Проверить обновления" : "Check for updates"}
            </span>
          </button>
        </div>

        {updateInfo && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-strong bg-bg px-3.5 py-2.5 text-xs">
            {updateInfo.error ? (
              <span className="text-danger">{updateInfo.error}</span>
            ) : (
              <>
                <span className="text-fg-muted">
                  {lang === "ru"
                    ? `Последний релиз: ${updateInfo.tag}`
                    : `Latest release: ${updateInfo.tag}`}
                </span>
                <div className="flex items-center gap-2">
                  {updateInfo.apkUrl && (
                    <a
                      href={updateInfo.apkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-fg hover:opacity-90"
                    >
                      <span>{lang === "ru" ? "Скачать APK" : "Download APK"}</span>
                    </a>
                  )}
                  <a
                    href={updateInfo.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fg-subtle hover:text-accent"
                  >
                    GitHub →
                  </a>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* BoardGameGeek Account Sync */}
      <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BggLogo className="h-4 w-4 shrink-0" />
            <h2 className="text-sm font-semibold text-fg">BoardGameGeek</h2>
          </div>
          <p className="text-xs text-fg-subtle">
            {lang === "ru"
              ? "Привяжите аккаунт BGG и импортируйте коллекцию и вишлист на свою полку."
              : "Link your BGG username to import your owned collection & wishlist onto your shelf."}
          </p>
        </div>
        <form onSubmit={handleSyncBggCollection} className="flex flex-wrap items-center gap-2">
          <input
            value={bggUsername}
            onChange={(e) => setBggUsername(e.target.value)}
            placeholder={lang === "ru" ? "Ник на BGG" : "BGG username"}
            className="w-56 rounded-md border border-border bg-bg px-3 py-1.5 font-mono text-xs text-fg outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={bggSyncing || !bggUsername.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {bggSyncing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{lang === "ru" ? "Синхронизировать BGG" : "Sync BGG Collection"}</span>
          </button>
        </form>
        {bggMsg && (
          <p className={bggMsg.ok ? "text-xs text-success" : "text-xs text-danger"}>
            {bggMsg.text}
          </p>
        )}
      </section>

      {/* Notifications & Comment Privacy */}
      <section className="rounded-xl border border-border bg-surface p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-accent shrink-0" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-fg">
              {lang === "ru" ? "Уведомления и приватность комментариев" : "Notifications & Comment Privacy"}
            </h2>
          </div>
          <p className="text-xs text-fg-subtle">
            {lang === "ru"
              ? "Управляйте уведомлениями в Telegram и видимостью комментариев на вашей полке."
              : "Control Telegram comment alerts and who can see comments on your board."}
          </p>
        </div>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-fg">
              {lang === "ru"
                ? "Уведомления о комментариях в Telegram"
                : "Telegram comment notifications"}
            </div>
            <div className="text-[11px] text-fg-subtle">
              {lang === "ru"
                ? "Присылать сообщение от бота, когда кто-то комментирует вашу игру, вишлист, игротеку или отвечает вам."
                : "Receive a bot DM when someone comments on your games, wishlist, game night, or replies to you."}
            </div>
          </div>
          <input
            type="checkbox"
            checked={notifyTgComments}
            disabled={savingPrefs}
            onChange={async (e) => {
              const next = e.target.checked;
              setNotifyTgComments(next);
              setSavingPrefs(true);
              try {
                await fetch("/api/auth/session", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ notifyTelegramComments: next }),
                });
                router.refresh();
              } finally {
                setSavingPrefs(false);
              }
            }}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)] cursor-pointer"
          />
        </label>

        <label className="flex items-start justify-between gap-4 pt-3 border-t border-border cursor-pointer">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-fg">
              {lang === "ru"
                ? "Скрывать чужие комментарии на моей полке"
                : "Hide other users' comments on my board"}
            </div>
            <div className="text-[11px] text-fg-subtle">
              {lang === "ru"
                ? "Гости будут видеть только свои комментарии и ваши ответы на них."
                : "Guests will only see their own comments and your replies to them."}
            </div>
          </div>
          <input
            type="checkbox"
            checked={hideOtherComments}
            disabled={savingPrefs}
            onChange={async (e) => {
              const next = e.target.checked;
              setHideOtherComments(next);
              setSavingPrefs(true);
              try {
                await fetch("/api/auth/session", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ hideOtherComments: next }),
                });
                router.refresh();
              } finally {
                setSavingPrefs(false);
              }
            }}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)] cursor-pointer"
          />
        </label>
      </section>

      {/* Telegram Sync */}
      <section className="rounded-xl border border-border bg-surface p-5 space-y-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TelegramLogo className="h-4 w-4 shrink-0" />
            <h2 className="text-sm font-semibold text-fg">Telegram</h2>
          </div>
          <p className="text-xs text-fg-subtle">
            {tgLinked
              ? lang === "ru"
                ? "Ваш Telegram-аккаунт уже привязан — синхронизация работает на всех устройствах."
                : "Your Telegram account is linked and synced across devices."
              : lang === "ru"
                ? "Привяжите Telegram, чтобы входить в 1 клик, получать уведомления и отслеживать опросы игротек."
                : "Link Telegram for 1-click login, comment alerts, and Game Night poll tracking."}
          </p>
        </div>
        {tgLinked ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-strong bg-bg px-3.5 py-2.5">
            <span className="text-xs font-medium text-success">
              ✓ {lang === "ru" ? "Telegram подключён" : "Telegram connected"}
            </span>
            <button
              type="button"
              disabled={unlinkingTg}
              onClick={async () => {
                setUnlinkingTg(true);
                try {
                  const res = await fetch("/api/auth/telegram", { method: "DELETE" });
                  if (res.ok) {
                    setTgLinked(false);
                    router.refresh();
                  }
                } finally {
                  setUnlinkingTg(false);
                }
              }}
              className="rounded-md border border-border px-2.5 py-1 text-xs text-fg-muted hover:border-danger hover:text-danger cursor-pointer disabled:opacity-50"
            >
              {lang === "ru" ? "Отвязать" : "Unlink"}
            </button>
          </div>
        ) : (
          <TelegramLoginButton mode="link" />
        )}
      </section>

      {/* Sign Out */}
      <section className="rounded-xl border border-border bg-surface p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <LogOut className="h-4 w-4 text-fg-muted shrink-0" strokeWidth={1.75} />
            <h2 className="text-sm font-semibold text-fg">
              {lang === "ru" ? "Сессия" : "Session"}
            </h2>
          </div>
          <p className="text-xs text-fg-subtle">
            {lang === "ru"
              ? `Вы вошли как @${user.username}`
              : `Signed in as @${user.username}`}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/auth/session", { method: "DELETE" });
            router.push("/login");
            router.refresh();
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-danger/40 bg-bg px-4 py-2 text-xs font-medium text-danger hover:bg-danger/10 cursor-pointer transition-colors"
        >
          <span>{lang === "ru" ? "Выйти" : "Sign out"}</span>
        </button>
      </section>
    </div>
  );
}
