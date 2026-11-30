"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { GaiaView } from "@/components/app/gaia-view";
import { GaiaBrand } from "@/components/app/gaia-logo";
import { ThemeToggleButton } from "@/components/app/gaia-appearance";
import { NotificationsBell } from "@/modules/sharing/components/gaia-notifications-bell";
import { OfflineBanner } from "@/components/app/offline-banner";

/**
 * Minimal shell: a slim top bar (brand + signed-in user + sign out) above
 * the Gaïa view. There is no sidebar - Gaïa is the whole app.
 */
export function GaiaShell({
  email,
  displayName,
}: {
  email: string;
  displayName: string;
}) {
  const router = useRouter();
  const t = useTranslations();
  const [signingOut, setSigningOut] = React.useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Logout is idempotent - refresh even if the call failed.
    } finally {
      router.refresh();
    }
  }

  return (
    <div className="min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        {t("gaia.shell.skipToContent")}
      </a>
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <GaiaBrand />
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {t("gaia.shell.tagline")}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden max-w-56 truncate text-xs text-muted-foreground sm:inline">
              {displayName !== "" ? displayName : email}
            </span>
            <NotificationsBell />
            <ThemeToggleButton />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              {t("gaia.shell.signOut")}
            </Button>
          </div>
        </div>
      </header>
      <OfflineBanner />
      <main id="main-content" className="px-4 py-4 pb-24 sm:px-6 sm:pb-4">
        <GaiaView />
      </main>
    </div>
  );
}
