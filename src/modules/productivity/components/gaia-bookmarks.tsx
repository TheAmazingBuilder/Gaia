"use client";
import { FeedsSection } from "@/modules/productivity/components/gaia-feeds";

/**
 * Gaïa - signets et liste de lectures (Module 6, P12/P13).
 *
 * Deux files : « à lire » (lectures avec statut lu/non lu) et signets
 * généraux. Ajout rapide par URL.
 */
import * as React from "react";
import { BookOpen, Bookmark, Check, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  gaiaRelativeTime,
  useCreateGaiaBookmark,
  useDeleteGaiaBookmark,
  useGaiaBookmarks,
  useUpdateGaiaBookmark,
  type GaiaBookmark,
  type GaiaT,
  GaiaEmptyState,
} from "@/modules/editor/components/gaia-shared";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function BookmarksPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const bookmarksQuery = useGaiaBookmarks();
  const createBookmark = useCreateGaiaBookmark();
  const updateBookmark = useUpdateGaiaBookmark();
  const deleteBookmark = useDeleteGaiaBookmark();
  const [url, setUrl] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [kind, setKind] = React.useState("reading");
  const bookmarks = bookmarksQuery.data?.bookmarks ?? [];
  const onError = (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) });

  const submitCreate = () => {
    if (url.trim() === "") return;
    void createBookmark
      .mutateAsync({ url: url.trim(), title: title.trim(), kind })
      .then(() => {
        setUrl("");
        setTitle("");
      }, onError);
  };

  const row = (bookmark: GaiaBookmark) => (
    <div key={bookmark.id} className="flex items-start gap-2.5 rounded-lg border bg-card p-3">
      <span className="mt-0.5 text-muted-foreground" aria-hidden="true">
        {bookmark.kind === "reading" ? <BookOpen className="size-4" /> : <Bookmark className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <a
          href={bookmark.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex max-w-full items-center gap-1 text-sm font-medium hover:underline"
        >
          <span className="truncate">{bookmark.title === "" ? bookmark.url : bookmark.title}</span>
          <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
        </a>
        <p className="text-xs text-muted-foreground">
          {hostOf(bookmark.url)} · {gaiaRelativeTime(bookmark.createdAt, tr)}
          {bookmark.readAt ? ` · ${tr("gaia.bookmarks.read")}` : ""}
        </p>
        {bookmark.description ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{bookmark.description}</p>
        ) : null}
      </div>
      {bookmark.kind === "reading" ? (
        <Button
          type="button"
          size="sm"
          variant={bookmark.readAt ? "default" : "outline"}
          onClick={() =>
            void updateBookmark
              .mutateAsync({ bookmarkId: bookmark.id, read: !bookmark.readAt })
              .catch(onError)
          }
        >
          <Check className="size-4" aria-hidden="true" />
          {bookmark.readAt ? tr("gaia.bookmarks.markUnread") : tr("gaia.bookmarks.markRead")}
        </Button>
      ) : null}
      <button
        type="button"
        aria-label={tr("gaia.bookmarks.delete")}
        onClick={() => void deleteBookmark.mutateAsync(bookmark.id).catch(onError)}
        className="rounded-md p-1 text-muted-foreground hover:text-destructive"
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
    </div>
  );

  const reading = bookmarks.filter((b) => b.kind === "reading");
  const saved = bookmarks.filter((b) => b.kind !== "reading");

  return (
    <div data-testid="gaia-bookmarks-panel" className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
        <div className="min-w-56 flex-1">
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
            }}
            placeholder="https://…"
            aria-label={tr("gaia.bookmarks.url")}
            type="url"
          />
        </div>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={tr("gaia.bookmarks.title")}
          aria-label={tr("gaia.bookmarks.title")}
          className="w-48"
        />
        <Select value={kind} onValueChange={(v) => setKind(v)}>
          <SelectTrigger className="text-xs" aria-label={tr("gaia.bookmarks.kind")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="reading">{tr("gaia.bookmarks.kindReading")}</SelectItem>
            <SelectItem value="bookmark">{tr("gaia.bookmarks.kindBookmark")}</SelectItem>
          </SelectContent>
        </Select>
        <Button type="button" size="sm" onClick={submitCreate} disabled={url.trim() === ""}>
          <Plus className="size-4" aria-hidden="true" /> {tr("gaia.bookmarks.add")}
        </Button>
      </div>

      {bookmarksQuery.isLoading ? (
        <p className="py-8 text-sm text-muted-foreground">{tr("gaia.bookmarks.loading")}</p>
      ) : bookmarks.length === 0 ? (
        <GaiaEmptyState
          icon={<Bookmark className="size-8" aria-hidden="true" />}
          title={tr("gaia.bookmarks.emptyTitle")}
          body={tr("gaia.bookmarks.emptyBody")}
        />
      ) : (
        <div className="space-y-4">
          {reading.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tr("gaia.bookmarks.readingList")} · {reading.filter((b) => !b.readAt).length}{" "}
                {tr("gaia.bookmarks.toRead")}
              </h3>
              <div className="space-y-2">{reading.map(row)}</div>
            </section>
          ) : null}
          {saved.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tr("gaia.bookmarks.savedLinks")} · {saved.length}
              </h3>
              <div className="space-y-2">{saved.map(row)}</div>
            </section>
          ) : null}
        </div>
      )}
          <FeedsSection />
    </div>
  );
}
