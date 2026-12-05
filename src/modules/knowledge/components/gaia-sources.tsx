"use client";

/**
 * Gaïa - Module 11 : sources bibliographiques et bibliographie.
 *
 * Sources are managed per user (gaia_sources), cited from notes via
 * citation blocks, and exported as BibTeX. Citation style:
 * author-year (see domain/citations.ts). While the gaia_sources
 * table does not exist yet (operator db push pending), the API
 * returns activated=false and every surface here shows an
 * "à activer" state instead of an error.
 */
import * as React from "react";
import {
  BookMarked,
  BookOpen,
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaSource,
  useDeleteGaiaSource,
  useGaiaSources,
  useUpdateGaiaSource,
  type GaiaBlock,
  type GaiaSourceInput,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import {
  SOURCE_TYPES,
  buildBibliography,
  collectCitedSourceIds,
  formatBibliographyEntry,
  sourcesToBibtex,
  suggestBibtexKey,
  type SourceType,
} from "@/modules/knowledge/domain/citations";
import { downloadText } from "@/modules/editor/domain/editor-helpers";
import type { GaiaSource } from "@/modules/knowledge/types";

function SourceTypeChip({ type }: { type: SourceType }) {
  const t = useTranslations();
  return (
    <span className="inline-flex shrink-0 items-center rounded-sm border border-brand-cyan/30 bg-brand-cyan/10 px-1.5 py-0.5 text-[11px] text-brand-cyan-deep dark:text-brand-cyan">
      {t(`gaia.citations.types.${type}`)}
    </span>
  );
}

// ── Create / edit form ───────────────────────────────────────────────────────

interface SourceFormState {
  type: SourceType;
  title: string;
  authors: string;
  year: string;
  publisher: string;
  containerTitle: string;
  volume: string;
  issue: string;
  pages: string;
  url: string;
  doi: string;
  bibtexKey: string;
}

function formStateOf(source: GaiaSource | null): SourceFormState {
  if (!source) {
    return {
      type: "book",
      title: "",
      authors: "",
      year: "",
      publisher: "",
      containerTitle: "",
      volume: "",
      issue: "",
      pages: "",
      url: "",
      doi: "",
      bibtexKey: "",
    };
  }
  return {
    type: source.type,
    title: source.title,
    authors: source.authors,
    year: source.year === null ? "" : String(source.year),
    publisher: source.publisher ?? "",
    containerTitle: source.containerTitle ?? "",
    volume: source.volume ?? "",
    issue: source.issue ?? "",
    pages: source.pages ?? "",
    url: source.url ?? "",
    doi: source.doi ?? "",
    bibtexKey: source.bibtexKey,
  };
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

export function SourceFormDialog({
  open,
  onOpenChange,
  source,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = create a new source. */
  source: GaiaSource | null;
  onSaved?: (source: GaiaSource) => void;
}) {
  const t = useTranslations();
  const { toast } = useToast();
  const sourcesQuery = useGaiaSources();
  const createSource = useCreateGaiaSource();
  const updateSource = useUpdateGaiaSource();
  const [form, setForm] = React.useState<SourceFormState>(() => formStateOf(source));
  const [formSeed, setFormSeed] = React.useState<string | null>(null);
  const seed = open ? (source?.id ?? "__new__") : null;
  if (seed !== formSeed) {
    setFormSeed(seed);
    if (seed !== null) setForm(formStateOf(source));
  }

  const set = (patch: Partial<SourceFormState>) => setForm((f) => ({ ...f, ...patch }));
  const pending = createSource.isPending || updateSource.isPending;

  const yearValue = form.year.trim() === "" ? null : Number.parseInt(form.year, 10);
  const taken = new Set(
    (sourcesQuery.data?.sources ?? [])
      .filter((s) => s.id !== source?.id)
      .map((s) => s.bibtexKey),
  );
  const suggestedKey = suggestBibtexKey(
    {
      authors: form.authors,
      year: yearValue !== null && Number.isNaN(yearValue) ? null : yearValue,
      title: form.title,
    },
    taken,
  );

  const save = () => {
    if (form.title.trim() === "") {
      toast({ variant: "destructive", title: t("gaia.citations.titleRequired") });
      return;
    }
    if (yearValue !== null && Number.isNaN(yearValue)) {
      toast({ variant: "destructive", title: t("gaia.citations.invalidYear") });
      return;
    }
    const input: GaiaSourceInput = {
      type: form.type,
      title: form.title.trim(),
      authors: form.authors.trim(),
      year: yearValue,
      publisher: form.publisher.trim() || null,
      containerTitle: form.containerTitle.trim() || null,
      volume: form.volume.trim() || null,
      issue: form.issue.trim() || null,
      pages: form.pages.trim() || null,
      url: form.url.trim() || null,
      doi: form.doi.trim() || null,
      bibtexKey: form.bibtexKey.trim() || undefined,
    };
    const mutation = source
      ? updateSource.mutateAsync({ sourceId: source.id, input })
      : createSource.mutateAsync(input);
    void mutation.then(
      (res) => {
        if (!res.activated || !res.source) {
          toast({ variant: "destructive", title: t("gaia.citations.notActivatedToast") });
          return;
        }
        toast({
          title: t(source ? "gaia.citations.updatedToast" : "gaia.citations.createdToast"),
        });
        onOpenChange(false);
        onSaved?.(res.source);
      },
      (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) }),
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto" data-testid="gaia-source-form">
        <DialogHeader>
          <DialogTitle>
            {t(source ? "gaia.citations.editSource" : "gaia.citations.addSource")}
          </DialogTitle>
          <DialogDescription>{t("gaia.citations.formBody")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("gaia.citations.fields.type")}>
              <Select value={form.type} onValueChange={(v) => set({ type: v as SourceType })}>
                <SelectTrigger aria-label={t("gaia.citations.fields.type")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOURCE_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {t(`gaia.citations.types.${type}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("gaia.citations.fields.year")}>
              <Input
                value={form.year}
                onChange={(e) => set({ year: e.target.value })}
                placeholder="2020"
                inputMode="numeric"
                aria-label={t("gaia.citations.fields.year")}
              />
            </Field>
          </div>
          <Field label={t("gaia.citations.fields.title")}>
            <Input
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              aria-label={t("gaia.citations.fields.title")}
            />
          </Field>
          <Field label={t("gaia.citations.fields.authors")}>
            <Input
              value={form.authors}
              onChange={(e) => set({ authors: e.target.value })}
              placeholder={t("gaia.citations.fields.authorsHint")}
              aria-label={t("gaia.citations.fields.authors")}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("gaia.citations.fields.publisher")}>
              <Input
                value={form.publisher}
                onChange={(e) => set({ publisher: e.target.value })}
                aria-label={t("gaia.citations.fields.publisher")}
              />
            </Field>
            <Field label={t("gaia.citations.fields.containerTitle")}>
              <Input
                value={form.containerTitle}
                onChange={(e) => set({ containerTitle: e.target.value })}
                aria-label={t("gaia.citations.fields.containerTitle")}
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label={t("gaia.citations.fields.volume")}>
              <Input
                value={form.volume}
                onChange={(e) => set({ volume: e.target.value })}
                aria-label={t("gaia.citations.fields.volume")}
              />
            </Field>
            <Field label={t("gaia.citations.fields.issue")}>
              <Input
                value={form.issue}
                onChange={(e) => set({ issue: e.target.value })}
                aria-label={t("gaia.citations.fields.issue")}
              />
            </Field>
            <Field label={t("gaia.citations.fields.pages")}>
              <Input
                value={form.pages}
                onChange={(e) => set({ pages: e.target.value })}
                aria-label={t("gaia.citations.fields.pages")}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("gaia.citations.fields.url")}>
              <Input
                value={form.url}
                onChange={(e) => set({ url: e.target.value })}
                placeholder="https://"
                aria-label={t("gaia.citations.fields.url")}
              />
            </Field>
            <Field label={t("gaia.citations.fields.doi")}>
              <Input
                value={form.doi}
                onChange={(e) => set({ doi: e.target.value })}
                placeholder="10.1000/xyz123"
                aria-label={t("gaia.citations.fields.doi")}
              />
            </Field>
          </div>
          <Field label={t("gaia.citations.fields.bibtexKey")}>
            <Input
              value={form.bibtexKey}
              onChange={(e) => set({ bibtexKey: e.target.value })}
              placeholder={suggestedKey}
              aria-label={t("gaia.citations.fields.bibtexKey")}
            />
            <span className="mt-1 block text-[11px] text-muted-foreground">
              {t("gaia.citations.fields.bibtexKeyHint", { key: suggestedKey })}
            </span>
          </Field>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button type="button" onClick={save} disabled={pending}>
            {t("gaia.citations.save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Picker (used by citation blocks) ─────────────────────────────────────────

export function SourcePickerDialog({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (source: GaiaSource) => void;
}) {
  const t = useTranslations();
  const sourcesQuery = useGaiaSources();
  const [query, setQuery] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const data = sourcesQuery.data;
  const sources = data?.sources ?? [];
  const q = query.trim().toLowerCase();
  const filtered =
    q === ""
      ? sources
      : sources.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.authors.toLowerCase().includes(q) ||
            s.bibtexKey.toLowerCase().includes(q),
        );

  const choose = (source: GaiaSource) => {
    onSelect(source);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg" data-testid="gaia-source-picker">
          <DialogHeader>
            <DialogTitle>{t("gaia.citations.pickerTitle")}</DialogTitle>
            <DialogDescription>{t("gaia.citations.pickerBody")}</DialogDescription>
          </DialogHeader>
          {sourcesQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : data && !data.activated ? (
            <div className="rounded-lg border border-dashed px-3 py-6 text-center">
              <p className="text-sm font-medium">{t("gaia.citations.notActivatedTitle")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("gaia.citations.notActivatedBody")}
              </p>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search
                  className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("gaia.citations.pickerSearch")}
                  aria-label={t("gaia.citations.pickerSearch")}
                  className="pl-8"
                />
              </div>
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {filtered.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
                    {t("gaia.citations.pickerEmpty")}
                  </p>
                ) : (
                  filtered.map((source) => (
                    <button
                      key={source.id}
                      type="button"
                      data-testid="gaia-source-option"
                      onClick={() => choose(source)}
                      className="flex w-full items-center gap-2 rounded-md border px-2.5 py-2 text-left hover:bg-muted/50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{source.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {formatBibliographyEntry(source)}
                        </span>
                      </span>
                      <SourceTypeChip type={source.type} />
                    </button>
                  ))
                )}
              </div>
              <div className="flex justify-end pt-1">
                <Button type="button" variant="outline" size="sm" onClick={() => setFormOpen(true)}>
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t("gaia.citations.newSource")}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <SourceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        source={null}
        onSaved={(source) => choose(source)}
      />
    </>
  );
}

// ── Manager section (Memory tab, next to Flashcards) ─────────────────────────

export function SourcesSection() {
  const t = useTranslations();
  const { toast } = useToast();
  const sourcesQuery = useGaiaSources();
  const deleteSource = useDeleteGaiaSource();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<GaiaSource | null>(null);
  const data = sourcesQuery.data;
  const sources = data?.sources ?? [];

  const handleDelete = (source: GaiaSource) => {
    void deleteSource.mutateAsync(source.id).then(
      () => toast({ title: t("gaia.citations.deletedToast") }),
      (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) }),
    );
  };

  const handleDownloadAll = () => {
    downloadText("gaia-sources.bib", `${sourcesToBibtex(sources)}\n`);
  };

  return (
    <section
      data-testid="gaia-sources-section"
      aria-label={t("gaia.citations.title")}
      className="space-y-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <BookMarked className="size-4 text-brand-cyan" aria-hidden="true" />
        <h2 className="text-sm font-semibold">{t("gaia.citations.title")}</h2>
        {data?.activated ? (
          <span className="text-xs text-muted-foreground">
            {t("gaia.citations.count", { count: sources.length })}
          </span>
        ) : null}
        {data?.activated ? (
          <span className="ml-auto flex gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadAll}
              disabled={sources.length === 0}
            >
              <Download className="size-3.5" aria-hidden="true" />
              {t("gaia.citations.downloadAllBibtex")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {t("gaia.citations.addSource")}
            </Button>
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{t("gaia.citations.hint")}</p>

      {sourcesQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : data && !data.activated ? (
        <div className="rounded-lg border border-dashed px-3 py-6 text-center">
          <p className="text-sm font-medium">{t("gaia.citations.notActivatedTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("gaia.citations.notActivatedBody")}
          </p>
        </div>
      ) : sources.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
          {t("gaia.citations.emptyBody")}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {sources.map((source) => (
            <li
              key={source.id}
              data-testid="gaia-source"
              className="flex items-center gap-2 rounded-md border px-2.5 py-2 hover:border-brand-cyan/40"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{source.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {formatBibliographyEntry(source)}
                </span>
                <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
                  {source.bibtexKey}
                </span>
              </span>
              <SourceTypeChip type={source.type} />
              <button
                type="button"
                aria-label={t("gaia.citations.editSource")}
                title={t("gaia.citations.editSource")}
                onClick={() => {
                  setEditing(source);
                  setFormOpen(true);
                }}
                className="min-h-11 min-w-11 shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-brand-cyan"
              >
                <Pencil className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={t("gaia.citations.deleteSource")}
                title={t("gaia.citations.deleteSource")}
                disabled={deleteSource.isPending}
                onClick={() => handleDelete(source)}
                className="min-h-11 min-w-11 shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-loss focus-visible:outline-2 focus-visible:outline-brand-cyan disabled:opacity-50"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <SourceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        source={editing}
      />
    </section>
  );
}

// ── Bibliography panel (editor side panel) ───────────────────────────────────

export function BibliographyPanel({
  blocks,
  onClose,
  t,
}: {
  blocks: GaiaBlock[];
  onClose: () => void;
  t: GaiaT;
}) {
  const tr = useTranslations();
  const { toast } = useToast();
  const sourcesQuery = useGaiaSources();
  const data = sourcesQuery.data;

  const bibliography = React.useMemo(() => {
    const citedIds = collectCitedSourceIds(blocks);
    return buildBibliography(data?.sources ?? [], citedIds);
  }, [blocks, data]);

  const bibtex = sourcesToBibtex(bibliography.entries);

  const copyBibtex = () => {
    void navigator.clipboard.writeText(bibtex).then(
      () => toast({ title: tr("gaia.citations.copiedToast") }),
      (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) }),
    );
  };

  return (
    <aside
      data-testid="gaia-bibliography-panel"
      className="w-72 shrink-0 rounded-xl border bg-card p-3 sm:w-80"
    >
      <div className="flex items-center gap-2">
        <BookOpen className="size-4 text-brand-cyan-deep dark:text-brand-cyan" aria-hidden="true" />
        <h2 className="flex-1 text-sm font-semibold">{t("gaia.citations.bibliographyTitle")}</h2>
        <button
          type="button"
          aria-label={t("common.close")}
          onClick={onClose}
          className="rounded-md p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {sourcesQuery.isLoading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : data && !data.activated ? (
        <div className="mt-3 rounded-lg border border-dashed px-3 py-6 text-center">
          <p className="text-sm font-medium">{t("gaia.citations.notActivatedTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("gaia.citations.notActivatedBody")}
          </p>
        </div>
      ) : bibliography.entries.length === 0 && bibliography.missingIds.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
          {t("gaia.citations.bibliographyEmpty")}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          <ol className="space-y-2">
            {bibliography.entries.map((source) => (
              <li key={source.id} className="rounded-md border px-2.5 py-2">
                <p className="text-xs leading-relaxed">{formatBibliographyEntry(source)}</p>
                <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  {source.bibtexKey}
                </p>
              </li>
            ))}
          </ol>
          {bibliography.missingIds.length > 0 ? (
            <p className="text-xs text-loss">
              {tr("gaia.citations.bibliographyMissing", {
                count: bibliography.missingIds.length,
              })}
            </p>
          ) : null}
          {bibliography.entries.length > 0 ? (
            <div className="flex gap-1.5">
              <Button type="button" variant="outline" size="sm" className="flex-1" onClick={copyBibtex}>
                <Copy className="size-3.5" aria-hidden="true" />
                {t("gaia.citations.copyBibtex")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => downloadText("bibliography.bib", `${bibtex}\n`)}
              >
                <Download className="size-3.5" aria-hidden="true" />
                {t("gaia.citations.downloadBibtex")}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </aside>
  );
}
