"use client";

import React, { useEffect, useState } from "react";
import { Lock, MessageSquare, Reply, Send, Trash2 } from "lucide-react";
import { useUI } from "@/lib/i18n";

interface CommentDTO {
  id: number;
  body: string;
  replyToCommentId: number | null;
  createdAt: string | number;
  author: {
    id: number;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    avatarColor: string;
  };
  canEdit: boolean;
  canDelete: boolean;
}

export function CommentsSection({
  targetType,
  targetId,
}: {
  targetType: "game" | "event";
  targetId: number;
}) {
  const { lang } = useUI();
  const [items, setItems] = useState<CommentDTO[]>([]);
  const [canPost, setCanPost] = useState(false);
  const [privateMode, setPrivateMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<CommentDTO | null>(null);
  const [posting, setPosting] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setReplyTo(null);
    fetch(`/api/comments?targetType=${targetType}&targetId=${targetId}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setItems(Array.isArray(data.comments) ? data.comments : []);
        setCanPost(Boolean(data.canPost));
        setPrivateMode(Boolean(data.privateMode));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [targetType, targetId]);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || posting) return;
    setPosting(true);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId,
          body: text,
          replyToCommentId: replyTo ? replyTo.id : null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.comment) {
        setItems((prev) => [...prev, data.comment]);
        setDraft("");
        setReplyTo(null);
      }
    } finally {
      setPosting(false);
    }
  };

  const handleSaveEdit = async (id: number) => {
    const text = editDraft.trim();
    if (!text) return;
    const res = await fetch(`/api/comments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((c) => (c.id === id ? { ...c, body: text } : c)));
      setEditingId(null);
      setEditDraft("");
    }
  };

  const handleDelete = async (id: number) => {
    const res = await fetch(`/api/comments/${id}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const byId = new Map(items.map((c) => [c.id, c]));

  return (
    <div className="rounded-xl border border-border bg-surface p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg">
          <MessageSquare className="h-3.5 w-3.5 text-accent" strokeWidth={1.6} />
          {lang === "ru" ? "Комментарии" : "Comments"}
          {items.length > 0 && (
            <span className="font-mono text-[11px] text-fg-subtle">({items.length})</span>
          )}
        </span>
        {privateMode && (
          <span className="inline-flex items-center gap-1 rounded bg-bg px-2 py-0.5 text-[10px] text-fg-subtle">
            <Lock className="h-2.5 w-2.5" />
            {lang === "ru" ? "Приватные" : "Private"}
          </span>
        )}
      </div>

      {!loading && items.length === 0 && (
        <p className="text-xs text-fg-subtle">
          {lang === "ru" ? "Пока нет комментариев." : "No comments yet."}
        </p>
      )}

      {items.length > 0 && (
        <div className="space-y-2.5">
          {items.map((c) => {
            const isEditing = editingId === c.id;
            const parent = c.replyToCommentId ? byId.get(c.replyToCommentId) : null;
            const dateStr = new Date(c.createdAt).toLocaleDateString(
              lang === "ru" ? "ru-RU" : "en-US",
              { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
            );
            return (
              <div
                key={c.id}
                className={
                  parent
                    ? "ml-5 rounded-lg border border-border bg-bg p-2.5 space-y-1.5"
                    : "rounded-lg border border-border bg-bg p-2.5 space-y-1.5"
                }
              >
                {parent && (
                  <div className="text-[10px] text-fg-subtle truncate">
                    ↳ {parent.author.displayName}: {parent.body.slice(0, 60)}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {c.author.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={c.author.avatarUrl}
                        alt={c.author.displayName}
                        className="h-5 w-5 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold text-white shrink-0"
                        style={{ backgroundColor: c.author.avatarColor }}
                      >
                        {c.author.displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="text-xs font-medium text-fg truncate">
                      {c.author.displayName}
                    </span>
                    <span className="font-mono text-[10px] text-fg-subtle shrink-0">
                      {dateStr}
                    </span>
                  </div>
                  {!isEditing && (
                    <div className="flex items-center gap-1 shrink-0">
                      {canPost && (
                        <button
                          type="button"
                          title={lang === "ru" ? "Ответить" : "Reply"}
                          onClick={() => setReplyTo(c)}
                          className="rounded p-1 text-fg-subtle hover:bg-surface hover:text-fg cursor-pointer"
                        >
                          <Reply className="h-3 w-3" />
                        </button>
                      )}
                      {c.canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(c.id);
                            setEditDraft(c.body);
                          }}
                          className="rounded px-1.5 py-0.5 text-[11px] text-fg-subtle hover:bg-surface hover:text-fg cursor-pointer"
                        >
                          ✎
                        </button>
                      )}
                      {c.canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(c.id)}
                          className="rounded p-1 text-fg-subtle hover:bg-surface hover:text-danger cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-1.5">
                    <textarea
                      rows={2}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full rounded-md border border-border-strong bg-surface px-2.5 py-1.5 text-xs text-fg outline-none focus:border-accent resize-y"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-md px-2 py-1 text-[11px] text-fg-subtle hover:text-fg cursor-pointer"
                      >
                        {lang === "ru" ? "Отмена" : "Cancel"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(c.id)}
                        className="rounded-md bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg cursor-pointer"
                      >
                        {lang === "ru" ? "Сохранить" : "Save"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-fg-muted whitespace-pre-wrap leading-relaxed">
                    {c.body}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canPost && (
        <form onSubmit={handlePost} className="space-y-1.5">
          {replyTo && (
            <div className="flex items-center justify-between rounded-md bg-bg px-2.5 py-1 text-[11px] text-fg-subtle">
              <span className="truncate">
                {lang === "ru" ? "Ответ для" : "Replying to"} <b>{replyTo.author.displayName}</b>
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="text-fg-subtle hover:text-fg cursor-pointer ml-2"
              >
                ×
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                replyTo
                  ? lang === "ru"
                    ? "Написать ответ..."
                    : "Write a reply..."
                  : lang === "ru"
                    ? "Написать комментарий..."
                    : "Write a comment..."
              }
              className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-xs text-fg outline-none focus:border-accent resize-y"
            />
            <button
              type="submit"
              disabled={posting || !draft.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-fg hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
