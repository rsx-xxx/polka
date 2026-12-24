"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Globe, Lock, UserPlus, Check, X, Trash2, Users, Loader2 } from "lucide-react";
import { useUI } from "@/lib/i18n";

type FriendUser = {
  id: number;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string | null;
  isPublic: boolean;
};

export function FriendsSettingsSection({ initialIsPublic }: { initialIsPublic: boolean }) {
  const { lang } = useUI();
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [incoming, setIncoming] = useState<FriendUser[]>([]);
  const [outgoing, setOutgoing] = useState<FriendUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [addUsername, setAddUsername] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addMsg, setAddMsg] = useState<string | null>(null);

  const loadFriends = async () => {
    try {
      const res = await fetch("/api/friends");
      if (res.ok) {
        const data = await res.json();
        setFriends(data.friends || []);
        setIncoming(data.incoming || []);
        setOutgoing(data.outgoing || []);
      }
      setLoadFailed(!res.ok);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFriends();
  }, []);

  const togglePublic = async () => {
    const next = !isPublic;
    setSavingPrivacy(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic: next }),
      });
      if (res.ok) {
        setIsPublic(next);
      }
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUsername.trim()) return;
    setAddBusy(true);
    setAddMsg(null);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: addUsername.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddMsg(data.error || (lang === "ru" ? "Не удалось добавить" : "Could not add friend"));
      } else {
        setAddUsername("");
        setAddMsg(
          data.status === "friends"
            ? lang === "ru"
              ? "Теперь вы друзья!"
              : "You are now friends!"
            : lang === "ru"
              ? "Запрос отправлен"
              : "Friend request sent"
        );
        await loadFriends();
      }
    } finally {
      setAddBusy(false);
    }
  };

  const handleRespond = async (userId: number, action: "accept" | "decline") => {
    await fetch("/api/friends", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action }),
    });
    await loadFriends();
  };

  const handleRemove = async (userId: number) => {
    await fetch(`/api/friends?userId=${userId}`, { method: "DELETE" });
    await loadFriends();
  };

  return (
    <div className="space-y-6">
      {/* Shelf Visibility */}
      <section className="rounded-lg border border-border bg-surface p-5 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
              {isPublic ? (
                <Globe className="h-4 w-4 text-accent" />
              ) : (
                <Lock className="h-4 w-4 text-fg-muted" />
              )}
              <span>{lang === "ru" ? "Видимость полки" : "Shelf visibility"}</span>
            </h2>
            <p className="text-xs text-fg-muted leading-relaxed">
              {isPublic
                ? lang === "ru"
                  ? "Публичная — вашу библиотеку может открыть любой по ссылке и она отображается на главной."
                  : "Public — anyone with the link can view your library and it appears on the home page."
                : lang === "ru"
                  ? "Приватная (по умолчанию) — ваша библиотека видна только вам и вашим друзьям."
                  : "Private (default) — your library is only visible to you and your friends."}
            </p>
          </div>
          <button
            type="button"
            disabled={savingPrivacy}
            onClick={togglePublic}
            className={`shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
              isPublic
                ? "border-accent bg-accent/15 text-accent"
                : "border-border bg-bg text-fg hover:border-border-strong"
            }`}
          >
            {savingPrivacy
              ? "..."
              : isPublic
                ? lang === "ru"
                  ? "Сделать приватной"
                  : "Make private"
                : lang === "ru"
                  ? "Открыть публично"
                  : "Make public"}
          </button>
        </div>
      </section>

      {/* Friends */}
      <section className="rounded-lg border border-border bg-surface p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Users className="h-4 w-4 text-fg-muted" />
            <span>
              {lang === "ru" ? "Друзья" : "Friends"}
              {!loading && (!loadFailed || friends.length > 0) && ` (${friends.length})`}
            </span>
          </h2>
          <p className="text-xs text-fg-muted">
            {lang === "ru"
              ? "Друзья могут видеть вашу приватную полку, а вы — их."
              : "Friends can view your private shelf, and you can view theirs."}
          </p>
        </div>

        <form onSubmit={handleAddFriend} className="flex gap-2">
          <input
            type="text"
            value={addUsername}
            onChange={(e) => setAddUsername(e.target.value)}
            placeholder={lang === "ru" ? "@username друга" : "@friend username"}
            className="flex-1 rounded-md border border-border bg-bg px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong"
          />
          <button
            type="submit"
            disabled={addBusy || !addUsername.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {addBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
            <span>{lang === "ru" ? "Добавить" : "Add"}</span>
          </button>
        </form>
        {addMsg && <p className="text-xs text-fg-muted">{addMsg}</p>}

        {incoming.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-fg-subtle">
              {lang === "ru" ? "Входящие запросы" : "Incoming requests"}
            </p>
            {incoming.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-md border border-border bg-bg px-3 py-2"
              >
                <span className="text-xs font-medium text-fg">
                  {u.displayName} <span className="font-mono text-fg-subtle">@{u.username}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleRespond(u.id, "accept")}
                    className="inline-flex items-center gap-1 rounded bg-accent px-2 py-1 text-[11px] font-medium text-accent-fg cursor-pointer"
                  >
                    <Check className="h-3 w-3" />
                    {lang === "ru" ? "Принять" : "Accept"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespond(u.id, "decline")}
                    className="inline-flex items-center rounded border border-border px-2 py-1 text-[11px] text-fg-muted hover:text-fg cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {outgoing.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-fg-subtle">
              {lang === "ru" ? "Отправленные запросы" : "Sent requests"}
            </p>
            {outgoing.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-md border border-border bg-bg px-3 py-2"
              >
                <span className="text-xs text-fg-muted">
                  {u.displayName} <span className="font-mono text-fg-subtle">@{u.username}</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleRemove(u.id)}
                  className="text-[11px] text-fg-subtle hover:text-danger cursor-pointer"
                >
                  {lang === "ru" ? "Отменить" : "Cancel"}
                </button>
              </div>
            ))}
          </div>
        )}

        {!loading && friends.length > 0 && (
          <div className="space-y-2">
            {friends.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-md border border-border bg-bg px-3 py-2"
              >
                <Link
                  href={`/u/${u.username}`}
                  className="text-xs font-medium text-fg hover:text-accent transition-colors"
                >
                  {u.displayName} <span className="font-mono text-fg-subtle">@{u.username}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => handleRemove(u.id)}
                  title={lang === "ru" ? "Удалить из друзей" : "Remove friend"}
                  className="text-fg-subtle hover:text-danger cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
