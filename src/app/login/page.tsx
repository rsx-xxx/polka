"use client";

import React from "react";
import Link from "next/link";
import { Boxes, ArrowLeft } from "lucide-react";
import { useUI } from "@/lib/i18n";
import { SignInForm } from "@/components/sign-in-form";

export default function LoginPage() {
  const { lang } = useUI();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>{lang === "ru" ? "На полку" : "Back to shelf"}</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-fg-subtle">
            <Boxes className="h-3.5 w-3.5 text-accent" />
            Polka
          </span>
        </div>

        <div className="rounded-xl border border-border-strong bg-surface p-6 space-y-5 shadow-2xl">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-fg">
              {lang === "ru" ? "Вход в личную полку" : "Sign in to your shelf"}
            </h1>
            <p className="text-xs text-fg-muted">
              {lang === "ru"
                ? "Один тап по FaceID / TouchID (Passkey) или вход по паролю."
                : "Instant biometric Passkey sign-in or passphrase fallback."}
            </p>
          </div>

          <SignInForm />
        </div>

        <p className="text-center text-[11px] text-fg-subtle">
          {lang === "ru"
            ? "Хотите завести свою полку? Попросите инвайт-ссылку у друга из клуба."
            : "Want your own library? Grab an invite link from a friend on Polka."}
        </p>
      </div>
    </main>
  );
}
