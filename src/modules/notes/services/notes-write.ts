import "server-only";

import { notifyNewComments, prepareNoteUpdate } from "@/modules/sharing/services/comments";
import { getNoteAccess, noteOwnerId } from "@/modules/sharing/services/access";
import { blocksEqualExceptComments } from "@/modules/sharing/domain/access";
import { recordActivity } from "@/modules/sharing/services/activity";
import { emitWebhookEvent } from "@/modules/integrations/services/webhooks";
import { createNoteCommand, duplicateNoteCommand } from "@/modules/notes/services/commands";
import { updateNoteCommand } from "@/modules/notes/services/update";
import { findTemplateQuery } from "@/modules/notes/services/templates";
import {
  createNoteSnapshotIfNeeded,
  type NoteSnapshotDependencies,
} from "@/modules/notes/services/snapshots";
import { normalizeProperties } from "@/modules/notes/normalization";
import {
  createNoteVersionSnapshot,
  deleteNoteVersions,
  findActiveNote,
  loadFolders,
  loadNoteVersionsForSnapshot,
  loadTags,
} from "@/modules/notes/repositories/notes";
import { assertSafeImageSources } from "@/modules/notes/content-validation";
import { createEmptyParagraphBlock, cloneBlocksWithNewIds } from "@/modules/notes/services/block-copy";
import { normalizeBlocks, parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { noteResponse } from "@/modules/notes/mappers";
import { conflictError, notFound, validationError } from "@/shared/errors/gaia-error";
import type { GaiaNoteResponse } from "@/modules/notes/types";
import type { NoteDTORecord } from "@/modules/notes/types/list";

const NOTE_NOT_FOUND = () => notFound("NOTE_NOT_FOUND", "Note not found.");

const noteSnapshotDependencies: NoteSnapshotDependencies = {
  loadVersions: loadNoteVersionsForSnapshot,
  createSnapshot: createNoteVersionSnapshot,
  deleteVersions: deleteNoteVersions,
};
const FOLDER_NOT_FOUND = () => notFound("FOLDER_NOT_FOUND", "Folder not found.");

/** Shared snapshot adapter for restore operations in the Versions facade. */
export function maybeSnapshotNoteVersion(userId: string, note: NoteDTORecord): Promise<void> {
  return createNoteSnapshotIfNeeded(userId, note, noteSnapshotDependencies);
}

const noteResponseForOwner = async (ownerId: string, note: Parameters<typeof noteResponse>[1]) => {
  const [folders, tags] = await Promise.all([loadFolders(ownerId), loadTags(ownerId)]);
  return noteResponse(ownerId, note, folders, tags);
};

export async function createNote(
  userId: string,
  input: unknown,
): Promise<GaiaNoteResponse> {
  const result = await createNoteCommand(userId, input, {
    validationError,
    noteNotFound: NOTE_NOT_FOUND,
    folderNotFound: FOLDER_NOT_FOUND,
    parseBlocks: normalizeBlocks,
    parseStoredBlocks: parseJsonBlocks,
    cloneBlocksWithNewIds,
    emptyParagraphBlock: createEmptyParagraphBlock,
    assertSafeImageSources: (blocks) => assertSafeImageSources(blocks, validationError),
    normalizeProperties,
    findTemplate: async (ownerId, templateId) =>
      findTemplateQuery(ownerId, templateId, parseJsonBlocks),
    findActiveNote,
    noteResponse: noteResponseForOwner,
  });
  void emitWebhookEvent(userId, "note.created", { noteId: result.note.id, title: result.note.title });
  return result;
}

export async function updateNote(
  userId: string,
  noteId: string,
  input: unknown,
): Promise<GaiaNoteResponse> {
  const prepared = await prepareNoteUpdate(userId, noteId, input);
  let result: GaiaNoteResponse;
  try {
    result = await updateNoteCommand(userId, noteId, prepared.input, {
    validationError,
    noteNotFound: NOTE_NOT_FOUND,
    folderNotFound: FOLDER_NOT_FOUND,
    conflictError,
    normalizeBlocks,
    parseStoredBlocks: parseJsonBlocks,
    assertSafeImageSources: (blocks) => assertSafeImageSources(blocks, validationError),
    normalizeProperties,
    maybeSnapshotVersion: (ownerId, note) =>
      createNoteSnapshotIfNeeded(ownerId, note, noteSnapshotDependencies),
    noteResponse: noteResponseForOwner,
  });
  } catch (error) {
    // Module 7 : édition via un partage (edit) ou commentaires seuls (comment).
    const access = await getNoteAccess(userId, noteId);
    const ownerId = await noteOwnerId(noteId);
    if (!access || access === "owner" || !ownerId) throw error;
    if (access === "view") throw error;
    if (access === "comment") {
      const existing = await findActiveNote(ownerId, noteId);
      const incoming = (input as { blocks?: unknown })?.blocks;
      if (!existing || !Array.isArray(incoming)) throw error;
      const before = parseJsonBlocks(existing.blocks) as unknown as Array<Record<string, unknown>>;
      if (!blocksEqualExceptComments(before, incoming as Array<Record<string, unknown>>)) {
        throw error;
      }
    }
    result = await updateNoteCommand(ownerId, noteId, prepared.input, {
      validationError,
      noteNotFound: NOTE_NOT_FOUND,
      folderNotFound: FOLDER_NOT_FOUND,
      conflictError,
      normalizeBlocks,
      parseStoredBlocks: parseJsonBlocks,
      assertSafeImageSources: (blocks) => assertSafeImageSources(blocks, validationError),
      normalizeProperties,
      maybeSnapshotVersion: (owner, note) =>
        createNoteSnapshotIfNeeded(owner, note, noteSnapshotDependencies),
      noteResponse: noteResponseForOwner,
    });
    result = { ...result, access };
    void recordActivity(userId, noteId, "note.edited", result.note.title);
  }
  void emitWebhookEvent(userId, "note.updated", { noteId: result.note.id, title: result.note.title });
  void notifyNewComments(userId, noteId, prepared);
  return result;
}

export async function duplicateNote(
  userId: string,
  noteId: string,
  input: unknown,
): Promise<GaiaNoteResponse> {
  return duplicateNoteCommand(userId, noteId, input, {
    validationError,
    noteNotFound: NOTE_NOT_FOUND,
    folderNotFound: FOLDER_NOT_FOUND,
    parseBlocks: normalizeBlocks,
    parseStoredBlocks: parseJsonBlocks,
    cloneBlocksWithNewIds,
    emptyParagraphBlock: createEmptyParagraphBlock,
    assertSafeImageSources: (blocks) => assertSafeImageSources(blocks, validationError),
    normalizeProperties,
    findTemplate: async (ownerId, templateId) =>
      findTemplateQuery(ownerId, templateId, parseJsonBlocks),
    findActiveNote,
    noteResponse: noteResponseForOwner,
  });
}
