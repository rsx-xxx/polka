"use client";

import React from "react";

export function YouTubeLogo({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#FF0033"
        d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8Z"
      />
      <path fill="#FFFFFF" d="M9.6 15.6V8.4L15.8 12l-6.2 3.6Z" />
    </svg>
  );
}

export function BggLogo({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="#FF5100" />
      <path
        fill="#FFFFFF"
        d="M15.8 5.2 7.6 8.3l1.2 3.1-1.3 1.4 2.1 6 5.9-2.8 1.5-5.3-1.8-1.4.6-4.1Z"
      />
    </svg>
  );
}

export function TeseraLogo({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="#2B6CB0" />
      <path
        fill="#FFFFFF"
        d="M5.5 6.5h13v3h-4.8V18h-3.4V9.5H5.5v-3Z"
      />
    </svg>
  );
}

export function PdfLogo({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect width="24" height="24" rx="5" fill="#DC2626" />
      <text
        x="12"
        y="15.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
      >
        PDF
      </text>
    </svg>
  );
}

export function TelegramLogo({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#229ED9" />
      <path
        fill="#FFFFFF"
        d="M17.4 7.3 15.5 16.5c-.15.65-.54.8-1.1.5l-3.03-2.23-1.46 1.4c-.16.16-.3.3-.62.3l.22-3.1 5.64-5.1c.24-.22-.05-.34-.38-.12L7.8 12.53l-3-.94c-.65-.2-.66-.65.14-.96l11.72-4.52c.54-.2 1.02.13.74 1.19Z"
      />
    </svg>
  );
}
