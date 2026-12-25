"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";

const HOLD_MS = 450;

/** Tap to like, hold to see who liked it. */
export function LikeButton({
  liked,
  count,
  usernames,
  canLike,
  lang,
  onToggle,
}: {
  liked: boolean;
  count: number;
  usernames: string[];
  canLike: boolean;
  lang: string;
  onToggle: (e: React.MouseEvent) => void;
}) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  const cancelHold = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancelHold, []);

  const likedBy = lang === "ru" ? "Понравилось" : "Liked by";
  const label =
    usernames.length > 0
      ? `${likedBy}: ${usernames.map((u) => `@${u}`).join(", ")}`
      : canLike
        ? lang === "ru" ? "Нравится" : "Like"
        : lang === "ru" ? "Войдите, чтобы оценить" : "Sign in to like";

  return (
    <>
      <button
        type="button"
        aria-pressed={liked}
        title={label}
        onPointerDown={() => {
          held.current = false;
          cancelHold();
          if (usernames.length === 0) return;
          timer.current = setTimeout(() => {
            held.current = true;
            setOpen(true);
          }, HOLD_MS);
        }}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={(e) => {
          if (usernames.length > 0) e.preventDefault();
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (held.current) {
            held.current = false;
            return;
          }
          if (canLike) onToggle(e);
        }}
        className={cn(
          "-my-2.5 -mr-2 inline-flex min-h-10 min-w-10 shrink-0 select-none items-center justify-center gap-1 rounded-md px-2 transition-colors touch-manipulation [-webkit-touch-callout:none]",
          liked ? "text-rose-400" : "text-fg-subtle hover:text-rose-400",
          canLike ? "cursor-pointer" : "cursor-default"
        )}
      >
        <Heart className={cn("h-3.5 w-3.5", liked && "fill-current")} strokeWidth={1.75} />
        {count > 0 && <span>{count}</span>}
      </button>
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-4 pb-24 sm:items-center sm:pb-4"
            // Portal events still bubble to the card, which would open the game
            onClick={(e) => {
              e.stopPropagation();
              // The release that ends the hold lands here and must not close the list
              if (held.current) held.current = false;
              else setOpen(false);
            }}
            onPointerDown={() => {
              held.current = false;
            }}
          >
            <div role="dialog" aria-label={likedBy} className="w-full max-w-xs rounded-2xl border border-border-strong bg-surface p-4 shadow-2xl">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-fg">
                <Heart className="h-3.5 w-3.5 fill-current text-rose-400" />
                {likedBy}
              </div>
              <ul className="max-h-60 space-y-1.5 overflow-y-auto text-sm text-fg-muted">
                {usernames.map((u) => (
                  <li key={u} className="truncate">@{u}</li>
                ))}
              </ul>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
