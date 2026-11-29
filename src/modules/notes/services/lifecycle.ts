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
  setNoteDeletedAt: (noteId: string, deletedAt: Date | null, updatedAt?: Date) => Promise<unknown>;
  deleteNoteVersionHistory: (userId: string, noteId: string) => Promise<unknown>;
  deleteOwnedNote: (noteId: string) => Promise<unknown>;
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

  await deps.setNoteDeletedAt(note.id, new Date());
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

  await deps.setNoteDeletedAt(note.id, null, new Date());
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

  await deps.deleteNoteVersionHistory(userId, note.id);
  await deps.deleteOwnedNote(note.id);
  return { ok: true };
}
