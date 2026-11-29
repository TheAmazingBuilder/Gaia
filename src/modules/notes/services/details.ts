import type { GaiaNoteResponse } from "@/modules/notes/types";
import type { NoteDTORecord } from "@/modules/notes/types/list";

type GetNoteDependencies = {
  noteNotFound: () => Error;
  findActiveNote: (userId: string, noteId: string) => Promise<NoteDTORecord | null>;
  updateLastViewed: (noteId: string) => Promise<NoteDTORecord>;
  noteResponse: (userId: string, note: NoteDTORecord) => Promise<GaiaNoteResponse>;
};

/**
 * Fetch an active note, update its last-viewed timestamp, and return its
 * fully resolved response. Persistence and response mapping stay behind
 * explicit module dependencies to preserve the legacy service contract.
 */
export async function getNoteQuery(
  userId: string,
  noteId: string,
  deps: GetNoteDependencies,
): Promise<GaiaNoteResponse> {
  const note = await deps.findActiveNote(userId, noteId);
  if (!note) throw deps.noteNotFound();

  const updated = await deps.updateLastViewed(note.id);

  return deps.noteResponse(userId, updated);
}
