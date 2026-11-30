"use client";

/**
 * Gaïa - recherche globale (Module 5, S01/S08/S12).
 *
 * Une seule recherche pour tout l'espace : notes (moteur PostgreSQL paginé
 * du LOT C5, snippets surlignés) et fichiers (nom + texte extrait, F12).
 * Les résultats de notes sont paginés (« charger plus ») ; les fichiers
 * renvoient vers l'onglet Files.
 */
import * as React from "react";
import { BookmarkPlus, FileText, History, Loader2, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  useCreateGaiaCollection,
  useGaiaFiles,
  useGaiaFolders,
  useGaiaSearch,
  useGaiaTags,
  type GaiaCollectionCriteria,
  type GaiaTab,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import { FileKindIcon } from "@/modules/files/components/gaia-files";
import { formatFileSize } from "@/modules/files/domain/files";
import { parseSearchQuery } from "@/modules/notes/domain/search-query";
import {
  clearSearchHistory,
  loadSearchHistory,
  recordSearch,
  removeSearchFromHistory,
} from "@/modules/notes/domain/search-history";

/** Surligne les occurrences de `query` dans `text` (S08). */
export function HighlightedText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (q === "") return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  let key = 0;
  for (;;) {
    const at = lower.indexOf(needle, from);
    if (at === -1) break;
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <mark key={key++} className="rounded-sm bg-brand-cyan/30 px-0.5 text-inherit">
        {text.slice(at, at + needle.length)}
      </mark>,
    );
    from = at + needle.length;
  }
  if (parts.length === 0) return <>{text}</>;
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}

export function SearchPanel({
  onOpenNote,
  onGoTab,
}: {
  onOpenNote: (id: string) => void;
  onGoTab: (tab: GaiaTab) => void;
}) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const [q, setQ] = React.useState("");
  const [debouncedQ, setDebouncedQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [folderFilter, setFolderFilter] = React.useState("");
  const [tagFilter, setTagFilter] = React.useState("");
  const [favoriteOnly, setFavoriteOnly] = React.useState(false);
  const [afterDate, setAfterDate] = React.useState("");
  const [beforeDate, setBeforeDate] = React.useState("");
  const [history, setHistory] = React.useState<string[]>([]);
  const [saveOpen, setSaveOpen] = React.useState(false);
  const [saveName, setSaveName] = React.useState("");
  const { toast } = useToast();
  const createCollection = useCreateGaiaCollection();

  React.useEffect(() => {
    setHistory(loadSearchHistory());
  }, []);

  React.useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedQ(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [q]);

  // Historique (S06) : on enregistre la requête stabilisée.
  React.useEffect(() => {
    if (debouncedQ.trim() !== "") {
      setHistory(recordSearch(debouncedQ));
    }
  }, [debouncedQ]);

  const foldersQuery = useGaiaFolders();
  const tagsQuery = useGaiaTags();
  const folders = foldersQuery.data?.folders ?? [];
  const tags = tagsQuery.data?.tags ?? [];

  // Filtres avancés (S03) traduits en opérateurs (S04) ajoutés à la requête.
  const operatorSuffix = [
    folderFilter ? `folder:"${folderFilter}"` : "",
    tagFilter ? `tag:"${tagFilter}"` : "",
    favoriteOnly ? "is:favorite" : "",
    afterDate ? `after:${afterDate}` : "",
    beforeDate ? `before:${beforeDate}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const effectiveQuery = [debouncedQ.trim(), operatorSuffix].filter(Boolean).join(" ");
  const highlightQuery = parseSearchQuery(effectiveQuery).text;

  const searchQuery = useGaiaSearch(effectiveQuery, page);
  const filesQuery = useGaiaFiles({ q: highlightQuery });
  const results = searchQuery.data?.results ?? [];
  const total = searchQuery.data?.total ?? 0;
  const pageSize = searchQuery.data?.pageSize ?? 30;
  const files = (filesQuery.data?.files ?? []).slice(0, 8);
  const searching = effectiveQuery.trim() !== "";

  return (
    <div data-testid="gaia-search-panel" className="space-y-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tr("gaia.search.placeholder")}
          aria-label={tr("gaia.search.placeholder")}
          data-testid="gaia-global-search-input"
          className="h-11 pl-10 text-base"
          autoFocus
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select value={folderFilter === "" ? "__all__" : folderFilter} onValueChange={(v) => setFolderFilter(v === "__all__" ? "" : v)}>
          <SelectTrigger className="text-xs" aria-label={tr("gaia.search.filterFolder")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{tr("gaia.files.allFolders")}</SelectItem>
            {folders.map((f) => (
              <SelectItem key={f.id} value={f.name}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={tagFilter === "" ? "__all__" : tagFilter} onValueChange={(v) => setTagFilter(v === "__all__" ? "" : v)}>
          <SelectTrigger className="text-xs" aria-label={tr("gaia.search.filterTag")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">{tr("gaia.search.allTags")}</SelectItem>
            {tags.map((tag) => (
              <SelectItem key={tag.id} value={tag.name}>
                {tag.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <label className="flex h-9 items-center gap-1.5 rounded-md border bg-card px-2 text-xs">
          <input
            type="checkbox"
            checked={favoriteOnly}
            onChange={(e) => setFavoriteOnly(e.target.checked)}
            className="size-3.5 accent-brand-coral"
          />
          {tr("gaia.search.favoritesOnly")}
        </label>
        <label className="flex h-9 items-center gap-1.5 rounded-md border bg-card px-2 text-xs text-muted-foreground">
          {tr("gaia.search.after")}
          <input
            type="date"
            value={afterDate}
            onChange={(e) => setAfterDate(e.target.value)}
            aria-label={tr("gaia.search.after")}
            className="bg-transparent text-xs text-foreground outline-none"
          />
        </label>
        <label className="flex h-9 items-center gap-1.5 rounded-md border bg-card px-2 text-xs text-muted-foreground">
          {tr("gaia.search.before")}
          <input
            type="date"
            value={beforeDate}
            onChange={(e) => setBeforeDate(e.target.value)}
            aria-label={tr("gaia.search.before")}
            className="bg-transparent text-xs text-foreground outline-none"
          />
        </label>
        <p className="w-full text-[11px] text-muted-foreground">{tr("gaia.search.operatorsHint")}</p>
        {searching ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSaveName(effectiveQuery);
              setSaveOpen(true);
            }}
          >
            <BookmarkPlus className="size-4" aria-hidden="true" /> {tr("gaia.search.saveSearch")}
          </Button>
        ) : null}
      </div>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("gaia.search.saveSearchTitle")}</DialogTitle>
            <DialogDescription>{tr("gaia.search.saveSearchBody")}</DialogDescription>
          </DialogHeader>
          <Input
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder={tr("gaia.search.saveSearchName")}
            aria-label={tr("gaia.search.saveSearchName")}
          />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setSaveOpen(false)}>
              {tr("common.cancel")}
            </Button>
            <Button
              type="button"
              disabled={saveName.trim() === "" || createCollection.isPending}
              onClick={() => {
                const parsed = parseSearchQuery(effectiveQuery);
                const criteria: GaiaCollectionCriteria = {};
                if (parsed.text) criteria.q = parsed.text;
                if (parsed.favorite) criteria.favorite = true;
                if (parsed.mastery) criteria.mastery = parsed.mastery;
                const tagIds = parsed.tags
                  .map((name) => tags.find((tag) => tag.name.toLowerCase() === name)?.id)
                  .filter((id): id is string => Boolean(id));
                if (tagIds.length > 0) criteria.tagIds = tagIds;
                const folder = parsed.folders
                  .map((name) => folders.find((f) => f.name.toLowerCase() === name))
                  .find(Boolean);
                if (folder) criteria.folderId = folder.id;
                void createCollection
                  .mutateAsync({ name: saveName.trim(), criteria })
                  .then(
                    () => {
                      setSaveOpen(false);
                      toast({ title: tr("gaia.search.savedSearch") });
                    },
                    (err: unknown) =>
                      toast({ variant: "destructive", title: gaiaErrorMessage(err) }),
                  );
              }}
            >
              {tr("gaia.files.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {!searching ? (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
            <Search className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">{tr("gaia.search.emptyTitle")}</p>
            <p className="max-w-sm text-xs text-muted-foreground">{tr("gaia.search.emptyBody")}</p>
          </div>
          {history.length > 0 ? (
            <section className="rounded-xl border bg-card p-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <History className="size-4 text-brand-cyan-deep dark:text-brand-cyan" aria-hidden="true" />
                {tr("gaia.search.recentSearches")}
                <button
                  type="button"
                  onClick={() => setHistory(clearSearchHistory())}
                  className="ml-auto text-xs font-normal text-muted-foreground hover:text-foreground"
                >
                  {tr("gaia.search.clearHistory")}
                </button>
              </h2>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {history.map((entry) => (
                  <span
                    key={entry}
                    className="inline-flex items-center gap-1 rounded-full border bg-muted/50 py-1 pl-3 pr-1.5 text-xs"
                  >
                    <button type="button" onClick={() => setQ(entry)} className="max-w-56 truncate">
                      {entry}
                    </button>
                    <button
                      type="button"
                      aria-label={tr("gaia.search.removeFromHistory")}
                      onClick={() => setHistory(removeSearchFromHistory(entry))}
                      className="rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : searchQuery.isLoading ? (
        <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {tr("gaia.search.loading")}
        </p>
      ) : (
        <div className="space-y-4">
          <section className="rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <FileText className="size-4 text-brand-cyan-deep dark:text-brand-cyan" aria-hidden="true" />
              {tr("gaia.search.notesSection")}
              <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
                {tr("gaia.search.resultCount").replace("{count}", String(total))}
              </span>
            </h2>
            {results.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">{tr("gaia.search.noResults")}</p>
            ) : (
              <ul className="mt-2 divide-y">
                {results.map((note) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => onOpenNote(note.id)}
                      className="flex w-full items-start gap-3 rounded-md px-2 py-2.5 text-left hover:bg-muted/50"
                    >
                      <span className="text-base leading-none" aria-hidden="true">
                        {note.icon ?? "📄"}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          <HighlightedText
                            text={note.title === "" ? tr("gaia.shared.untitledNote") : note.title}
                            query={highlightQuery}
                          />
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          <HighlightedText text={note.snippet} query={highlightQuery} />
                        </span>
                        <span className="mt-1 block text-[11px] text-muted-foreground">
                          {note.folderName ? `${note.folderName} · ` : ""}
                          {note.tagNames.length > 0 ? `${note.tagNames.join(", ")} · ` : ""}
                          {gaiaRelativeTime(note.updatedAt, tr)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {total > page * pageSize ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                disabled={searchQuery.isFetching}
                onClick={() => setPage((p) => p + 1)}
              >
                {tr("gaia.search.loadMore")}
              </Button>
            ) : null}
          </section>

          <section className="rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Search className="size-4 text-brand-cyan-deep dark:text-brand-cyan" aria-hidden="true" />
              {tr("gaia.search.filesSection")}
              <span className="font-mono text-xs font-normal text-muted-foreground tabular-nums">
                {tr("gaia.search.resultCount").replace("{count}", String(filesQuery.data?.total ?? 0))}
              </span>
            </h2>
            {files.length === 0 ? (
              <p className="mt-3 text-xs text-muted-foreground">{tr("gaia.search.noResults")}</p>
            ) : (
              <ul className="mt-2 divide-y">
                {files.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => onGoTab("files")}
                      className="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-left hover:bg-muted/50"
                    >
                      <FileKindIcon kind={f.kind} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          <HighlightedText text={f.name} query={highlightQuery} />
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {formatFileSize(f.size)}
                          {f.folderName ? ` · ${f.folderName}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
