"use client";

import * as React from "react";
import {
  QueryClient,
  QueryClientProvider,
  dehydrate,
  hydrate,
  type DehydratedState,
} from "@tanstack/react-query";
import { ThemeProvider } from "@/components/theme-provider";
import { I18nProvider } from "@/i18n/i18n-provider";
import { Toaster } from "@/components/ui/toaster";
import { RouterSync } from "./router-sync";
import { UiPreferencesProvider } from "./use-ui-preferences";
import { PwaRegistrar } from "./pwa-registrar";
import { QUERY_CACHE_KEY, idbGet, idbSet } from "@/lib/offline-sync";

/**
 * Client providers for the whole app.
 * Module 10 (UX02) : le cache React Query est persisté dans IndexedDB
 * (requêtes réussies uniquement) pour permettre la lecture hors ligne ;
 * il est restauré au démarrage puis rafraîchi par le réseau.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Données restaurées hors ligne : les garder affichables.
            gcTime: 24 * 60 * 60 * 1000,
          },
        },
      }),
  );

  React.useEffect(() => {
    let cancelled = false;
    let saveTimer: number | null = null;

    void idbGet<DehydratedState>(QUERY_CACHE_KEY).then((state) => {
      if (!cancelled && state) {
        try {
          hydrate(queryClient, state);
        } catch {
          // Cache illisible : repartir de zéro.
        }
      }
    });

    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      if (saveTimer !== null) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        try {
          const state = dehydrate(queryClient, {
            shouldDehydrateQuery: (query) => query.state.status === "success",
          });
          void idbSet(QUERY_CACHE_KEY, state);
        } catch {
          // Sérialisation impossible : ignorer.
        }
      }, 1000);
    });

    return () => {
      cancelled = true;
      unsubscribe();
      if (saveTimer !== null) window.clearTimeout(saveTimer);
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          <UiPreferencesProvider>
            <PwaRegistrar />
            <RouterSync />
            {children}
            <Toaster />
          </UiPreferencesProvider>
        </ThemeProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
