import { cn } from "@/lib/utils";

/** Drawn as SVG because Windows has no flag emoji. */
export function LangFlag({ lang, className }: { lang: "en" | "ru"; className?: string }) {
  return (
    <svg
      viewBox="0 0 18 12"
      aria-hidden="true"
      className={cn("inline-block h-2.5 w-[15px] shrink-0 rounded-[2px] ring-1 ring-black/15", className)}
    >
      {lang === "ru" ? (
        <>
          <path fill="#fff" d="M0 0h18v4H0z" />
          <path fill="#0039a6" d="M0 4h18v4H0z" />
          <path fill="#d52b1e" d="M0 8h18v4H0z" />
        </>
      ) : (
        <>
          <path fill="#012169" d="M0 0h18v12H0z" />
          <path stroke="#fff" strokeWidth="2.4" d="M0 0l18 12M18 0L0 12" />
          <path stroke="#c8102e" strokeWidth="1" d="M0 0l18 12M18 0L0 12" />
          <path stroke="#fff" strokeWidth="4" d="M9 0v12M0 6h18" />
          <path stroke="#c8102e" strokeWidth="2.2" d="M9 0v12M0 6h18" />
        </>
      )}
    </svg>
  );
}
