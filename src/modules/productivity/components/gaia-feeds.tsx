"use client";

/**
 * Gaïa - lecteur RSS (Module 8, I18), intégré à la vue Lectures :
 * suivre des flux, rafraîchir, lire/marquer les articles.
 */
import * as React from "react";
import { Check, ExternalLink, Plus, RefreshCw, Rss, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useFollowGaiaFeed,
  useGaiaFeeds,
  useMarkGaiaFeedItemRead,
  useRefreshGaiaFeed,
  useUnfollowGaiaFeed,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

export function FeedsSection() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const feedsQuery = useGaiaFeeds();
  const follow = useFollowGaiaFeed();
  const refresh = useRefreshGaiaFeed();
  const unfollow = useUnfollowGaiaFeed();
  const markRead = useMarkGaiaFeedItemRead();
  const [url, setUrl] = React.useState("");
  const feeds = feedsQuery.data?.feeds ?? [];
  const items = feedsQuery.data?.items ?? [];

  return (
    <section className="mt-8">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Rss className="size-4" /> {tr("gaia.feeds.title")}
      </h3>
      <p className="mb-3 text-xs text-muted-foreground">{tr("gaia.feeds.hint")}</p>
      <div className="mb-3 flex gap-2">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder={tr("gaia.feeds.urlPlaceholder")}
          className="max-w-md"
        />
        <Button
          size="sm"
          disabled={follow.isPending || url.trim() === ""}
          onClick={async () => {
            await follow.mutateAsync(url.trim());
            setUrl("");
          }}
        >
          <Plus className="mr-1 size-3.5" /> {tr("gaia.feeds.follow")}
        </Button>
      </div>

      {feeds.length > 0 ? (
        <ul className="mb-4 flex flex-wrap gap-2">
          {feeds.map((feed) => (
            <li key={feed.id} className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs">
              <span className="max-w-48 truncate">{feed.title || feed.url}</span>
              <button
                type="button"
                aria-label={tr("gaia.feeds.refresh")}
                disabled={refresh.isPending}
                onClick={() => refresh.mutate(feed.id)}
                className="text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className="size-3" />
              </button>
              <button
                type="button"
                aria-label={tr("gaia.feeds.unfollow")}
                disabled={unfollow.isPending}
                onClick={() => unfollow.mutate(feed.id)}
                className="text-muted-foreground hover:text-foreground"
              >
                <Trash2 className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{tr("gaia.feeds.empty")}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className={`rounded-lg border px-3 py-2 ${item.readAt ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-sm font-medium hover:underline"
                  >
                    <span className="truncate">{item.title || item.link}</span>
                    <ExternalLink className="size-3 shrink-0" />
                  </a>
                  <p className="text-xs text-muted-foreground">
                    {item.feed.title || item.feed.url}
                    {item.publishedAt ? ` · ${new Date(item.publishedAt).toLocaleDateString()}` : ""}
                  </p>
                  {item.summary ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.summary}</p>
                  ) : null}
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={markRead.isPending}
                  onClick={() => markRead.mutate({ itemId: item.id, read: !item.readAt })}
                >
                  <Check className="size-3.5" /> {item.readAt ? tr("gaia.feeds.markUnread") : tr("gaia.feeds.markRead")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
