/**
 * Gaïa - Module 11 : vues base de données sur les notes (sans IA).
 *
 * Pure, client-safe domain logic: a saved view is a deterministic
 * query over the existing note property system (K13). This module
 * only filters, sorts and groups note data - it never writes.
 * Property edits from a view (board move) go through the existing
 * note PATCH; withPropertyValue only prepares the new property list.
 *
 * No Node import here: imported by the server (services) AND by
 * client components (view editor, board grouping preview).
 */

// ── Types ───────────────────────────────────────────────────────────────────

export const NOTE_VIEW_LAYOUTS = ["table", "board", "gallery"] as const;
export type NoteViewLayout = (typeof NOTE_VIEW_LAYOUTS)[number];

export function isNoteViewLayout(value: unknown): value is NoteViewLayout {
  return typeof value === "string" && (NOTE_VIEW_LAYOUTS as readonly string[]).includes(value);
}

export const VIEW_FILTER_OPERATORS = [
  "equals",
  "notEquals",
  "contains",
  "gt",
  "lt",
  "isEmpty",
  "isNotEmpty",
  "isTrue",
  "isFalse",
] as const;
export type ViewFilterOperator = (typeof VIEW_FILTER_OPERATORS)[number];

export function isViewFilterOperator(value: unknown): value is ViewFilterOperator {
  return typeof value === "string" && (VIEW_FILTER_OPERATORS as readonly string[]).includes(value);
}

/** Operators that do not need a comparison value. */
export const VALUELESS_OPERATORS: readonly ViewFilterOperator[] = [
  "isEmpty",
  "isNotEmpty",
  "isTrue",
  "isFalse",
];

export type ViewPropertyType = "text" | "number" | "date" | "checkbox" | "select";

/** Structural mirror of GaiaNoteProperty (notes module), kept decoupled. */
export type ViewNoteProperty = {
  key: string;
  value: string;
  type: ViewPropertyType;
  options?: string[];
};

/** Minimal note shape the view query runs on (GaiaNoteRow satisfies it). */
export type ViewNoteInput = {
  id: string;
  title: string;
  folderId: string | null;
  tagIds: string[];
  properties: ViewNoteProperty[];
  createdAt: string;
  updatedAt: string;
};

export type NoteViewFilter = {
  key: string;
  operator: ViewFilterOperator;
  value: string;
};

/** Built-in sort keys (anything else is a property key). */
export const VIEW_SORT_BUILTINS = ["title", "createdAt", "updatedAt"] as const;

export type NoteViewDefinition = {
  layout: NoteViewLayout;
  folderId: string | null;
  /** The note must carry ALL of these tags. */
  tagIds: string[];
  filters: NoteViewFilter[];
  /** "title" | "createdAt" | "updatedAt" | property key. */
  sortKey: string;
  sortDirection: "asc" | "desc";
  /** Property key used to group board columns, null = no grouping. */
  groupBy: string | null;
  /** Property keys shown in table/gallery; [] = all known properties. */
  visibleProperties: string[];
};

export const DEFAULT_VIEW_DEFINITION: NoteViewDefinition = {
  layout: "table",
  folderId: null,
  tagIds: [],
  filters: [],
  sortKey: "updatedAt",
  sortDirection: "desc",
  groupBy: null,
  visibleProperties: [],
};

export const VIEW_MAX_NAME = 120;
export const VIEW_MAX_FILTERS = 12;
export const VIEW_MAX_TAGS = 24;
export const VIEW_MAX_VISIBLE = 24;
export const VIEW_MAX_KEY = 40;
export const VIEW_MAX_VALUE = 500;

// ── Definition parsing / validation ─────────────────────────────────────────

function asStringArray(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === "string" && item.trim() !== "" && !out.includes(item)) {
      out.push(item);
      if (out.length >= max) break;
    }
  }
  return out;
}

function parseFilter(raw: unknown): NoteViewFilter | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.key !== "string" || obj.key.trim() === "") return null;
  if (!isViewFilterOperator(obj.operator)) return null;
  return {
    key: obj.key.trim().slice(0, VIEW_MAX_KEY),
    operator: obj.operator,
    value: typeof obj.value === "string" ? obj.value.slice(0, VIEW_MAX_VALUE) : "",
  };
}

/**
 * Tolerant parse of a stored or submitted definition: every invalid
 * piece falls back to the default instead of throwing (same contract
 * as parseUiPreferences). The stored `layout` column wins when the
 * caller passes it via `layoutOverride`.
 */
export function normalizeViewDefinition(
  raw: unknown,
  layoutOverride?: unknown,
): NoteViewDefinition {
  let obj: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") obj = parsed as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (raw && typeof raw === "object") {
    obj = raw as Record<string, unknown>;
  }
  const filters: NoteViewFilter[] = [];
  if (Array.isArray(obj.filters)) {
    for (const item of obj.filters) {
      const filter = parseFilter(item);
      if (filter) filters.push(filter);
      if (filters.length >= VIEW_MAX_FILTERS) break;
    }
  }
  return {
    layout: isNoteViewLayout(layoutOverride)
      ? layoutOverride
      : isNoteViewLayout(obj.layout)
        ? obj.layout
        : DEFAULT_VIEW_DEFINITION.layout,
    folderId:
      typeof obj.folderId === "string" && obj.folderId !== "" ? obj.folderId : null,
    tagIds: asStringArray(obj.tagIds, VIEW_MAX_TAGS),
    filters,
    sortKey:
      typeof obj.sortKey === "string" && obj.sortKey.trim() !== ""
        ? obj.sortKey.trim().slice(0, VIEW_MAX_KEY)
        : DEFAULT_VIEW_DEFINITION.sortKey,
    sortDirection: obj.sortDirection === "asc" ? "asc" : "desc",
    groupBy:
      typeof obj.groupBy === "string" && obj.groupBy.trim() !== ""
        ? obj.groupBy.trim().slice(0, VIEW_MAX_KEY)
        : null,
    visibleProperties: asStringArray(obj.visibleProperties, VIEW_MAX_VISIBLE),
  };
}

/**
 * Strict validation for writes. Returns an error code or null.
 * (normalizeViewDefinition already repaired the shape; this catches
 * semantic problems a tolerant parse cannot guess, e.g. a filter
 * that needs a value but has none.)
 */
export function validateViewDefinition(def: NoteViewDefinition): string | null {
  if (!isNoteViewLayout(def.layout)) return "VIEW_LAYOUT_INVALID";
  if (def.filters.length > VIEW_MAX_FILTERS) return "VIEW_TOO_MANY_FILTERS";
  for (const filter of def.filters) {
    if (filter.key.trim() === "") return "VIEW_FILTER_KEY_EMPTY";
    if (!isViewFilterOperator(filter.operator)) return "VIEW_FILTER_OPERATOR_INVALID";
    if (!VALUELESS_OPERATORS.includes(filter.operator) && filter.value.trim() === "") {
      return "VIEW_FILTER_VALUE_REQUIRED";
    }
  }
  if (def.tagIds.length > VIEW_MAX_TAGS) return "VIEW_TOO_MANY_TAGS";
  if (def.visibleProperties.length > VIEW_MAX_VISIBLE) return "VIEW_TOO_MANY_VISIBLE";
  return null;
}

// ── Property access ─────────────────────────────────────────────────────────

/** Case-insensitive property lookup (same rule as smart collections). */
export function propertyOf(
  note: ViewNoteInput,
  key: string,
): ViewNoteProperty | undefined {
  const wanted = key.trim().toLowerCase();
  return note.properties.find((p) => p.key.trim().toLowerCase() === wanted);
}

export type ViewPropertyCatalogEntry = {
  key: string;
  type: ViewPropertyType;
  /** Union of select options, in first-seen order. */
  options: string[];
};

/**
 * Union of every property key used by the notes, sorted by key.
 * The first-seen type wins (a key reused with another type later is
 * ignored for typing, its value still displays).
 */
export function collectPropertyCatalog(
  notes: ViewNoteInput[],
): ViewPropertyCatalogEntry[] {
  const byKey = new Map<string, ViewPropertyCatalogEntry>();
  for (const note of notes) {
    for (const property of note.properties) {
      const key = property.key.trim();
      if (key === "") continue;
      const lower = key.toLowerCase();
      let entry = byKey.get(lower);
      if (!entry) {
        entry = { key, type: property.type, options: [] };
        byKey.set(lower, entry);
      }
      for (const option of property.options ?? []) {
        if (option !== "" && !entry.options.includes(option)) entry.options.push(option);
      }
    }
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** Visible keys resolved against the catalog (catalog casing wins). */
export function resolveVisibleProperties(
  def: NoteViewDefinition,
  catalog: ViewPropertyCatalogEntry[],
): string[] {
  if (def.visibleProperties.length === 0) return catalog.map((c) => c.key);
  const byLower = new Map(catalog.map((c) => [c.key.toLowerCase(), c.key]));
  const out: string[] = [];
  for (const key of def.visibleProperties) {
    const resolved = byLower.get(key.trim().toLowerCase());
    if (resolved && !out.includes(resolved)) out.push(resolved);
  }
  return out;
}

// ── Filtering ───────────────────────────────────────────────────────────────

function compareTyped(a: string, b: string, type: ViewPropertyType): number {
  if (type === "number") {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
    if (Number.isFinite(na)) return -1;
    if (Number.isFinite(nb)) return 1;
    return a.localeCompare(b);
  }
  if (type === "date") {
    // "YYYY-MM-DD" sorts chronologically as plain text.
    return a < b ? -1 : a > b ? 1 : 0;
  }
  if (type === "checkbox") {
    const rank = (v: string) => (v === "true" ? 1 : 0);
    return rank(a) - rank(b);
  }
  return a.toLowerCase().localeCompare(b.toLowerCase());
}

function matchFilter(note: ViewNoteInput, filter: NoteViewFilter): boolean {
  const property = propertyOf(note, filter.key);
  const rawValue = property?.value ?? "";
  const type: ViewPropertyType = property?.type ?? "text";
  switch (filter.operator) {
    case "isEmpty":
      return rawValue.trim() === "";
    case "isNotEmpty":
      return rawValue.trim() !== "";
    case "isTrue":
      return rawValue === "true";
    case "isFalse":
      return property !== undefined && rawValue !== "true";
    case "equals":
      return compareTyped(rawValue.trim(), filter.value.trim(), type) === 0;
    case "notEquals":
      return compareTyped(rawValue.trim(), filter.value.trim(), type) !== 0;
    case "contains":
      return rawValue.toLowerCase().includes(filter.value.trim().toLowerCase());
    case "gt":
      return property !== undefined && compareTyped(rawValue.trim(), filter.value.trim(), type) > 0;
    case "lt":
      return property !== undefined && compareTyped(rawValue.trim(), filter.value.trim(), type) < 0;
    default:
      return false;
  }
}

/**
 * Scope + property filters. Folder matching includes descendants
 * (same rule as smart collections); tags must ALL be present.
 */
export function matchViewDefinition(
  note: ViewNoteInput,
  def: NoteViewDefinition,
  folderDescendants: string[] = [],
): boolean {
  if (def.folderId !== null) {
    const allowed = new Set([def.folderId, ...folderDescendants]);
    if (note.folderId === null || !allowed.has(note.folderId)) return false;
  }
  if (def.tagIds.length > 0) {
    const have = new Set(note.tagIds);
    if (!def.tagIds.every((t) => have.has(t))) return false;
  }
  return def.filters.every((filter) => matchFilter(note, filter));
}

// ── Sorting ─────────────────────────────────────────────────────────────────

function sortValueOf(note: ViewNoteInput, sortKey: string): string | null {
  if (sortKey === "title") return note.title;
  if (sortKey === "createdAt") return note.createdAt;
  if (sortKey === "updatedAt") return note.updatedAt;
  const property = propertyOf(note, sortKey);
  return property && property.value.trim() !== "" ? property.value : null;
}

function sortTypeOf(notes: ViewNoteInput[], sortKey: string): ViewPropertyType {
  if (sortKey === "createdAt" || sortKey === "updatedAt") return "date";
  for (const note of notes) {
    const property = propertyOf(note, sortKey);
    if (property) return property.type;
  }
  return "text";
}

/**
 * Deterministic ordering: typed comparison on the sort key, notes
 * without a value always last (both directions), ties broken by
 * title then id so equal inputs always produce equal outputs.
 */
export function sortViewNotes(
  notes: ViewNoteInput[],
  def: NoteViewDefinition,
): ViewNoteInput[] {
  const type = sortTypeOf(notes, def.sortKey);
  const sign = def.sortDirection === "asc" ? 1 : -1;
  return [...notes].sort((a, b) => {
    const va = sortValueOf(a, def.sortKey);
    const vb = sortValueOf(b, def.sortKey);
    if (va === null && vb === null) {
      // fall through to tie-break
    } else if (va === null) {
      return 1;
    } else if (vb === null) {
      return -1;
    } else {
      const cmp = compareTyped(va, vb, type);
      if (cmp !== 0) return cmp * sign;
    }
    const byTitle = a.title.localeCompare(b.title);
    if (byTitle !== 0) return byTitle;
    return a.id.localeCompare(b.id);
  });
}

/** Filter + sort: the full deterministic view query. */
export function applyViewQuery(
  notes: ViewNoteInput[],
  def: NoteViewDefinition,
  folderDescendants: string[] = [],
): ViewNoteInput[] {
  return sortViewNotes(
    notes.filter((note) => matchViewDefinition(note, def, folderDescendants)),
    def,
  );
}

// ── Board grouping ──────────────────────────────────────────────────────────

export type NoteViewGroup = {
  /** Group value; null = notes without the grouping property. */
  value: string | null;
  notes: ViewNoteInput[];
};

/**
 * Groups notes by the grouping property value. Column order: for a
 * select property, the declared options first (catalog order), then
 * any other values alphabetically, then the empty group last. With
 * no grouping key, a single group holds every note.
 */
export function groupNotesForBoard(
  notes: ViewNoteInput[],
  groupBy: string | null,
  catalog: ViewPropertyCatalogEntry[] = [],
): NoteViewGroup[] {
  if (groupBy === null || groupBy.trim() === "") {
    return [{ value: null, notes: [...notes] }];
  }
  const byValue = new Map<string | null, ViewNoteInput[]>();
  for (const note of notes) {
    const property = propertyOf(note, groupBy);
    const value = property && property.value.trim() !== "" ? property.value : null;
    const list = byValue.get(value) ?? [];
    list.push(note);
    byValue.set(value, list);
  }
  const entry = catalog.find(
    (c) => c.key.toLowerCase() === groupBy.trim().toLowerCase(),
  );
  const ordered: NoteViewGroup[] = [];
  const seen = new Set<string>();
  for (const option of entry?.options ?? []) {
    const list = byValue.get(option);
    if (list) {
      ordered.push({ value: option, notes: list });
      seen.add(option);
    }
  }
  const rest = [...byValue.keys()]
    .filter((v): v is string => v !== null && !seen.has(v))
    .sort((a, b) => a.localeCompare(b));
  for (const value of rest) {
    ordered.push({ value, notes: byValue.get(value) ?? [] });
  }
  const empty = byValue.get(null);
  if (empty) ordered.push({ value: null, notes: empty });
  return ordered;
}

// ── Property edit preparation (board move) ──────────────────────────────────

/**
 * Returns a NEW property list with `key` set to `value`, ready for
 * the existing note PATCH. The existing property keeps its type and
 * options; a missing property is appended with the catalog type.
 * value === null removes the property (drop into the empty column).
 */
export function withPropertyValue(
  properties: ViewNoteProperty[],
  key: string,
  value: string | null,
  fallback: { type: ViewPropertyType; options?: string[] } = { type: "text" },
): ViewNoteProperty[] {
  const wanted = key.trim().toLowerCase();
  const out: ViewNoteProperty[] = [];
  let replaced = false;
  for (const property of properties) {
    if (property.key.trim().toLowerCase() === wanted) {
      replaced = true;
      if (value !== null) out.push({ ...property, value });
      // value === null: drop the property entirely.
    } else {
      out.push(property);
    }
  }
  if (!replaced && value !== null) {
    out.push({
      key: key.trim(),
      value,
      type: fallback.type,
      ...(fallback.options && fallback.options.length > 0
        ? { options: [...fallback.options] }
        : {}),
    });
  }
  return out;
}
