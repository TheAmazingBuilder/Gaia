import {
  countActiveNotesInFolder,
  createNoteFolder,
  deleteNoteFolderAndRehomeContents,
  findOwnedFolder,
  loadActiveNoteFolderAssignments,
  loadFolders as loadNoteFolders,
  updateOwnedNoteFolderWithTreeLock,
} from "@/modules/notes/repositories/notes";
import type { NoteFolderMappingRecord } from "@/modules/notes/types/list";

export type GaiaFolderInput = {
  name: string;
  parentId?: string | null;
};

export type GaiaFolderDTO = NoteFolderMappingRecord & { noteCount: number };

type FolderDependencies = {
  folderNotFound: () => Error;
  validationError: (message: string, issues?: { path: string; message: string }[]) => Error;
  conflictError: (code: string, message: string) => Error;
};

type FolderTreeDependencies = FolderDependencies & {
  isDescendantOf: (
    folders: NoteFolderMappingRecord[],
    candidateId: string,
    ancestorId: string,
  ) => boolean;
};

function nameKeyOf(name: string): string {
  return name.trim().toLowerCase();
}

async function loadFolders(userId: string): Promise<NoteFolderMappingRecord[]> {
  return loadNoteFolders(userId);
}

export async function listFoldersQuery(userId: string): Promise<{ folders: GaiaFolderDTO[] }> {
  const [folders, notes] = await Promise.all([
    loadFolders(userId),
    loadActiveNoteFolderAssignments(userId),
  ]);
  return {
    folders: folders.map((folder) => ({
      ...folder,
      noteCount: notes.filter((note) => note.folderId === folder.id).length,
    })),
  };
}

export async function createFolderCommand(
  userId: string,
  parsed: GaiaFolderInput,
  deps: FolderDependencies,
): Promise<GaiaFolderDTO> {
  const name = parsed.name.trim();
  if (name === "") {
    throw deps.validationError("The folder name is required.", [
      { path: "name", message: "The folder name is required." },
    ]);
  }
  const folders = await loadFolders(userId);
  if (folders.some((folder) => nameKeyOf(folder.name) === nameKeyOf(name))) {
    throw deps.conflictError("FOLDER_EXISTS", "A folder with this name already exists.");
  }
  let parentId: string | null = null;
  if (parsed.parentId !== undefined && parsed.parentId !== null) {
    const parent = folders.find((folder) => folder.id === parsed.parentId);
    if (!parent) throw deps.folderNotFound();
    parentId = parent.id;
  }
  const folder = await createNoteFolder({ userId, name, parentId });
  return { ...folder, noteCount: 0 };
}

export async function updateFolderCommand(
  userId: string,
  folderId: string,
  parsed: GaiaFolderInput,
  deps: FolderTreeDependencies,
): Promise<GaiaFolderDTO> {
  const name = parsed.name.trim();
  if (name === "") {
    throw deps.validationError("The folder name is required.", [
      { path: "name", message: "The folder name is required." },
    ]);
  }
  const updated = await updateOwnedNoteFolderWithTreeLock(userId, folderId, {
    name,
    ...(parsed.parentId !== undefined ? { parentId: parsed.parentId } : {}),
  });
  if (updated.status === "not-found" || updated.status === "parent-not-found") {
    throw deps.folderNotFound();
  }
  if (updated.status === "duplicate") {
    throw deps.conflictError("FOLDER_EXISTS", "A folder with this name already exists.");
  }
  if (updated.status === "cycle") {
    throw deps.validationError("A folder cannot be moved under itself or one of its children.");
  }
  const noteCount = await countActiveNotesInFolder(userId, folderId);
  return { ...updated.folder, noteCount };
}

export async function deleteFolderCommand(
  userId: string,
  folderId: string,
  folderNotFound: () => Error,
): Promise<{ ok: true }> {
  // The repository reloads the parent while holding the owner tree lock,
  // so a concurrent move cannot make this operation reparent to stale data.
  const deleted = await deleteNoteFolderAndRehomeContents(userId, folderId);
  if (!deleted) throw folderNotFound();
  return { ok: true };
}
