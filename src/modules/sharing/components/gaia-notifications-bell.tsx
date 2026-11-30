"use client";

/**
 * Module 10 - UX11 : centre de notifications (cloche du header).
 * Badge non-lus, panneau avec historique paginé, marquer-lu individuel
 * au clic, tout-marquer-lu. Le compteur se rafraîchit toutes les 60 s
 * (refetchInterval du hook).
 */
import * as React from "react";
import { Bell, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { apiFetch } from "@/lib/api-client";
import { navigate } from "@/lib/router";
import {
  gaiaRelativeTime,
  useGaiaNotifications,
  useMarkGaiaNotificationRead,
  useMarkGaiaNotificationsRead,
  type GaiaNotificationInfo,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import { notificationLabel } from "@/modules/sharing/components/gaia-collab-sections";

export function NotificationsBell() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const query = useGaiaNotifications();
  const markAll = useMarkGaiaNotificationsRead();
  const markOne = useMarkGaiaNotificationRead();
  const [open, setOpen] = React.useState(false);
  const [extra, setExtra] = React.useState<GaiaNotificationInfo[]>([]);
  const [nextBefore, setNextBefore] = React.useState<string | null>(null);
  const [loadingMore, setLoadingMore] = React.useState(false);

  const firstPage = query.data?.notifications ?? [];
  const unread = query.data?.unread ?? 0;
  const items = [...firstPage, ...extra];
  const cursor = nextBefore ?? query.data?.nextBefore ?? null;

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await apiFetch<{
        nextBefore: string | null;
        notifications: GaiaNotificationInfo[];
      }>(`/api/gaia/notifications?before=${encodeURIComponent(cursor)}`);
      setExtra((prev) => [...prev, ...data.notifications]);
      setNextBefore(data.nextBefore);
    } catch {
      // Silencieux : l'historique reste à la première page.
    } finally {
      setLoadingMore(false);
    }
  }

  function openItem(item: GaiaNotificationInfo) {
    if (!item.readAt) markOne.mutate(item.id);
    if (item.payload.noteId) {
      setOpen(false);
      navigate(`/gaia?note=${item.payload.noteId}`);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="relative"
          aria-label={t("gaia.collab.notifications")}
        >
          <Bell className="size-4" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-brand-coral px-1 text-[10px] font-bold text-brand-ink">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-2">
        <div className="mb-1 flex items-center justify-between px-1">
          <p className="text-sm font-semibold">{t("gaia.collab.notifications")}</p>
          {unread > 0 ? (
            <Button size="sm" variant="ghost" disabled={markAll.isPending} onClick={() => markAll.mutate()}>
              <Check className="mr-1 size-3.5" aria-hidden="true" /> {t("gaia.collab.markAllRead")}
            </Button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <p className="px-2 py-4 text-sm text-muted-foreground">{t("gaia.collab.noNotifications")}</p>
        ) : (
          <ul className="max-h-80 space-y-0.5 overflow-y-auto">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted ${item.readAt ? "opacity-60" : ""}`}
                >
                  <span className="min-w-0 truncate text-sm">{notificationLabel(item, tr)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {gaiaRelativeTime(item.createdAt, tr)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {cursor ? (
          <Button size="sm" variant="ghost" className="mt-1 w-full" disabled={loadingMore} onClick={loadMore}>
            {t("gaia.collab.loadMore")}
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
