"use client";

import React, { useEffect, useRef } from "react";
import { Bookmark, Check, Heart, Layers, Loader2, Plus } from "lucide-react";
import { useUI } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CandidateWithStatus } from "@/lib/use-catalog-search";

export const catalogOptionId = (index: number) => `catalog-option-${index}`;

function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return <>{text}</>;
  const pattern = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  // split() with a capture group puts the matches at odd positions
  return (
    <>
      {text.split(new RegExp(`(${pattern})`, "gi")).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="bg-transparent text-accent">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

export function CatalogSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden className="space-y-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 px-2 py-2">
          <div className="h-14 w-14 shrink-0 rounded-md bg-surface-active" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-2/5 rounded bg-surface-active" />
            <div className="h-3 w-1/4 rounded bg-surface-active" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CatalogResults({
  id,
  results,
  query,
  activeIndex,
  importingKey,
  toWishlist,
  onActivate,
  onImport,
}: {
  id: string;
  results: CandidateWithStatus[];
  query: string;
  activeIndex: number;
  importingKey: string | null;
  toWishlist: boolean;
  onActivate: (index: number) => void;
  onImport: (item: CandidateWithStatus, wishlist: boolean) => void;
}) {
  const { t, lang } = useUI();
  const ru = lang === "ru";
  const addLabel = toWishlist ? (ru ? "В вишлист" : "Wishlist") : ru ? "На полку" : "Shelf";
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  return (
    <div
      id={id}
      ref={listRef}
      role="listbox"
      aria-label={ru ? "Результаты поиска" : "Search results"}
      className="space-y-1"
    >
      {results.map((item, index) => {
        const busy = importingKey === item.key;
        const title = ru && item.titleRu ? item.titleRu : item.titleEn;
        const altTitle = ru ? item.titleEn : item.titleRu;
        const details = [
          altTitle && altTitle !== title ? altTitle : null,
          item.yearPublished,
          item.parentTitle ? `${ru ? "для" : "for"} ${item.parentTitle}` : null,
          !item.isExpansion && item.expansionCount
            ? `+${item.expansionCount} ${ru ? "доп." : "exp"}`
            : null,
        ].filter(Boolean);

        return (
          <div
            key={item.key}
            id={catalogOptionId(index)}
            role="option"
            aria-selected={index === activeIndex}
            onMouseMove={() => index !== activeIndex && onActivate(index)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-2 py-2",
              index === activeIndex && "bg-surface-hover"
            )}
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-bg-subtle font-mono text-[11px] text-fg-subtle">
              {item.coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.coverUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              ) : item.isExpansion ? (
                "EXP"
              ) : (
                "BOX"
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-fg sm:line-clamp-1">
                  <Highlight text={title} query={query} />
                </h3>
                {item.isExpansion && (
                  <Layers
                    role="img"
                    aria-label={ru ? "Дополнение" : "Expansion"}
                    className="h-3.5 w-3.5 shrink-0 text-accent"
                    strokeWidth={1.75}
                  />
                )}
              </div>
              <p className="mt-0.5 flex items-center gap-2 text-xs text-fg-muted">
                <span className="truncate">{details.join(" · ")}</span>
                {(item.likesCount ?? 0) > 0 && (
                  <span
                    title={(item.likedByUsernames || []).map((u) => `@${u}`).join(", ")}
                    className="inline-flex shrink-0 items-center gap-1 text-rose-400"
                  >
                    <Heart className="h-3 w-3 fill-current" />
                    {item.likesCount}
                  </span>
                )}
              </p>
            </div>

            {item.alreadyOnShelf || (toWishlist && item.alreadyWishlisted) ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 px-2 text-xs text-fg-muted">
                <Check className="h-4 w-4 text-success" />
                {item.alreadyOnShelf ? t("alreadyOnShelf") : ru ? "В вишлисте" : "In wishlist"}
              </span>
            ) : (
              <button
                type="button"
                disabled={importingKey !== null}
                onClick={() => onImport(item, toWishlist)}
                aria-label={`${addLabel}: ${title}`}
                className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-xs font-medium text-accent-fg hover:opacity-90 disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : toWishlist ? (
                  <Bookmark className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Plus className="h-4 w-4" strokeWidth={2} />
                )}
                {busy ? t("importing") : addLabel}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
