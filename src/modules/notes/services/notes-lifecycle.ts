import "server-only";

import { emitWebhookEvent } from "@/modules/integrations/services/webhooks";
import {
  purgeOwnedNoteAndRelations,
  findNoteForTrash,
  findOwnedNote,
  transitionOwnedNoteTrashState,
} from "@/modules/notes/repositories/notes";
import {
  purgeNoteCommand,
  restoreNoteCommand,
  trashNoteCommand,
  type NoteLifecycleDependencies,
} from "@/modules/notes/services/lifecycle";
import { notFound } from "@/shared/errors/gaia-error";

const NOTE_NOT_FOUND = () => notFound("NOTE_NOT_FOUND", "Note not found.");

const lifecycleDependencies: NoteLifecycleDependencies = {
  findNoteForTrash,
  findOwnedNote,
  transitionOwnedNoteTrashState,
  purgeOwnedNoteAndRelations,
};

export async function trashNote(userId: string, noteId: string): Promise<{ ok: true }> {
  const result = await trashNoteCommand(userId, noteId, lifecycleDependencies, { noteNotFound: NOTE_NOT_FOUND });
  void emitWebhookEvent(userId, "note.deleted", { noteId });
  return result;
}

export async function restoreNote(userId: string, noteId: string): Promise<{ ok: true }> {
  return restoreNoteCommand(userId, noteId, lifecycleDependencies, { noteNotFound: NOTE_NOT_FOUND });
}

export async function purgeNote(userId: string, noteId: string): Promise<{ ok: true }> {
  return purgeNoteCommand(userId, noteId, lifecycleDependencies, { noteNotFound: NOTE_NOT_FOUND });
}
