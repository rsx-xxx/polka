"use client";

import React from "react";
import { Swords } from "lucide-react";
import { useUI } from "@/lib/i18n";
import { cn, formatPlayers } from "@/lib/utils";

/** "2–4P", or crossed swords with "Duel" for two-player games. */
export function PlayersLabel({
  min,
  max,
  className,
}: {
  min: number;
  max: number;
  className?: string;
}) {
  const { lang } = useUI();
  if (max > 2) return <span className={className}>{formatPlayers(min, max, lang)}P</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 text-accent", className)}>
      <Swords className="h-3 w-3 shrink-0" strokeWidth={1.75} />
      {formatPlayers(min, max, lang)}
    </span>
  );
}
