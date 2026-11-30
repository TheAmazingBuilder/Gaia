"use client";

/**
 * Module 10 — UX02/UX03 : bandeau hors ligne / synchronisation en attente,
 * et déclencheur de rejeu des mutations à la reconnexion.
 */
import * as React from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { flushPendingUpdates, subscribePending } from "@/lib/offline-sync";

export function useOnlineStatus(): boolean {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    setOnline(navigator.onLine);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);
  return online;
}

export function OfflineBanner() {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const [pending, setPending] = React.useState(0);

  React.useEffect(() => subscribePending(setPending), []);

  React.useEffect(() => {
    if (!online || pending === 0) return;
    let cancelled = false;
    void flushPendingUpdates().then((flushed) => {
      if (!cancelled && flushed > 0) {
        void queryClient.invalidateQueries({ queryKey: ["gaia"] });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [online, pending, queryClient]);

  if (online && pending === 0) return null;

  return (
    <div
      data-testid="gaia-offline-banner"
      role="status"
      className="flex items-center justify-center gap-2 border-b bg-brand-coral/15 px-4 py-1.5 text-xs"
    >
      {online ? (
        <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <CloudOff className="size-3.5" aria-hidden="true" />
      )}
      {online
        ? t("gaia.offline.syncing", { count: pending })
        : t("gaia.offline.offline", { count: pending })}
    </div>
  );
}
