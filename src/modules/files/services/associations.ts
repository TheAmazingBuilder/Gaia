import { fileToDTO } from "@/modules/files/mappers";
import type { FileAssociationRecord, GaiaFileDTO } from "@/modules/files/types";

type OwnedFileLookup = {
  findOwnedFile: (userId: string, fileId: string) => Promise<{ id: string } | null>;
};

type FileListLookup = {
  loadFilesByIds: (
    userId: string,
    fileIds: string[],
  ) => Promise<FileAssociationRecord[]>;
};

type NoteAssociationDependencies = {
  findNoteForFileAssociation: (userId: string, noteId: string, activeOnly?: boolean) => Promise<{ id: string } | null>;
  findOwnedFile: (userId: string, fileId: string) => Promise<{ id: string } | null>;
  attachFileToNote: (fileId: string, noteId: string) => Promise<void>;
  detachFileFromNote: (fileId: string, noteId: string) => Promise<void>;
  listFileIdsAttachedToNote: (userId: string, noteId: string) => Promise<string[]>;
  listFoldersForFiles: (userId: string) => Promise<Array<{ id: string; name: string }>>;
  countNotesAttachedToFiles: (fileIds: string[]) => Promise<Map<string, number>>;
  listNotesAttachedToFile: (userId: string, fileId: string) => Promise<Array<{
    id: string; title: string; updatedAt: Date;
  }>>;
};

type AssociationErrors = {
  noteNotFound: () => Error;
  fileNotFound: () => Error;
};

/** F06/F15 — attach an owned file to an owned, non-deleted note. */
export async function attachFileToNoteCommand(
  userId: string,
  noteId: string,
  fileId: string,
  errors: AssociationErrors,
  deps: OwnedFileLookup & Pick<NoteAssociationDependencies, "findNoteForFileAssociation" | "attachFileToNote">,
): Promise<{ ok: true }> {
  const [note, file] = await Promise.all([
    deps.findNoteForFileAssociation(userId, noteId, true),
    deps.findOwnedFile(userId, fileId),
  ]);
  if (!note) throw errors.noteNotFound();
  if (!file) throw errors.fileNotFound();
  await deps.attachFileToNote(file.id, note.id);
  return { ok: true };
}

/** F06 — detach a file from an owned note; the file itself is retained. */
export async function detachFileFromNoteCommand(
  userId: string,
  noteId: string,
  fileId: string,
  errors: AssociationErrors,
  deps: Pick<NoteAssociationDependencies, "findNoteForFileAssociation" | "findOwnedFile" | "detachFileFromNote">,
): Promise<{ ok: true }> {
  const note = await deps.findNoteForFileAssociation(userId, noteId);
  if (!note) throw errors.noteNotFound();
  const file = await deps.findOwnedFile(userId, fileId);
  if (!file) throw errors.fileNotFound();
  await deps.detachFileFromNote(file.id, note.id);
  return { ok: true };
}

/** F06 — list files attached to an owned note, preserving creation order. */
export async function listNoteFilesQuery(
  userId: string,
  noteId: string,
  noteNotFound: () => Error,
  deps: FileListLookup & NoteAssociationDependencies,
): Promise<{ files: GaiaFileDTO[] }> {
  const note = await deps.findNoteForFileAssociation(userId, noteId);
  if (!note) throw noteNotFound();

  const [fileIds, folders] = await Promise.all([
    deps.listFileIdsAttachedToNote(userId, note.id),
    deps.listFoldersForFiles(userId),
  ]);
  const [files, noteCounts] = await Promise.all([
    deps.loadFilesByIds(userId, fileIds),
    deps.countNotesAttachedToFiles(fileIds),
  ]);
  const folderNames = new Map(folders.map((folder) => [folder.id, folder.name]));
  return {
    files: files.map((file) =>
      fileToDTO(
        file,
        file.folderId ? (folderNames.get(file.folderId) ?? null) : null,
        file.versions.length,
        noteCounts.get(file.id) ?? 0,
      ),
    ),
  };
}

/** F15 — list notes referencing an owned file, newest update first. */
export async function listFileNotesQuery(
  userId: string,
  fileId: string,
  fileNotFound: () => Error,
  deps: OwnedFileLookup & Pick<NoteAssociationDependencies, "listNotesAttachedToFile">,
): Promise<{ notes: Array<{ id: string; title: string; updatedAt: string }> }> {
  const file = await deps.findOwnedFile(userId, fileId);
  if (!file) throw fileNotFound();
  const notes = await deps.listNotesAttachedToFile(userId, file.id);
  return {
    notes: notes.map((note) => ({
      id: note.id,
      title: note.title,
      updatedAt: note.updatedAt.toISOString(),
    })),
  };
}
