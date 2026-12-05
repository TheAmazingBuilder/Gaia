"use client";

/**
 * Gaia - Module 11 tranche 8 : flux calendrier ICS (sans IA).
 *
 * Token management for the per-user calendar subscription feed
 * (open tasks with a due date + active goals with a deadline).
 * Same contract as API keys: only the SHA-256 hash is stored
 * server-side, so the feed URL is shown exactly once, right after
 * creation or regeneration - the user copies it into Google,
 * Apple or Outlook Calendar and subscribes. Losing it means
 * regenerating (the old URL dies at once). While the
 * gaia_calendar_feeds table does not exist yet (operator db push
 * pending), the API returns activated=false and this panel shows
 * an "a activer" state instead of an error.
 */
import * as React from "react";
import { CalendarDays, Copy, RefreshCw, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaCalendarFeed,
  useGaiaCalendarFeed,
  useRevokeGaiaCalendarFeed,
  useSetGaiaCalendarFeedEnabled,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import { CALENDAR_FEED_URL_PREFIX } from "@/modules/productivity/types";

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function CalendarFeedPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const feedQuery = useGaiaCalendarFeed();
  const createFeed = useCreateGaiaCalendarFeed();
  const setEnabled = useSetGaiaCalendarFeedEnabled();
  const revokeFeed = useRevokeGaiaCalendarFeed();

  const [newToken, setNewToken] = React.useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = React.useState(false);

  const data = feedQuery.data;
  const feed = data?.feed ?? null;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const feedUrl = newToken ? `${origin}${CALENDAR_FEED_URL_PREFIX}${newToken}.ics` : null;

  const copyFeedUrl = async () => {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
      toast({ title: tr("gaia.calendar.copied") });
    } catch {
      // Presse-papiers indisponible : l'utilisateur peut copier manuellement.
    }
  };

  const handleCreate = () => {
    createFeed.mutate(undefined, {
      onSuccess: (result) => {
        if (result.activated && result.token) {
          setNewToken(result.token);
          toast({
            title: tr(feed ? "gaia.calendar.regenerated" : "gaia.calendar.created"),
          });
        } else {
          toast({ title: tr("gaia.calendar.notActivatedTitle"), variant: "destructive" });
        }
      },
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  const handleToggle = (enabled: boolean) => {
    setEnabled.mutate(enabled, {
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  const handleRevoke = () => {
    if (!confirmRevoke) {
      setConfirmRevoke(true);
      return;
    }
    revokeFeed.mutate(undefined, {
      onSuccess: () => {
        setNewToken(null);
        setConfirmRevoke(false);
        toast({ title: tr("gaia.calendar.revoked") });
      },
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  return (
    <section data-testid="gaia-calendar-feed" className="mx-auto w-full max-w-3xl space-y-4 py-6">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <CalendarDays className="h-4 w-4" /> {tr("gaia.calendar.title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{tr("gaia.calendar.subtitle")}</p>
        <p className="mt-1 text-xs text-muted-foreground">{tr("gaia.calendar.includesHint")}</p>
      </div>

      {feedQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : feedQuery.isError ? (
        <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
          {tr("gaia.calendar.loadError")}
        </p>
      ) : data && !data.activated ? (
        <div className="rounded-lg border border-dashed px-3 py-8 text-center">
          <p className="text-sm font-medium">{tr("gaia.calendar.notActivatedTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {tr("gaia.calendar.notActivatedBody")}
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-lg border bg-card px-4 py-4">
          {feed ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <Checkbox
                  checked={feed.enabled}
                  onCheckedChange={(checked) => handleToggle(checked)}
                  aria-label={tr("gaia.calendar.enabledLabel")}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {tr(feed.enabled ? "gaia.calendar.statusActive" : "gaia.calendar.statusDisabled")}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {tr("gaia.calendar.tokenPrefixLabel")} {feed.prefix} -{" "}
                    {tr("gaia.calendar.createdLabel")} {formatDate(feed.createdAt)} -{" "}
                    {tr("gaia.calendar.lastFetchedLabel")}{" "}
                    {feed.lastFetchedAt
                      ? formatDate(feed.lastFetchedAt)
                      : tr("gaia.calendar.neverFetched")}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={createFeed.isPending}
                  onClick={handleCreate}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                  {tr("gaia.calendar.regenerate")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={confirmRevoke ? "destructive" : "ghost"}
                  disabled={revokeFeed.isPending}
                  onClick={handleRevoke}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {tr(confirmRevoke ? "gaia.calendar.revokeConfirm" : "gaia.calendar.revoke")}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{tr("gaia.calendar.emptyHint")}</p>
              <Button type="button" size="sm" disabled={createFeed.isPending} onClick={handleCreate}>
                <CalendarDays className="size-4" aria-hidden="true" />
                {tr("gaia.calendar.enableFeed")}
              </Button>
            </div>
          )}

          {feedUrl ? (
            <div className="rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-3">
              <p className="mb-1 text-sm font-medium">{tr("gaia.calendar.shownOnce")}</p>
              <p className="mb-2 text-xs text-muted-foreground">
                {tr("gaia.calendar.subscribeHint")}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  readOnly
                  value={feedUrl}
                  aria-label={tr("gaia.calendar.feedUrlLabel")}
                  className="min-w-0 flex-1 font-mono text-xs"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button type="button" size="sm" variant="outline" onClick={() => void copyFeedUrl()}>
                  <Copy className="size-4" aria-hidden="true" />
                  {tr("gaia.calendar.copyUrl")}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
