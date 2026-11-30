type NoteLifecycleRecord = {
  id: string;
  deletedAt: Date | null;
};

type NoteLifecycleErrors = {
  noteNotFound: () => Error;
};

export type NoteLifecycleDependencies = {
  findNoteForTrash: (userId: string, noteId: string) => Promise<NoteLifecycleRecord | null>;
  findOwnedNote: (userId: string, noteId: string) => Promise<NoteLifecycleRecord | null>;
  transitionOwnedNoteTrashState: (userId: string, noteId: string, expectedDeletedAt: Date | null, deletedAt: Date | null, updatedAt: Date) => Promise<boolean>;
  purgeOwnedNoteAndRelations: (userId: string, noteId: string) => Promise<boolean>;
};

/**
 * Soft-delete an active note. The note remains recoverable in the trash.
 */
export async function trashNoteCommand(
  userId: string,
  noteId: string,
  deps: NoteLifecycleDependencies,
  errors: NoteLifecycleErrors,
): Promise<{ ok: true }> {
  const note = await deps.findNoteForTrash(userId, noteId);
  if (!note) throw errors.noteNotFound();

  const transitioned = await deps.transitionOwnedNoteTrashState(userId, note.id, null, new Date(), new Date());
  if (!transitioned) throw errors.noteNotFound();
  return { ok: true };
}

/**
 * Restore a note only when it belongs to the user and is currently in trash.
 */
export async function restoreNoteCommand(
  userId: string,
  noteId: string,
  deps: NoteLifecycleDependencies,
  errors: NoteLifecycleErrors,
): Promise<{ ok: true }> {
  const note = await deps.findOwnedNote(userId, noteId);
  if (!note || note.deletedAt === null) throw errors.noteNotFound();

  const transitioned = await deps.transitionOwnedNoteTrashState(userId, note.id, note.deletedAt, null, new Date());
  if (!transitioned) throw errors.noteNotFound();
  return { ok: true };
}

/**
 * Permanently delete a trashed note and its version history.
 */
export async function purgeNoteCommand(
  userId: string,
  noteId: string,
  deps: NoteLifecycleDependencies,
  errors: NoteLifecycleErrors,
): Promise<{ ok: true }> {
  const note = await deps.findOwnedNote(userId, noteId);
  if (!note || note.deletedAt === null) throw errors.noteNotFound();

  const purged = await deps.purgeOwnedNoteAndRelations(userId, note.id);
  if (!purged) throw errors.noteNotFound();
  return { ok: true };
}
