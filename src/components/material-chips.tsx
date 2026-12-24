"use client";

import React, { useState } from "react";
import { BookOpen, FileText, Globe, Image as ImageIcon, ScrollText } from "lucide-react";
import type { CuratedMaterials, Material } from "@/lib/materials";
import { cn } from "@/lib/utils";
import { BggLogo, PdfLogo, TeseraLogo, YouTubeLogo } from "./brand-icons";

function MaterialIcon({ material }: { material: Material }) {
  const url = material.urlOrPath || "";
  const cls = "h-3.5 w-3.5 shrink-0";
  if (material.kind === "video") return <YouTubeLogo className={cls} />;
  if (/\.(png|jpe?g|webp|svg)([?#].*)?$/i.test(url)) return <ImageIcon className={cn(cls, "text-emerald-400")} />;
  if (material.kind === "aid") return <ScrollText className={cn(cls, "text-amber-400")} strokeWidth={1.75} />;
  if (/boardgamegeek\.com/i.test(url)) return <BggLogo className={cls} />;
  if (material.kind === "link" && /tesera/i.test(url)) return <TeseraLogo className={cls} />;
  if (material.type === "markdown") return <FileText className={cn(cls, "text-accent")} strokeWidth={1.75} />;
  if (url.startsWith("/api/rulebooks/files/") || /\.pdf([?#].*)?$/i.test(url)) return <PdfLogo className={cls} />;
  if (material.kind === "rulebook") return <BookOpen className={cls} strokeWidth={1.75} />;
  return <Globe className={cn(cls, "text-fg-subtle")} strokeWidth={1.75} />;
}

/** Key materials of one game as prominent chips; the rest sits behind a "more" toggle. */
export function MaterialChips({
  materials,
  selectedId,
  lang,
  onSelect,
}: {
  materials: CuratedMaterials;
  selectedId?: number | null;
  lang: "en" | "ru";
  onSelect: (id: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { featured, more } = materials;
  const visibleMore = expanded ? more : more.filter((m) => m.id === selectedId);

  const chip = (m: Material, primary: boolean) => (
    <button
      key={m.id}
      type="button"
      title={m.materialTitle}
      onClick={() => onSelect(m.id)}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer transition-colors",
        selectedId === m.id
          ? "border-accent bg-accent-muted text-fg font-medium"
          : primary
            ? "border-accent/50 bg-surface text-fg font-medium hover:border-accent"
            : "border-border bg-bg text-fg-muted hover:text-fg"
      )}
    >
      <MaterialIcon material={m} />
      <span className="truncate max-w-[240px]">{m.materialTitle}</span>
    </button>
  );

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {featured.map((m) => chip(m, true))}
      {visibleMore.map((m) => chip(m, false))}
      {more.length > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="rounded-md px-2 py-1 text-xs text-fg-subtle hover:text-accent cursor-pointer"
        >
          {expanded
            ? lang === "ru" ? "Свернуть" : "Show less"
            : lang === "ru" ? `Ещё ${more.length}` : `${more.length} more`}
        </button>
      )}
    </div>
  );
}
