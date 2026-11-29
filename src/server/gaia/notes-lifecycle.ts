import "server-only";

import {
  deleteNoteVersionHistory,
  deleteOwnedNote,
  findNoteForTrash,
  findOwnedNote,
  setNoteDeletedAt,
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
  setNoteDeletedAt,
  deleteNoteVersionHistory,
  deleteOwnedNote,
};

export async function trashNote(userId: string, noteId: string): Promise<{ ok: true }> {
  return trashNoteCommand(userId, noteId, lifecycleDependencies, { noteNotFound: NOTE_NOT_FOUND });
}

export async function restoreNote(userId: string, noteId: string): Promise<{ ok: true }> {
  return restoreNoteCommand(userId, noteId, lifecycleDependencies, { noteNotFound: NOTE_NOT_FOUND });
}

export async function purgeNote(userId: string, noteId: string): Promise<{ ok: true }> {
  return purgeNoteCommand(userId, noteId, lifecycleDependencies, { noteNotFound: NOTE_NOT_FOUND });
}
