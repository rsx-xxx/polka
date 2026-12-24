"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  UserPlus,
  Check,
  X,
  ArrowUpRight,
  Lock,
  Globe,
  Link2,
  Copy,
  UserMinus,
  Loader2,
  Clock,
} from "lucide-react";
import { useUI } from "@/lib/i18n";

type FriendUser = {
  id: number;
  username: string;
  displayName: string;
  avatarColor: string;
  avatarUrl: string | null;
  isPublic: boolean;
  gameCount?: number;
};

export function FriendsHub({
  gameCountsByUserId,
}: {
  gameCountsByUserId: Record<number, number>;
}) {
  const { lang } = useUI();
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [incoming, setIncoming] = useState<FriendUser[]>([]);
  const [outgoing, setOutgoing] = useState<FriendUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const [addUsername, setAddUsername] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addFeedback, setAddFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const load = async () => {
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
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addUsername.trim()) return;
    setAddBusy(true);
    setAddFeedback(null);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: addUsername.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddFeedback({
          ok: false,
          text: data.error || (lang === "ru" ? "Пользователь не найден" : "User not found"),
        });
      } else {
        setAddUsername("");
        setAddFeedback({
          ok: true,
          text:
            data.status === "friends"
              ? lang === "ru"
                ? "Вы теперь друзья!"
                : "You are now friends!"
              : lang === "ru"
                ? "Запрос в друзья отправлен"
                : "Friend request sent",
        });
        await load();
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
    await load();
  };

  const handleRemove = async (userId: number) => {
    await fetch(`/api/friends?userId=${userId}`, { method: "DELETE" });
    await load();
  };

  const handleCreateInvite = async () => {
    setInviteBusy(true);
    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxUses: 5, daysValid: 14 }),
      });
      if (res.ok) {
        const { invite } = await res.json();
        const url = `${window.location.origin}/join/${invite.code}`;
        setInviteUrl(url);
        await navigator.clipboard.writeText(url).catch(() => {});
        setCopiedInvite(true);
        setTimeout(() => setCopiedInvite(false), 2500);
      }
    } finally {
      setInviteBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-fg-subtle">
            <Users className="h-3.5 w-3.5 text-accent" />
            <span>{lang === "ru" ? "Круг друзей" : "Friends Circle"}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-fg">
            {lang === "ru" ? "Друзья" : "Friends"}{" "}
            {!loading && (!loadFailed || friends.length > 0) && (
              <span className="font-mono text-lg font-normal text-fg-subtle">({friends.length})</span>
            )}
          </h1>
          <p className="text-xs text-fg-muted">
            {lang === "ru"
              ? "Друзья видят ваши приватные полки, партии и могут участвовать в игротеках."
              : "Friends can browse your private shelf, plays, and join your game nights."}
          </p>
        </div>

        <button
          type="button"
          disabled={inviteBusy}
          onClick={handleCreateInvite}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 py-2.5 text-xs font-medium text-fg hover:border-accent hover:text-accent transition-colors cursor-pointer disabled:opacity-50"
        >
          {copiedInvite ? (
            <Check className="h-3.5 w-3.5 text-accent" />
          ) : (
            <Link2 className="h-3.5 w-3.5 text-accent" />
          )}
          <span>
            {copiedInvite
              ? lang === "ru"
                ? "Ссылка-приглашение скопирована"
                : "Invite link copied"
              : lang === "ru"
                ? "Пригласить друга в облако"
                : "Invite friend to cloud"}
          </span>
        </button>
      </div>

      {inviteUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/5 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-fg-muted">
              {lang === "ru"
                ? "Отправьте эту ссылку другу — после регистрации вы автоматически станете друзьями:"
                : "Send this link to a friend — once they join, you automatically become friends:"}
            </p>
            <p className="mt-0.5 truncate font-mono text-xs text-fg">{inviteUrl}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(inviteUrl).catch(() => {});
              setCopiedInvite(true);
              setTimeout(() => setCopiedInvite(false), 2000);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{lang === "ru" ? "Копировать" : "Copy"}</span>
          </button>
        </div>
      )}

      {/* Quick Add Friend */}
      <form
        onSubmit={handleAdd}
        className="flex flex-col sm:flex-row gap-2.5 rounded-2xl border border-border bg-surface p-3"
      >
        <input
          type="text"
          value={addUsername}
          onChange={(e) => setAddUsername(e.target.value)}
          placeholder={
            lang === "ru"
              ? "Добавить друга по логину (например, @sasha)"
              : "Add an existing user by @username"
          }
          className="flex-1 rounded-xl border border-border bg-bg px-3.5 py-2.5 font-mono text-xs text-fg placeholder:text-fg-subtle outline-none focus:border-border-strong"
        />
        <button
          type="submit"
          disabled={addBusy || !addUsername.trim()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-medium text-accent-fg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
        >
          {addBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
          <span>{lang === "ru" ? "Отправить запрос" : "Add friend"}</span>
        </button>
      </form>
      {addFeedback && (
        <p className={`text-xs ${addFeedback.ok ? "text-accent" : "text-danger"}`}>
          {addFeedback.text}
        </p>
      )}

      {/* Incoming Requests */}
      {incoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-mono uppercase tracking-wider text-accent">
            {lang === "ru" ? "Входящие запросы" : "Incoming requests"} ({incoming.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {incoming.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-surface p-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FriendAvatar user={u} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-fg">{u.displayName}</p>
                    <p className="truncate font-mono text-xs text-fg-subtle">@{u.username}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRespond(u.id, "accept")}
                    className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{lang === "ru" ? "Принять" : "Accept"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespond(u.id, "decline")}
                    className="rounded-lg border border-border p-1.5 text-fg-muted hover:text-danger cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Friends Grid */}
      <section className="space-y-3">
        {loading ? (
          <div className="py-12 text-center text-xs text-fg-subtle">
            {lang === "ru" ? "Загрузка…" : "Loading…"}
          </div>
        ) : loadFailed && friends.length === 0 ? (
          <div className="py-12 text-center text-xs text-fg-muted">
            {lang === "ru" ? "Не удалось загрузить друзей." : "Could not load friends."}{" "}
            <button type="button" onClick={load} className="text-accent hover:underline cursor-pointer">
              {lang === "ru" ? "Повторить" : "Retry"}
            </button>
          </div>
        ) : friends.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface/50 px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-fg">
              {lang === "ru" ? "Пока нет друзей" : "No friends yet"}
            </p>
            <p className="text-xs text-fg-muted">
              {lang === "ru"
                ? "Добавьте друга по логину или отправьте ссылку-приглашение."
                : "Add a friend by username or share a cloud invite link."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {friends.map((u) => {
              const count = gameCountsByUserId[u.id] ?? 0;
              return (
                <div
                  key={u.id}
                  className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 hover:border-border-strong transition-colors space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <FriendAvatar user={u} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-fg">{u.displayName}</p>
                        <p className="truncate font-mono text-xs text-fg-subtle">@{u.username}</p>
                      </div>
                    </div>
                    <span
                      title={u.isPublic ? "Public shelf" : "Private shelf (visible to friends)"}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2 py-0.5 text-[10px] font-mono text-fg-subtle shrink-0"
                    >
                      {u.isPublic ? <Globe className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                      {count}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
                    <Link
                      href={`/u/${u.username}`}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                    >
                      <span>{lang === "ru" ? "Открыть полку" : "Open shelf"}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleRemove(u.id)}
                      title={lang === "ru" ? "Удалить из друзей" : "Remove friend"}
                      className="rounded-md p-1 text-fg-subtle opacity-60 group-hover:opacity-100 hover:text-danger transition-all cursor-pointer"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Outgoing Requests */}
      {outgoing.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-mono uppercase tracking-wider text-fg-subtle">
            {lang === "ru" ? "Отправленные запросы" : "Sent requests"} ({outgoing.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {outgoing.map((u) => (
              <div
                key={u.id}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-xs"
              >
                <Clock className="h-3 w-3 text-fg-subtle" />
                <span className="font-mono text-fg">@{u.username}</span>
                <button
                  type="button"
                  onClick={() => handleRemove(u.id)}
                  className="text-fg-subtle hover:text-danger cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function FriendAvatar({ user }: { user: FriendUser }) {
  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt={user.displayName}
        className="h-10 w-10 rounded-full object-cover border border-border shrink-0"
      />
    );
  }
  return (
    <div
      className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-sm font-semibold text-bg shrink-0"
      style={{ backgroundColor: user.avatarColor || "#E5A94C" }}
    >
      {user.displayName.slice(0, 1).toUpperCase()}
    </div>
  );
}
