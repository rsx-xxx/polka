"use client";

import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { UIPreferencesProvider, type Lang, type ThemeMode } from "@/lib/i18n";
import { TelegramWebAppBridge } from "@/components/telegram-webapp-bridge";

export function Providers({
  initialLang,
  initialTheme,
  children,
}: {
  initialLang?: Lang;
  initialTheme?: ThemeMode;
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <UIPreferencesProvider initialLang={initialLang} initialTheme={initialTheme}>
        <TelegramWebAppBridge />
        {children}
      </UIPreferencesProvider>
    </QueryClientProvider>
  );
}
