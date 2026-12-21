"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, UserPlus, Check, Clock, Loader2 } from "lucide-react";
import { useUI } from "@/lib/i18n";
type FriendshipStatus =
  | "self"
  | "friends"
  | "outgoing_pending"
  | "incoming_pending"
  | "none";

export function PrivateShelfGate({
  owner,
  isSignedIn,
  initialStatus,
}: {
  owner: { id: number; username: string; displayName: string };
  isSignedIn: boolean;
  initialStatus: FriendshipStatus;
}) {
  const { lang } = useUI();
  const router = useRouter();
  const [status, setStatus] = useState<FriendshipStatus>(initialStatus);
  const [busy, setBusy] = useState(false);

  const handleAddFriend = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: owner.username }),
      });
      if (res.ok) {
        const data = await res.json();
        setStatus(data.status);
        if (data.status === "friends") {
          router.refresh();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/friends", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: owner.id, action: "accept" }),
      });
      if (res.ok) {
        setStatus("friends");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-24 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-border-strong bg-surface">
        <Lock className="h-5 w-5 text-fg-muted" />
      </div>
      <h1 className="text-lg font-semibold text-fg">
        {lang === "ru"
          ? `Полка @${owner.username} приватная`
          : `@${owner.username}'s shelf is private`}
      </h1>
      <p className="mt-2 text-sm text-fg-muted leading-relaxed">
        {lang === "ru"
          ? "Эта библиотека видна только друзьям владельца."
          : "This board game library is only visible to friends."}
      </p>

      <div className="mt-6">
        {!isSignedIn ? (
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90 transition-opacity"
          >
            {lang === "ru" ? "Войти, чтобы добавить в друзья" : "Sign in to add friend"}
          </Link>
        ) : status === "outgoing_pending" ? (
          <span className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2 text-sm text-fg-muted">
            <Clock className="h-4 w-4" />
            {lang === "ru" ? "Запрос в друзья отправлен" : "Friend request sent"}
          </span>
        ) : status === "incoming_pending" ? (
          <button
            type="button"
            disabled={busy}
            onClick={handleAccept}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {lang === "ru" ? "Принять запрос в друзья" : "Accept friend request"}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={handleAddFriend}
            className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            {lang === "ru" ? "Добавить в друзья" : "Add friend"}
          </button>
        )}
      </div>
    </div>
  );
}
