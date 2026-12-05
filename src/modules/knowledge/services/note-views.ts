import "server-only";

import { z } from "zod";
import { notFound, validationError } from "@/shared/errors/gaia-error";
import { parseOrThrow } from "@/shared/validation/parse-or-throw";
import {
  NOTE_VIEW_LAYOUTS,
  VIEW_MAX_NAME,
  applyViewQuery,
  collectPropertyCatalog,
  groupNotesForBoard,
  normalizeViewDefinition,
  resolveVisibleProperties,
  validateViewDefinition,
  type NoteViewDefinition,
  type ViewNoteInput,
} from "@/modules/knowledge/domain/note-views";
import { buildTree, descendantIds } from "@/modules/knowledge/domain/knowledge";
import {
  createNoteViewRecord,
  deleteNoteViewRecord,
  findNoteViewRecord,
  isNoteViewTableMissingError,
  listNoteViewRecords,
  updateNoteViewRecord,
  type NoteViewRecord,
} from "@/modules/knowledge/repositories/note-views";
import {
  loadActiveNotesForCollection,
  loadFolders,
  loadTags,
} from "@/modules/notes/repositories/notes";
import { toRow } from "@/modules/notes/mappers";
import type {
  GaiaNoteView,
  GaiaNoteViewDataResponse,
  GaiaNoteViewsResponse,
} from "@/modules/knowledge/types";
import type { GaiaNoteRow } from "@/modules/notes/types";

/**
 * Module 11 - Saved database views over note properties (no AI).
 * Every entry point degrades to { activated: false } while the
 * gaia_note_views table is missing (operator db push pending), so
 * the app keeps working before activation. Same pattern as the
 * citations service. The view query itself is pure domain code
 * (domain/note-views.ts); this service only loads user-scoped data
 * and persists definitions.
 */

const viewInputSchema = z.object({
  name: z.string().min(1).max(VIEW_MAX_NAME),
  layout: z.enum(NOTE_VIEW_LAYOUTS).default("table"),
  // The definition body is normalized by the pure domain parser
  // (tolerant) and then strictly validated; zod only guards shape.
  definition: z.record(z.string(), z.unknown()).optional(),
});

const viewUpdateSchema = viewInputSchema.partial();

type ViewInput = z.infer<typeof viewInputSchema>;

function toDTO(record: NoteViewRecord): GaiaNoteView {
  return {
    id: record.id,
    name: record.name,
    layout: normalizeViewDefinition(record.config, record.layout).layout,
    definition: normalizeViewDefinition(record.config, record.layout),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function definitionFromInput(input: ViewInput): NoteViewDefinition {
  const def = normalizeViewDefinition(input.definition ?? {}, input.layout);
  const error = validateViewDefinition(def);
  if (error) {
    throw validationError("Invalid view definition.", [
      { path: "definition", message: error },
    ]);
  }
  return def;
}

async function loadUserRows(userId: string): Promise<{
  rows: GaiaNoteRow[];
  folders: Awaited<ReturnType<typeof loadFolders>>;
  tags: Awaited<ReturnType<typeof loadTags>>;
}> {
  const [notes, folders, tags] = await Promise.all([
    loadActiveNotesForCollection(userId),
    loadFolders(userId),
    loadTags(userId),
  ]);
  return { rows: notes.map((note) => toRow(note, folders, tags)), folders, tags };
}

function folderDescendantsOf(
  folders: Awaited<ReturnType<typeof loadFolders>>,
  folderId: string | null,
): string[] {
  if (folderId === null) return [];
  return descendantIds(buildTree(folders), folderId, false);
}

function assertFolderOwned(
  folders: Awaited<ReturnType<typeof loadFolders>>,
  folderId: string | null,
): void {
  if (folderId !== null && !folders.some((f) => f.id === folderId)) {
    throw validationError("Folder not found.", [
      { path: "definition.folderId", message: "FOLDER_NOT_FOUND" },
    ]);
  }
}

export async function listNoteViews(userId: string): Promise<GaiaNoteViewsResponse> {
  const { rows, folders, tags } = await loadUserRows(userId);
  const base = {
    catalog: collectPropertyCatalog(rows as ViewNoteInput[]),
    folders: folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId })),
    tags: tags.map((t) => ({ id: t.id, name: t.name, parentId: t.parentId })),
  };
  try {
    const records = await listNoteViewRecords(userId);
    return { activated: true, views: records.map(toDTO), ...base };
  } catch (error) {
    if (isNoteViewTableMissingError(error)) {
      return { activated: false, views: [], ...base };
    }
    throw error;
  }
}

export async function createNoteView(
  userId: string,
  input: unknown,
): Promise<{ activated: boolean; view: GaiaNoteView | null }> {
  const parsed = parseOrThrow(viewInputSchema, input, validationError);
  const def = definitionFromInput(parsed);
  try {
    const folders = await loadFolders(userId);
    assertFolderOwned(folders, def.folderId);
    const record = await createNoteViewRecord({
      userId,
      name: parsed.name.trim(),
      layout: def.layout,
      config: JSON.stringify(def),
    });
    return { activated: true, view: toDTO(record) };
  } catch (error) {
    if (isNoteViewTableMissingError(error)) return { activated: false, view: null };
    throw error;
  }
}

export async function updateNoteView(
  userId: string,
  viewId: string,
  input: unknown,
): Promise<{ activated: boolean; view: GaiaNoteView | null }> {
  const parsed = parseOrThrow(viewUpdateSchema, input, validationError);
  try {
    const current = await findNoteViewRecord(userId, viewId);
    if (!current) throw notFound("VIEW_NOT_FOUND", "View not found.");
    const currentDef = normalizeViewDefinition(current.config, current.layout);
    const merged: ViewInput = {
      name: parsed.name ?? current.name,
      layout: parsed.layout ?? currentDef.layout,
      definition: (parsed.definition ?? currentDef) as Record<string, unknown>,
    };
    const def = definitionFromInput(merged);
    const folders = await loadFolders(userId);
    assertFolderOwned(folders, def.folderId);
    const record = await updateNoteViewRecord(viewId, {
      name: merged.name.trim(),
      layout: def.layout,
      config: JSON.stringify(def),
    });
    return { activated: true, view: toDTO(record) };
  } catch (error) {
    if (isNoteViewTableMissingError(error)) return { activated: false, view: null };
    throw error;
  }
}

export async function deleteNoteView(
  userId: string,
  viewId: string,
): Promise<{ activated: boolean; deleted: boolean }> {
  try {
    const result = await deleteNoteViewRecord(userId, viewId);
    if (result.count === 0) throw notFound("VIEW_NOT_FOUND", "View not found.");
    return { activated: true, deleted: true };
  } catch (error) {
    if (isNoteViewTableMissingError(error)) return { activated: false, deleted: false };
    throw error;
  }
}

/**
 * Evaluated data of one saved view: the deterministic domain query
 * (filter + sort) over the user's active notes, plus board groups
 * and the visible property keys resolved against the catalog.
 */
export async function getNoteViewData(
  userId: string,
  viewId: string,
): Promise<GaiaNoteViewDataResponse> {
  try {
    const record = await findNoteViewRecord(userId, viewId);
    if (!record) throw notFound("VIEW_NOT_FOUND", "View not found.");
    const view = toDTO(record);
    const { rows, folders } = await loadUserRows(userId);
    const catalog = collectPropertyCatalog(rows as ViewNoteInput[]);
    const descendants = folderDescendantsOf(folders, view.definition.folderId);
    const queried = applyViewQuery(
      rows as ViewNoteInput[],
      view.definition,
      descendants,
    ) as GaiaNoteRow[];
    const groups = groupNotesForBoard(queried, view.definition.groupBy, catalog).map(
      (group) => ({
        value: group.value,
        noteIds: group.notes.map((n) => n.id),
      }),
    );
    return {
      activated: true,
      view,
      notes: queried,
      groups,
      visibleProperties: resolveVisibleProperties(view.definition, catalog),
      catalog,
    };
  } catch (error) {
    if (isNoteViewTableMissingError(error)) {
      return {
        activated: false,
        view: null,
        notes: [],
        groups: [],
        visibleProperties: [],
        catalog: [],
      };
    }
    throw error;
  }
}
