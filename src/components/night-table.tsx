"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Send, UserPlus, X } from "lucide-react";
import { useUI } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface Seat {
  id: number;
  guestName: string;
}

interface Candidate {
  key: string;
  name: string;
  detail: string | null;
}

/** Who is at the table. The host can also add friends and Telegram contacts, or remove people. */
export function NightTable<T extends Seat>({
  slug,
  isHost,
  rsvps,
  onChange,
}: {
  slug: string;
  isHost: boolean;
  rsvps: T[];
  onChange: (rsvps: T[]) => void;
}) {
  const { lang } = useUI();
  const ru = lang === "ru";
  const [open, setOpen] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [telegramUrl, setTelegramUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(
    async (init?: RequestInit, query = "") => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/events/${slug}/players${query}`, init);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        onChange(data.rsvps);
        setCandidates(data.candidates);
        setTelegramUrl(data.telegramUrl);
        return true;
      } catch (err) {
        setError((err instanceof Error && err.message) || (ru ? "Ошибка сети" : "Network error"));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [slug, onChange, ru]
  );

  // Picks up people chosen in Telegram as soon as the host comes back to this tab
  useEffect(() => {
    if (!open) return;
    void call();
    const refresh = () => document.visibilityState === "visible" && void call();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [open, call]);

  const add = (body: { key: string } | { name: string }) =>
    call({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const seated = new Set(rsvps.map((r) => r.guestName.toLowerCase()));
  const available = candidates.filter((c) => !seated.has(c.name.toLowerCase()));

  return (
    <div className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] text-fg-subtle">
          {ru ? "За столом:" : "At the table:"}
        </span>
        {rsvps.map((r) => (
          <span
            key={r.id}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-bg px-2 py-0.5 text-xs text-fg"
          >
            {r.guestName}
            {isHost && open && (
              <button
                type="button"
                disabled={busy}
                onClick={() => call({ method: "DELETE" }, `?rsvpId=${r.id}`)}
                aria-label={`${ru ? "Убрать" : "Remove"} ${r.guestName}`}
                className="-mr-1 cursor-pointer rounded p-0.5 text-fg-subtle hover:text-danger disabled:opacity-50"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}
        {rsvps.length === 0 && (
          <span className="text-xs text-fg-subtle">{ru ? "пока никого" : "nobody yet"}</span>
        )}
        {isHost && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
              open
                ? "border-accent bg-accent-muted text-accent"
                : "border-border-strong bg-bg text-fg-muted hover:border-accent hover:text-accent"
            )}
          >
            <UserPlus className="h-3 w-3" strokeWidth={1.75} />
            {open ? (ru ? "Готово" : "Done") : ru ? "Игроки" : "Edit players"}
          </button>
        )}
      </div>

      {isHost && open && (
        <div className="space-y-2.5 rounded-lg border border-border bg-bg p-3">
          {available.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {available.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  disabled={busy}
                  title={c.detail ?? undefined}
                  onClick={() => add({ key: c.key })}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-strong bg-surface px-2 py-1 text-xs text-fg hover:border-accent hover:text-accent disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  {c.name}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {telegramUrl && (
              <a
                href={telegramUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg hover:opacity-90"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                {ru ? "Из контактов Telegram" : "From Telegram contacts"}
              </a>
            )}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (draft.trim() && (await add({ name: draft.trim() }))) setDraft("");
              }}
              className="flex items-center gap-1.5"
            >
              <input
                value={draft}
                maxLength={40}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={ru ? "Или впишите имя" : "Or type a name"}
                className="w-36 rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs text-fg outline-none placeholder:text-fg-subtle focus:border-accent"
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                aria-label={ru ? "Добавить" : "Add"}
                className="cursor-pointer rounded-md border border-border-strong bg-surface p-1.5 text-fg hover:border-accent disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
          <p className="text-[11px] text-fg-subtle">
            {ru
              ? "Список друзей и контактов видите только вы. Остальные видят лишь тех, кто за столом."
              : "Only you see your friends and contacts here. Others only see who is at the table."}
          </p>
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
