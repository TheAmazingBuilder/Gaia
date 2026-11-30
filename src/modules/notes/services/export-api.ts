/**
 * Module 8 - exports (I07 JSON, I08 espace complet, I09 ZIP) et SEC08
 * (export personnel des données). Aucune donnée d'un autre utilisateur :
 * tout est scopé par userId.
 */
import JSZip from "jszip";
import { blocksToMarkdown } from "@/modules/editor/domain/editor-helpers";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { db } from "@/shared/database/client";
import { downloadFromStorage, getStorageClient, isStorageConfigured } from "@/shared/storage/storage";

// blocksToMarkdown attend une fonction de traduction ; l'export serveur
// utilise des libellés neutres (les clés non traduites restent lisibles).
const exportT = (key: string) => key.split(".").pop() ?? key;

function safeFileName(title: string, fallback: string): string {
  const clean = title.replace(/[\\/:*?"<>|]/g, "-").trim();
  return clean === "" ? fallback : clean.slice(0, 120);
}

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
  const zip = new JSZip();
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
  const usedNames = new Set<string>();

  for (const note of notes) {
    const base = safeFileName(note.title, `note-${note.id.slice(-6)}`);
    let name = base;
    let counter = 2;
    while (usedNames.has(name.toLowerCase())) {
      name = `${base}-${counter}`;
      counter += 1;
    }
    usedNames.add(name.toLowerCase());
    const blocks = parseJsonBlocks(note.blocks);
    zip.file(`notes/${name}.md`, blocksToMarkdown(note.title, blocks, exportT));
    const tagIds: string[] = (() => {
      try { return JSON.parse(note.tagIds) as string[]; } catch { return []; }
    })();
    zip.file(
      `notes/${name}.json`,
      JSON.stringify(
        {
          id: note.id,
          title: note.title,
          folder: note.folderId ? (folderName.get(note.folderId) ?? null) : null,
          tags: tagIds.map((id) => tagName.get(id)).filter(Boolean),
          favorite: note.favorite,
          blocks,
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
        },
        null,
        2,
      ),
    );
  }

  // Fichiers binaires (best-effort : un échec n'interrompt pas l'export).
  if (isStorageConfigured()) {
    const client = getStorageClient();
    if (client) {
      for (const file of files) {
        const downloaded = await downloadFromStorage(client, file.storagePath).catch(() => null);
        if (downloaded?.ok) {
          zip.file(`files/${safeFileName(file.name, file.id)}`, await downloaded.blob.arrayBuffer());
        }
      }
    }
  }

  zip.file(
    "data.json",
    JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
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
      },
      null,
      2,
    ),
  );
  zip.file(
    "manifest.json",
    JSON.stringify(
      {
        app: "Gaia",
        format: "gaia-workspace-export",
        version: 1,
        exportedAt: new Date().toISOString(),
        notes: notes.length,
        files: files.length,
      },
      null,
      2,
    ),
  );

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
