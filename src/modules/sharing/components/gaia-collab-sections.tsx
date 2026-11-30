"use client";

/**
 * Gaïa - sections collaboration de l'aperçu (Module 7) :
 * notifications (mentions, partages, commentaires) et flux d'activité.
 */
import * as React from "react";
import { Activity, Bell, Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  gaiaRelativeTime,
  useGaiaActivity,
  useGaiaNotifications,
  useMarkGaiaNotificationsRead,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

/** Libellé humain d'une notification (partagé section Overview + cloche UX11). */
export function notificationLabel(
  item: { kind: string; payload: Record<string, string | undefined> },
  tr: GaiaT,
): string {
  return item.kind === "note.shared"
    ? `${item.payload.actorName ?? ""} ${tr("gaia.collab.sharedNote")} « ${item.payload.noteTitle ?? ""} »`
    : item.kind === "mention"
      ? `${item.payload.actorName ?? ""} ${tr("gaia.collab.mentionedYou")} « ${item.payload.noteTitle ?? ""} »`
      : item.kind === "workspace.invited"
        ? `${tr("gaia.collab.invitedWorkspace")} « ${item.payload.workspaceName ?? ""} »`
        : item.kind === "collection.shared"
          ? `${tr("gaia.collab.sharedCollection")} « ${item.payload.collectionName ?? ""} »`
          : `${item.payload.actorName ?? ""} ${tr("gaia.collab.commented")} « ${item.payload.noteTitle ?? ""} »`;
}

export function NotificationsSection({ onOpenNote }: { onOpenNote: (noteId: string) => void }) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const query = useGaiaNotifications();
  const markRead = useMarkGaiaNotificationsRead();
  const items = query.data?.notifications ?? [];
  const unread = query.data?.unread ?? 0;
  if (items.length === 0) return null;
  return (
    <section data-testid="gaia-notifications" className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Bell className="size-4" /> {tr("gaia.collab.notifications")}
          {unread > 0 ? (
            <span className="rounded-full bg-brand-coral/15 px-1.5 py-0.5 text-[10px] font-semibold text-brand-coral-deep dark:text-brand-coral">
              {unread}
            </span>
          ) : null}
        </h2>
        {unread > 0 ? (
          <Button size="sm" variant="ghost" disabled={markRead.isPending} onClick={() => markRead.mutate()}>
            <Check className="mr-1 size-3.5" /> {tr("gaia.collab.markAllRead")}
          </Button>
        ) : null}
      </div>
      <ul className="space-y-1">
        {items.slice(0, 10).map((item) => {
          const label = notificationLabel(item, tr);
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={!item.payload.noteId}
                onClick={() => item.payload.noteId && onOpenNote(item.payload.noteId)}
                className={`flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted ${item.readAt ? "opacity-60" : ""}`}
              >
                <span className="min-w-0 truncate text-sm">{label}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {gaiaRelativeTime(item.createdAt, tr)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ActivitySection({ onOpenNote }: { onOpenNote: (noteId: string) => void }) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const query = useGaiaActivity();
  const items = query.data?.activity ?? [];
  if (items.length === 0) return null;
  return (
    <section data-testid="gaia-activity" className="rounded-xl border bg-card p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Activity className="size-4" /> {tr("gaia.collab.activity")}
      </h2>
      <ul className="space-y-1">
        {items.slice(0, 10).map((item) => (
          <li key={item.id}>
            <button
              type="button"
              disabled={!item.noteId}
              onClick={() => item.noteId && onOpenNote(item.noteId)}
              className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted"
            >
              <span className="min-w-0 truncate text-sm">
                {item.actorName} {tr(`gaia.collab.action.${item.action}`)}
                {item.detail ? ` « ${item.detail} »` : ""}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {gaiaRelativeTime(item.createdAt, tr)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
