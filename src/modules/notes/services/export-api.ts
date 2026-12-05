/**
 * Module 8 - exports (I07 JSON, I08 espace complet, I09 ZIP) et SEC08
 * (export personnel des données). Aucune donnée d'un autre utilisateur :
 * tout est scopé par userId.
 *
 * La construction de l'archive ZIP vit dans
 * domain/workspace-export.ts (buildWorkspaceZip, pure) depuis la
 * tranche 10 du Module 11 : le meme builder sert l'export manuel,
 * les sauvegardes automatiques et le test de restauration.
 */
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { buildWorkspaceZip } from "@/modules/notes/domain/workspace-export";
import { db } from "@/shared/database/client";
import { downloadFromStorage, getStorageClient, isStorageConfigured } from "@/shared/storage/storage";

export async function exportNoteJson(userId: string, noteId: string) {
  const note = await db.note.findFirst({ where: { id: noteId, userId } });
  if (!note) return null;
  const [folder, tags] = await Promise.all([
    note.folderId ? db.noteFolder.findFirst({ where: { id: note.folderId, userId } }) : null,
    db.noteTag.findMany({ where: { userId } }),
  ]);
  const tagIds: string[] = (() => {
    try { return JSON.parse(note.tagIds) as string[]; } catch { return []; }
  })();
  return {
    id: note.id,
    title: note.title,
    icon: note.icon,
    folder: folder?.name ?? null,
    tags: tags.filter((t) => tagIds.includes(t.id)).map((t) => t.name),
    favorite: note.favorite,
    properties: (() => { try { return JSON.parse(note.properties); } catch { return []; } })(),
    blocks: parseJsonBlocks(note.blocks),
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

/** I08/I09/SEC08 : archive ZIP complète de l'espace de l'utilisateur. */
export async function exportWorkspaceZip(userId: string): Promise<Buffer> {
  const [notes, folders, tags, collections, tasks, habits, goals, bookmarks, files] =
    await Promise.all([
      db.note.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: "asc" } }),
      db.noteFolder.findMany({ where: { userId } }),
      db.noteTag.findMany({ where: { userId } }),
      db.smartCollection.findMany({ where: { userId } }),
      db.gaiaTask.findMany({ where: { userId } }),
      db.habit.findMany({ where: { userId }, include: { checks: true } }),
      db.goal.findMany({ where: { userId } }),
      db.bookmark.findMany({ where: { userId } }),
      db.gaiaFile.findMany({ where: { userId } }),
    ]);

  const folderName = new Map(folders.map((f) => [f.id, f.name]));
  const tagName = new Map(tags.map((t) => [t.id, t.name]));

  // Fichiers binaires (best-effort : un échec n'interrompt pas l'export).
  const fileBinaries = new Map<string, ArrayBuffer>();
  if (isStorageConfigured()) {
    const client = getStorageClient();
    if (client) {
      for (const file of files) {
        const downloaded = await downloadFromStorage(client, file.storagePath).catch(() => null);
        if (downloaded?.ok) {
          fileBinaries.set(file.id, await downloaded.blob.arrayBuffer());
        }
      }
    }
  }

  return buildWorkspaceZip({
    notes: notes.map((note) => {
      const tagIds: string[] = (() => {
        try { return JSON.parse(note.tagIds) as string[]; } catch { return []; }
      })();
      return {
        id: note.id,
        title: note.title,
        folderName: note.folderId ? (folderName.get(note.folderId) ?? null) : null,
        tagNames: tagIds.map((id) => tagName.get(id)).filter((name): name is string => Boolean(name)),
        favorite: note.favorite,
        blocks: parseJsonBlocks(note.blocks),
        createdAt: note.createdAt,
        updatedAt: note.updatedAt,
      };
    }),
    folders: folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId })),
    tags: tags.map((t) => ({ id: t.id, name: t.name })),
    collections: collections.map((c) => ({ id: c.id, name: c.name, criteria: c.criteria })),
    tasks,
    habits,
    goals,
    bookmarks,
    files: files.map((f) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      size: f.size,
      createdAt: f.createdAt,
    })),
    fileBinaries,
    exportedAt: new Date(),
  });
}
