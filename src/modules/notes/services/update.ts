import {
  findActiveNote,
  findUserFolder,
  loadOtherActiveNotesForSync,
  loadTags,
  updateNoteLastViewed,
  updateNoteRecord,
  updateNoteRecordIfUnchanged,
  updateNoteBlocksIfUnchanged,
} from "@/modules/notes/repositories/notes";
import { noteUpdateInputSchema } from "@/modules/notes/schemas";
import type { GaiaNoteResponse, GaiaNoteProperty } from "@/modules/notes/types";
import type { GaiaBlock, GaiaBlockInput } from "@/lib/gaia/block-schema";
import { collectSyncedTexts, syncTextAcross } from "@/lib/gaia/tree";
import type { Note } from "@prisma/client";
import { parseOrThrow } from "@/shared/validation/parse-or-throw";

type UpdateNoteDependencies = {
  validationError: (message: string, issues?: { path: string; message: string }[]) => Error;
  noteNotFound: () => Error;
  folderNotFound: () => Error;
  conflictError: (code: string, message: string) => Error;
  normalizeBlocks: (input: GaiaBlockInput[]) => GaiaBlock[];
  parseStoredBlocks: (stored: string | null | undefined) => GaiaBlock[];
  assertSafeImageSources: (blocks: GaiaBlock[]) => void;
  normalizeProperties: (properties: GaiaNoteProperty[]) => GaiaNoteProperty[];
  maybeSnapshotVersion: (userId: string, note: Note) => Promise<void>;
  noteResponse: (userId: string, note: Note) => Promise<GaiaNoteResponse>;
};


/**
 * Propagate synced-block text without replacing a newer note revision.
 *
 * A target can change after it is initially loaded. Re-read and re-apply the
 * source text on CAS conflicts; after a bounded number of attempts, leave the
 * concurrently edited target untouched rather than overwrite the user's work.
 */
async function propagateSyncedBlocks(
  userId: string,
  sourceNoteId: string,
  synced: Map<string, string>,
  parseStoredBlocks: UpdateNoteDependencies["parseStoredBlocks"],
): Promise<string[]> {
  const pendingNoteIds: string[] = [];
  const others = await loadOtherActiveNotesForSync(userId, sourceNoteId);

  for (const other of others) {
    let current = other;
    let applied = false;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const originalBlocks = parseStoredBlocks(current.blocks);
      let next = originalBlocks;

      for (const [syncId, text] of synced) {
        next = syncTextAcross(next, syncId, text);
      }

      // syncTextAcross is immutable and returns new arrays even when no
      // matching block exists, so compare the normalized structures.
      if (JSON.stringify(next) === JSON.stringify(originalBlocks)) {
        applied = true;
        break;
      }

      const result = await updateNoteBlocksIfUnchanged(
        userId,
        current.id,
        current.blocks,
        current.updatedAt,
        JSON.stringify(next),
      );
      if (result.count === 1) {
        applied = true;
        break;
      }

      const latest = await findActiveNote(userId, current.id);
      if (!latest) break;
      current = latest;
    }

    if (!applied) {
      pendingNoteIds.push(other.id);
      console.warn(
        "Gaia synced-block propagation skipped after concurrent edits.",
        { sourceNoteId, targetNoteId: other.id },
      );
    }
  }

  return pendingNoteIds;
}

/**
 * Update a note while preserving the legacy API semantics, version snapshots,
 * tag filtering, block validation and cross-note synced-block propagation.
 */
export async function updateNoteCommand(
  userId: string,
  noteId: string,
  input: unknown,
  deps: UpdateNoteDependencies,
): Promise<GaiaNoteResponse> {
  const parsed = parseOrThrow(noteUpdateInputSchema, input, deps.validationError);
  const note = await findActiveNote(userId, noteId);
  if (!note) throw deps.noteNotFound();
  if (
    parsed.expectedUpdatedAt !== undefined &&
    note.updatedAt.getTime() !== new Date(parsed.expectedUpdatedAt).getTime()
  ) {
    throw deps.conflictError(
      "NOTE_EDIT_CONFLICT",
      "This note was changed in another session. Reload it before saving again.",
    );
  }
  if (parsed.folderId && !(await findUserFolder(userId, parsed.folderId))) {
    throw deps.folderNotFound();
  }

  const hasMeaningfulChange =
    parsed.title !== undefined ||
    parsed.icon !== undefined ||
    parsed.folderId !== undefined ||
    parsed.tagIds !== undefined ||
    parsed.favorite !== undefined ||
    parsed.blocks !== undefined ||
    parsed.cover !== undefined ||
    parsed.wordGoal !== undefined ||
    parsed.properties !== undefined;

  if (!hasMeaningfulChange) {
    if (parsed.touchViewed === true) {
      const touched = await updateNoteLastViewed(note.id);
      return deps.noteResponse(userId, touched);
    }
    return deps.noteResponse(userId, note);
  }

  const data: {
    title?: string;
    icon?: string | null;
    folderId?: string | null;
    tagIds?: string;
    favorite?: boolean;
    blocks?: string;
    cover?: string | null;
    wordGoal?: number | null;
    properties?: string;
    updatedAt: Date;
  } = {
    updatedAt: new Date(Math.max(Date.now(), note.updatedAt.getTime() + 1)),
  };

  if (parsed.title !== undefined) data.title = parsed.title.trim();
  if (parsed.icon !== undefined) data.icon = parsed.icon;
  if (parsed.folderId !== undefined) data.folderId = parsed.folderId;
  if (parsed.favorite !== undefined) data.favorite = parsed.favorite;
  if (parsed.cover !== undefined) data.cover = parsed.cover;
  if (parsed.wordGoal !== undefined) data.wordGoal = parsed.wordGoal;
  if (parsed.properties !== undefined) {
    data.properties = JSON.stringify(deps.normalizeProperties(parsed.properties));
  }
  if (parsed.tagIds !== undefined) {
    const known = await loadTags(userId);
    const knownIds = new Set(known.map((tag) => tag.id));
    data.tagIds = JSON.stringify(parsed.tagIds.filter((id) => knownIds.has(id)));
  }
  if (parsed.blocks !== undefined) {
    const blocks = deps.normalizeBlocks(parsed.blocks);
    deps.assertSafeImageSources(blocks);
    data.blocks = JSON.stringify(blocks);
  }

  const updated = parsed.expectedUpdatedAt
    ? await updateNoteRecordIfUnchanged(
        userId,
        note.id,
        new Date(parsed.expectedUpdatedAt),
        data,
      )
    : await updateNoteRecord(note.id, data);
  if (!updated) {
    throw deps.conflictError(
      "NOTE_EDIT_CONFLICT",
      "This note was changed in another session. Reload it before saving again.",
    );
  }

  // Snapshot the pre-edit content only after the update wins its CAS. This
  // prevents failed concurrent edits from creating misleading history entries.
  // A snapshot failure must not turn an already-persisted edit into an apparent
  // save failure that could cause the client to retry with a stale revision.
  try {
    await deps.maybeSnapshotVersion(userId, note);
  } catch (error) {
    console.error("Gaia note saved, but its pre-edit snapshot could not be created.", {
      noteId: note.id,
      error,
    });
  }

  let syncPropagationPendingNoteIds: string[] = [];
  let syncPropagationFailed = false;
  if (parsed.blocks !== undefined) {
    const synced = collectSyncedTexts(deps.normalizeBlocks(parsed.blocks));
    if (synced.size > 0) {
      try {
        syncPropagationPendingNoteIds = await propagateSyncedBlocks(
          userId,
          note.id,
          synced,
          deps.parseStoredBlocks,
        );
      } catch (error) {
        // The source note is already persisted. A propagation outage must not
        // make the client believe that its primary save failed.
        syncPropagationFailed = true;
        console.error("Gaia note saved, but synced-block propagation failed.", {
          sourceNoteId: note.id,
          error,
        });
      }
    }
  }

  const response = await deps.noteResponse(userId, updated);
  return syncPropagationPendingNoteIds.length > 0 || syncPropagationFailed
    ? {
        ...response,
        ...(syncPropagationPendingNoteIds.length > 0
          ? { syncPropagationPendingNoteIds }
          : {}),
        ...(syncPropagationFailed ? { syncPropagationFailed: true } : {}),
      }
    : response;
}
