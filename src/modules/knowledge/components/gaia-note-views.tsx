"use client";

/**
 * Gaïa - Module 11 : vues base de données sur les notes (sans IA).
 *
 * Saved views (table / board / gallery) over the existing note
 * property system (K13). Definitions are evaluated server-side by
 * the pure domain query (GET /api/v1/gaia/note-views/[id]); this
 * panel only displays and edits definitions. Moving a card on the
 * board updates the grouping property through the existing note
 * PATCH (useUpdateGaiaNote) - no parallel write path. While the
 * gaia_note_views table does not exist yet (operator db push
 * pending), the API returns activated=false and this panel shows
 * an "à activer" state instead of an error.
 */
import * as React from "react";
import {
  Check,
  Columns3,
  LayoutGrid,
  Pencil,
  Plus,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  GAIA_COVER_GRADIENTS,
  gaiaErrorMessage,
  parseGaiaCover,
  useCreateGaiaNoteView,
  useDeleteGaiaNoteView,
  useGaiaNoteViewData,
  useGaiaNoteViews,
  useUpdateGaiaNote,
  useUpdateGaiaNoteView,
  type GaiaNoteProperty,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import {
  DEFAULT_VIEW_DEFINITION,
  NOTE_VIEW_LAYOUTS,
  VALUELESS_OPERATORS,
  VIEW_FILTER_OPERATORS,
  propertyOf,
  withPropertyValue,
  type NoteViewDefinition,
  type NoteViewFilter,
  type NoteViewLayout,
  type ViewFilterOperator,
  type ViewNoteProperty,
} from "@/modules/knowledge/domain/note-views";
import type {
  GaiaNoteView,
  GaiaNoteViewDataResponse,
  GaiaViewPropertyCatalogEntry,
} from "@/modules/knowledge/types";

/** Note row as returned by the note-views API (server DTO shape). */
type ViewRow = GaiaNoteViewDataResponse["notes"][number];

const LAYOUT_ICONS: Record<NoteViewLayout, typeof Table2> = {
  table: Table2,
  board: Columns3,
  gallery: LayoutGrid,
};

function noteTitle(note: ViewRow, t: GaiaT): string {
  return note.title === "" ? t("gaia.shared.untitledNote") : note.title;
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA");
}

/** Display of one property value, by property type. */
function PropertyValue({ property }: { property: ViewNoteProperty | undefined }) {
  if (!property || property.value.trim() === "") {
    return <span className="text-muted-foreground">-</span>;
  }
  if (property.type === "checkbox") {
    return property.value === "true" ? (
      <Check className="size-4 text-brand-cyan" aria-hidden="true" />
    ) : (
      <span className="text-muted-foreground">-</span>
    );
  }
  if (property.type === "select") {
    return (
      <span className="inline-flex max-w-full items-center truncate rounded-full border bg-muted px-2 py-0.5 text-xs">
        {property.value}
      </span>
    );
  }
  return <span className="truncate">{property.value}</span>;
}

function NoteCover({ note }: { note: ViewRow }) {
  const cover = parseGaiaCover(note.cover);
  if (!cover) return null;
  const gradient = GAIA_COVER_GRADIENTS.find((g) => g.id === cover.value);
  return cover.kind === "image" ? (
    <img src={cover.value} alt="" className="-m-4 mb-3 h-20 w-[calc(100%+2rem)] object-cover" />
  ) : (
    <div
      className="-m-4 mb-3 h-20 w-[calc(100%+2rem)]"
      style={{ background: gradient?.css ?? GAIA_COVER_GRADIENTS[0].css }}
    />
  );
}

// ── Table layout ────────────────────────────────────────────────────────────

function TableLayout({
  notes,
  visibleProperties,
  onOpenNote,
  t,
}: {
  notes: ViewRow[];
  visibleProperties: string[];
  onOpenNote: (noteId: string) => void;
  t: GaiaT;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th className="px-3 py-2 font-semibold">{t("gaia.noteViews.columnTitle")}</th>
            {visibleProperties.map((key) => (
              <th key={key} className="px-3 py-2 font-semibold">
                {key}
              </th>
            ))}
            <th className="px-3 py-2 font-semibold">{t("gaia.noteViews.columnUpdated")}</th>
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => (
            <tr
              key={note.id}
              onClick={() => onOpenNote(note.id)}
              className="cursor-pointer border-b last:border-0 hover:bg-muted/30"
            >
              <td className="max-w-64 px-3 py-2">
                <span className="flex items-center gap-2">
                  <span aria-hidden="true">{note.icon ?? "📝"}</span>
                  <span className="truncate font-medium">{noteTitle(note, t)}</span>
                </span>
              </td>
              {visibleProperties.map((key) => (
                <td key={key} className="max-w-48 px-3 py-2">
                  <PropertyValue property={propertyOf(note, key)} />
                </td>
              ))}
              <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
                {shortDate(note.updatedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Board layout ────────────────────────────────────────────────────────────

function BoardLayout({
  notes,
  groups,
  groupBy,
  catalog,
  onOpenNote,
  onMove,
  t,
}: {
  notes: ViewRow[];
  groups: Array<{ value: string | null; noteIds: string[] }>;
  groupBy: string | null;
  catalog: GaiaViewPropertyCatalogEntry[];
  onOpenNote: (noteId: string) => void;
  onMove: (note: ViewRow, targetValue: string | null) => void;
  t: GaiaT;
}) {
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const byId = new Map(notes.map((n) => [n.id, n]));
  const catalogEntry = groupBy
    ? catalog.find((c) => c.key.toLowerCase() === groupBy.toLowerCase())
    : undefined;
  const otherKeys = catalog
    .map((c) => c.key)
    .filter((k) => groupBy === null || k.toLowerCase() !== groupBy.toLowerCase())
    .slice(0, 3);

  if (groupBy === null) {
    return (
      <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
        {t("gaia.noteViews.boardNoGroupBy")}
      </p>
    );
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {groups.map((group) => (
        <section
          key={group.value ?? "__none__"}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const note = draggedId ? byId.get(draggedId) : undefined;
            if (note) onMove(note, group.value);
            setDraggedId(null);
          }}
          className="min-h-40 w-64 shrink-0 space-y-2 rounded-xl border bg-muted/30 p-2"
        >
          <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {group.value ?? t("gaia.noteViews.noGroupValue")} · {group.noteIds.length}
          </h3>
          {group.noteIds.length === 0 ? (
            <p className="px-1 py-3 text-center text-xs text-muted-foreground">
              {t("gaia.noteViews.dropHint")}
            </p>
          ) : (
            group.noteIds.map((id) => {
              const note = byId.get(id);
              if (!note) return null;
              return (
                <div
                  key={note.id}
                  draggable
                  role="button"
                  tabIndex={0}
                  aria-label={`${t("gaia.shared.openNote")} ${noteTitle(note, t)}`}
                  onDragStart={() => setDraggedId(note.id)}
                  onDragEnd={() => setDraggedId(null)}
                  onClick={() => onOpenNote(note.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onOpenNote(note.id);
                  }}
                  className="cursor-grab rounded-lg border bg-card p-3 hover:border-brand-cyan/40 active:cursor-grabbing"
                >
                  <div className="flex items-start gap-2">
                    <span aria-hidden="true">{note.icon ?? "📝"}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {noteTitle(note, t)}
                    </span>
                  </div>
                  {otherKeys.length > 0 ? (
                    <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {otherKeys.map((key) => {
                        const property = propertyOf(note, key);
                        if (!property || property.value.trim() === "") return null;
                        return (
                          <div key={key} className="flex items-center gap-1.5">
                            <span className="shrink-0 font-medium">{key}:</span>
                            <PropertyValue property={property} />
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                  {catalogEntry?.type === "select" ? null : (
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {shortDate(note.updatedAt)}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </section>
      ))}
    </div>
  );
}

// ── Gallery layout ──────────────────────────────────────────────────────────

function GalleryLayout({
  notes,
  visibleProperties,
  onOpenNote,
  t,
}: {
  notes: ViewRow[];
  visibleProperties: string[];
  onOpenNote: (noteId: string) => void;
  t: GaiaT;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {notes.map((note) => (
        <div
          key={note.id}
          role="button"
          tabIndex={0}
          aria-label={`${t("gaia.shared.openNote")} ${noteTitle(note, t)}`}
          onClick={() => onOpenNote(note.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onOpenNote(note.id);
          }}
          className="cursor-pointer overflow-hidden rounded-lg border bg-card p-4 hover:border-brand-cyan/40 hover:bg-muted/30"
        >
          <NoteCover note={note} />
          <div className="flex items-start gap-2">
            <span className="text-lg leading-none" aria-hidden="true">
              {note.icon ?? "📝"}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
              {noteTitle(note, t)}
            </span>
          </div>
          {note.excerpt !== "" ? (
            <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{note.excerpt}</p>
          ) : null}
          {visibleProperties.length > 0 ? (
            <div className="mt-3 space-y-1 text-xs">
              {visibleProperties.map((key) => {
                const property = propertyOf(note, key);
                if (!property || property.value.trim() === "") return null;
                return (
                  <div key={key} className="flex items-center gap-1.5">
                    <span className="shrink-0 font-medium text-muted-foreground">{key}:</span>
                    <PropertyValue property={property} />
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

// ── View editor ─────────────────────────────────────────────────────────────

type FolderOption = { id: string; name: string; parentId: string | null };
type TagOption = { id: string; name: string; parentId: string | null };

/** Folders flattened with depth for the scope picker. */
function flattenFolders(folders: FolderOption[]): Array<FolderOption & { depth: number }> {
  const out: Array<FolderOption & { depth: number }> = [];
  const walk = (parentId: string | null, depth: number, seen: Set<string>) => {
    for (const folder of folders.filter((f) => f.parentId === parentId)) {
      if (seen.has(folder.id)) continue;
      seen.add(folder.id);
      out.push({ ...folder, depth });
      walk(folder.id, depth + 1, seen);
    }
  };
  walk(null, 0, new Set());
  // Orphans (parent deleted) still listed at depth 0.
  const listed = new Set(out.map((f) => f.id));
  for (const folder of folders) {
    if (!listed.has(folder.id)) out.push({ ...folder, depth: 0 });
  }
  return out;
}

function ViewEditorForm({
  initialName,
  initialDefinition,
  catalog,
  folders,
  tags,
  onSave,
  onCancel,
  saving,
  t,
}: {
  initialName: string;
  initialDefinition: NoteViewDefinition;
  catalog: GaiaViewPropertyCatalogEntry[];
  folders: FolderOption[];
  tags: TagOption[];
  onSave: (name: string, definition: NoteViewDefinition) => void;
  onCancel: () => void;
  saving: boolean;
  t: GaiaT;
}) {
  const [name, setName] = React.useState(initialName);
  const [def, setDef] = React.useState<NoteViewDefinition>(initialDefinition);
  const catalogKeys = catalog.map((c) => c.key);
  const flatFolders = React.useMemo(() => flattenFolders(folders), [folders]);

  const patch = (partial: Partial<NoteViewDefinition>) =>
    setDef((prev) => ({ ...prev, ...partial }));

  const updateFilter = (index: number, next: NoteViewFilter) =>
    patch({ filters: def.filters.map((f, i) => (i === index ? next : f)) });

  const toggleTag = (tagId: string) =>
    patch({
      tagIds: def.tagIds.includes(tagId)
        ? def.tagIds.filter((id) => id !== tagId)
        : [...def.tagIds, tagId],
    });

  // Visible properties: [] means "all". The checkbox list materializes
  // the full list on first toggle so unchecking one key works.
  const visibleChecked = (key: string) =>
    def.visibleProperties.length === 0 ||
    def.visibleProperties.some((k) => k.toLowerCase() === key.toLowerCase());
  const toggleVisible = (key: string) => {
    const current =
      def.visibleProperties.length === 0 ? [...catalogKeys] : [...def.visibleProperties];
    const next = current.some((k) => k.toLowerCase() === key.toLowerCase())
      ? current.filter((k) => k.toLowerCase() !== key.toLowerCase())
      : [...current, key];
    patch({ visibleProperties: next.length === catalogKeys.length ? [] : next });
  };

  const sortOptions = [
    { value: "title", label: t("gaia.noteViews.sortTitle") },
    { value: "createdAt", label: t("gaia.noteViews.sortCreatedAt") },
    { value: "updatedAt", label: t("gaia.noteViews.sortUpdatedAt") },
    ...catalogKeys.map((key) => ({ value: key, label: key })),
  ];

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("gaia.noteViews.nameLabel")}
        </label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("gaia.noteViews.namePlaceholder")}
          aria-label={t("gaia.noteViews.nameLabel")}
          className="h-9"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.noteViews.layoutLabel")}
          </label>
          <Select
            value={def.layout}
            onValueChange={(v) => patch({ layout: v as NoteViewLayout })}
          >
            <SelectTrigger className="h-9 w-full" aria-label={t("gaia.noteViews.layoutLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NOTE_VIEW_LAYOUTS.map((layout) => (
                <SelectItem key={layout} value={layout}>
                  {t(`gaia.noteViews.layouts.${layout}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.noteViews.folderLabel")}
          </label>
          <Select
            value={def.folderId ?? "__all__"}
            onValueChange={(v) => patch({ folderId: v === "__all__" ? null : v })}
          >
            <SelectTrigger className="h-9 w-full" aria-label={t("gaia.noteViews.folderLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">{t("gaia.noteViews.folderAll")}</SelectItem>
              {flatFolders.map((folder) => (
                <SelectItem key={folder.id} value={folder.id}>
                  {`${"  ".repeat(folder.depth)}${folder.name}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {tags.length > 0 ? (
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.noteViews.tagsLabel")}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <Button
                key={tag.id}
                type="button"
                size="sm"
                variant={def.tagIds.includes(tag.id) ? "default" : "outline"}
                aria-pressed={def.tagIds.includes(tag.id)}
                onClick={() => toggleTag(tag.id)}
              >
                {tag.name}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("gaia.noteViews.filtersLabel")}
        </label>
        {def.filters.map((filter, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <Select
              value={catalogKeys.includes(filter.key) ? filter.key : ""}
              onValueChange={(v) => updateFilter(i, { ...filter, key: v })}
            >
              <SelectTrigger
                className="h-9 min-w-32 flex-1"
                aria-label={t("gaia.noteViews.filterKeyLabel")}
              >
                <SelectValue placeholder={t("gaia.noteViews.filterKeyLabel")} />
              </SelectTrigger>
              <SelectContent>
                {catalogKeys.map((key) => (
                  <SelectItem key={key} value={key}>
                    {key}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filter.operator}
              onValueChange={(v) =>
                updateFilter(i, { ...filter, operator: v as ViewFilterOperator })
              }
            >
              <SelectTrigger
                className="h-9 min-w-32 flex-1"
                aria-label={t("gaia.noteViews.filterOperatorLabel")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VIEW_FILTER_OPERATORS.map((op) => (
                  <SelectItem key={op} value={op}>
                    {t(`gaia.noteViews.operators.${op}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {VALUELESS_OPERATORS.includes(filter.operator) ? null : (
              <Input
                value={filter.value}
                onChange={(e) => updateFilter(i, { ...filter, value: e.target.value })}
                placeholder={t("gaia.noteViews.filterValuePlaceholder")}
                aria-label={t("gaia.noteViews.filterValueLabel")}
                className="h-9 min-w-28 flex-1"
              />
            )}
            <button
              type="button"
              aria-label={t("gaia.noteViews.removeFilter")}
              onClick={() => patch({ filters: def.filters.filter((_, j) => j !== i) })}
              className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-loss"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={catalogKeys.length === 0}
          onClick={() =>
            patch({
              filters: [
                ...def.filters,
                { key: catalogKeys[0] ?? "", operator: "equals", value: "" },
              ],
            })
          }
        >
          <Plus className="size-4" aria-hidden="true" />
          {t("gaia.noteViews.addFilter")}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.noteViews.sortLabel")}
          </label>
          <Select value={def.sortKey} onValueChange={(v) => patch({ sortKey: v })}>
            <SelectTrigger className="h-9 w-full" aria-label={t("gaia.noteViews.sortLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sortOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.noteViews.sortDirectionLabel")}
          </label>
          <Select
            value={def.sortDirection}
            onValueChange={(v) => patch({ sortDirection: v as "asc" | "desc" })}
          >
            <SelectTrigger
              className="h-9 w-full"
              aria-label={t("gaia.noteViews.sortDirectionLabel")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="asc">{t("gaia.noteViews.sortAsc")}</SelectItem>
              <SelectItem value="desc">{t("gaia.noteViews.sortDesc")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {def.layout === "board" ? (
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.noteViews.groupByLabel")}
          </label>
          <Select
            value={def.groupBy ?? "__none__"}
            onValueChange={(v) => patch({ groupBy: v === "__none__" ? null : v })}
          >
            <SelectTrigger className="h-9 w-full" aria-label={t("gaia.noteViews.groupByLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">{t("gaia.noteViews.groupByNone")}</SelectItem>
              {catalogKeys.map((key) => (
                <SelectItem key={key} value={key}>
                  {key}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {def.layout !== "board" && catalogKeys.length > 0 ? (
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.noteViews.visibleLabel")}
          </label>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {catalogKeys.map((key) => (
              <label key={key} className="inline-flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={visibleChecked(key)}
                  onCheckedChange={() => toggleVisible(key)}
                  aria-label={key}
                />
                {key}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("gaia.noteViews.visibleHint")}</p>
        </div>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("gaia.noteViews.cancel")}
        </Button>
        <Button
          type="button"
          disabled={saving || name.trim() === ""}
          onClick={() => onSave(name.trim(), def)}
        >
          {t("gaia.noteViews.save")}
        </Button>
      </div>
    </div>
  );
}

// ── Panel ───────────────────────────────────────────────────────────────────

export function NoteViewsPanel({
  onOpenNote,
}: {
  onOpenNote: (noteId: string) => void;
}) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const viewsQuery = useGaiaNoteViews();
  const createView = useCreateGaiaNoteView();
  const updateView = useUpdateGaiaNoteView();
  const deleteView = useDeleteGaiaNoteView();
  const updateNote = useUpdateGaiaNote();

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [editor, setEditor] = React.useState<
    { mode: "create" } | { mode: "edit"; view: GaiaNoteView } | null
  >(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const data = viewsQuery.data;
  const views = data?.views ?? [];
  const selected = views.find((v) => v.id === selectedId) ?? views[0] ?? null;
  const viewDataQuery = useGaiaNoteViewData(selected?.id ?? null);
  const viewData = viewDataQuery.data;

  const handleSave = (name: string, definition: NoteViewDefinition) => {
    const input = { name, layout: definition.layout, definition };
    const onDone = (ok: boolean) => {
      if (ok) {
        toast({ title: tr(editor?.mode === "edit" ? "gaia.noteViews.updated" : "gaia.noteViews.created") });
        setEditor(null);
      } else {
        toast({ title: tr("gaia.noteViews.notActivatedTitle"), variant: "destructive" });
      }
    };
    if (editor?.mode === "edit") {
      updateView.mutate(
        { viewId: editor.view.id, input },
        {
          onSuccess: (res) => onDone(res.activated && res.view !== null),
          onError: (error) =>
            toast({ title: gaiaErrorMessage(error), variant: "destructive" }),
        },
      );
    } else {
      createView.mutate(input, {
        onSuccess: (res) => {
          if (res.view) setSelectedId(res.view.id);
          onDone(res.activated && res.view !== null);
        },
        onError: (error) =>
          toast({ title: gaiaErrorMessage(error), variant: "destructive" }),
      });
    }
  };

  const handleDelete = () => {
    if (!selected) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    deleteView.mutate(selected.id, {
      onSuccess: () => {
        toast({ title: tr("gaia.noteViews.deleted") });
        setSelectedId(null);
        setConfirmDelete(false);
      },
      onError: (error) =>
        toast({ title: gaiaErrorMessage(error), variant: "destructive" }),
    });
  };

  const handleMove = (note: ViewRow, targetValue: string | null) => {
    const groupBy = selected?.definition.groupBy;
    if (!groupBy || !viewData) return;
    const current = propertyOf(note, groupBy);
    const currentValue =
      current && current.value.trim() !== "" ? current.value : null;
    if (currentValue === targetValue) return;
    const catalogEntry = viewData.catalog.find(
      (c) => c.key.toLowerCase() === groupBy.toLowerCase(),
    );
    const next = withPropertyValue(
      note.properties as ViewNoteProperty[],
      groupBy,
      targetValue,
      { type: catalogEntry?.type ?? "text", options: catalogEntry?.options },
    );
    updateNote.mutate(
      { noteId: note.id, patch: { properties: next as GaiaNoteProperty[] } },
      {
        onSuccess: () => toast({ title: tr("gaia.noteViews.moved") }),
        onError: (error) =>
          toast({ title: gaiaErrorMessage(error), variant: "destructive" }),
      },
    );
  };

  return (
    <section data-testid="gaia-note-views" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t("gaia.noteViews.title")}</h2>
          <p className="text-sm text-muted-foreground">{t("gaia.noteViews.subtitle")}</p>
        </div>
        {data?.activated ? (
          <Button type="button" onClick={() => setEditor({ mode: "create" })}>
            <Plus className="size-4" aria-hidden="true" />
            {t("gaia.noteViews.newView")}
          </Button>
        ) : null}
      </div>

      {viewsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : viewsQuery.isError ? (
        <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
          {t("gaia.noteViews.loadError")}
        </p>
      ) : data && !data.activated ? (
        <div className="rounded-lg border border-dashed px-3 py-8 text-center">
          <p className="text-sm font-medium">{t("gaia.noteViews.notActivatedTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("gaia.noteViews.notActivatedBody")}
          </p>
        </div>
      ) : views.length === 0 ? (
        <div className="rounded-lg border border-dashed px-3 py-8 text-center">
          <p className="text-sm font-medium">{t("gaia.noteViews.emptyViewsTitle")}</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
            {t("gaia.noteViews.emptyViewsBody")}
          </p>
          {data && data.catalog.length === 0 ? (
            <p className="mx-auto mt-3 max-w-md text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {t("gaia.noteViews.noPropertiesTitle")} -{" "}
              </span>
              {t("gaia.noteViews.noPropertiesBody")}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {views.map((view) => {
              const Icon = LAYOUT_ICONS[view.layout];
              const active = selected?.id === view.id;
              return (
                <Button
                  key={view.id}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedId(view.id);
                    setConfirmDelete(false);
                  }}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {view.name}
                </Button>
              );
            })}
            {selected ? (
              <span className="ml-auto flex items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t("gaia.noteViews.editView")}
                  onClick={() => setEditor({ mode: "edit", view: selected })}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size={confirmDelete ? "sm" : "icon"}
                  variant={confirmDelete ? "destructive" : "ghost"}
                  aria-label={t("gaia.noteViews.deleteView")}
                  onClick={handleDelete}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  {confirmDelete ? t("gaia.noteViews.deleteConfirm") : null}
                </Button>
              </span>
            ) : null}
          </div>

          {viewDataQuery.isLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : viewData && selected ? (
            <>
              <p className="text-xs text-muted-foreground">
                {t("gaia.noteViews.notesCount", { count: viewData.notes.length })}
              </p>
              {viewData.notes.length === 0 ? (
                <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
                  {t("gaia.noteViews.emptyNotes")}
                </p>
              ) : selected.layout === "table" ? (
                <TableLayout
                  notes={viewData.notes}
                  visibleProperties={viewData.visibleProperties}
                  onOpenNote={onOpenNote}
                  t={tr}
                />
              ) : selected.layout === "board" ? (
                <BoardLayout
                  notes={viewData.notes}
                  groups={viewData.groups}
                  groupBy={selected.definition.groupBy}
                  catalog={viewData.catalog}
                  onOpenNote={onOpenNote}
                  onMove={handleMove}
                  t={tr}
                />
              ) : (
                <GalleryLayout
                  notes={viewData.notes}
                  visibleProperties={viewData.visibleProperties}
                  onOpenNote={onOpenNote}
                  t={tr}
                />
              )}
            </>
          ) : null}
        </>
      )}

      <Dialog open={editor !== null} onOpenChange={(open) => !open && setEditor(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editor?.mode === "edit"
                ? t("gaia.noteViews.editTitle")
                : t("gaia.noteViews.createTitle")}
            </DialogTitle>
            <DialogDescription>{t("gaia.noteViews.subtitle")}</DialogDescription>
          </DialogHeader>
          {editor ? (
            <ViewEditorForm
              key={editor.mode === "edit" ? editor.view.id : "new"}
              initialName={editor.mode === "edit" ? editor.view.name : ""}
              initialDefinition={
                editor.mode === "edit" ? editor.view.definition : DEFAULT_VIEW_DEFINITION
              }
              catalog={data?.catalog ?? []}
              folders={data?.folders ?? []}
              tags={data?.tags ?? []}
              onSave={handleSave}
              onCancel={() => setEditor(null)}
              saving={createView.isPending || updateView.isPending}
              t={tr}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
