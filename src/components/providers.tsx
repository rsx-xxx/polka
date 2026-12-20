"use client";

import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { UIPreferencesProvider, type Lang } from "@/lib/i18n";

export function Providers({
  initialLang,
  children,
}: {
  initialLang?: Lang;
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
      <UIPreferencesProvider initialLang={initialLang}>
        {children}
      </UIPreferencesProvider>
    </QueryClientProvider>
  );
}
