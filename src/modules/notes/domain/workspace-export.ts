/**
 * Gaia - workspace export ZIP builder (pure).
 *
 * Builds the full workspace export archive (format
 * "gaia-workspace-export" v1) from plain data: one .md + one .json
 * per note under notes/, binary files under files/, plus data.json
 * (folders, tags, collections, tasks, habits, goals, bookmarks,
 * file metadata) and manifest.json.
 *
 * Extracted from services/export-api.ts (Module 11 tranche 10) so
 * the exact same builder serves the manual export route, the
 * automatic backups (services/backups.ts) and the restore
 * round-trip test (tests/backups.test.mjs). The output structure
 * is unchanged from the original exportWorkspaceZip.
 */
import JSZip from "jszip";
import { blocksToMarkdown } from "@/modules/editor/domain/editor-helpers";
import type { GaiaBlock } from "@/modules/editor/domain/block-schema";

// blocksToMarkdown attend une fonction de traduction ; l'export serveur
// utilise des libellés neutres (les clés non traduites restent lisibles).
const exportT = (key: string) => key.split(".").pop() ?? key;

export function safeExportFileName(title: string, fallback: string): string {
  const clean = title.replace(/[\\/:*?"<>|]/g, "-").trim();
  return clean === "" ? fallback : clean.slice(0, 120);
}

export interface WorkspaceExportNote {
  id: string;
  title: string;
  folderName: string | null;
  tagNames: string[];
  favorite: boolean;
  blocks: GaiaBlock[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceExportFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  createdAt: Date;
}

export interface WorkspaceExportInput {
  notes: WorkspaceExportNote[];
  folders: Array<{ id: string; name: string; parentId: string | null }>;
  tags: Array<{ id: string; name: string }>;
  collections: Array<{ id: string; name: string; criteria: string }>;
  /** Passed through to data.json as-is (tasks, habits, goals, bookmarks). */
  tasks: unknown;
  habits: unknown;
  goals: unknown;
  bookmarks: unknown;
  files: WorkspaceExportFileMeta[];
  /** Binary contents keyed by file id; missing ids are skipped. */
  fileBinaries: Map<string, ArrayBuffer>;
  exportedAt: Date;
}

export const WORKSPACE_EXPORT_FORMAT = "gaia-workspace-export";
export const WORKSPACE_EXPORT_VERSION = 1;

/** Build the export ZIP. Pure: same input, same archive structure. */
export async function buildWorkspaceZip(input: WorkspaceExportInput): Promise<Buffer> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const note of input.notes) {
    const base = safeExportFileName(note.title, `note-${note.id.slice(-6)}`);
    let name = base;
    let counter = 2;
    while (usedNames.has(name.toLowerCase())) {
      name = `${base}-${counter}`;
      counter += 1;
    }
    usedNames.add(name.toLowerCase());
    zip.file(`notes/${name}.md`, blocksToMarkdown(note.title, note.blocks, exportT));
    zip.file(
      `notes/${name}.json`,
      JSON.stringify(
        {
          id: note.id,
          title: note.title,
          folder: note.folderName,
          tags: note.tagNames,
          favorite: note.favorite,
          blocks: note.blocks,
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
        },
        null,
        2,
      ),
    );
  }

  for (const file of input.files) {
    const binary = input.fileBinaries.get(file.id);
    if (binary) {
      zip.file(`files/${safeExportFileName(file.name, file.id)}`, binary);
    }
  }

  zip.file(
    "data.json",
    JSON.stringify(
      {
        exportedAt: input.exportedAt.toISOString(),
        folders: input.folders,
        tags: input.tags,
        collections: input.collections,
        tasks: input.tasks,
        habits: input.habits,
        goals: input.goals,
        bookmarks: input.bookmarks,
        files: input.files.map((f) => ({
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
        format: WORKSPACE_EXPORT_FORMAT,
        version: WORKSPACE_EXPORT_VERSION,
        exportedAt: input.exportedAt.toISOString(),
        notes: input.notes.length,
        files: input.files.length,
      },
      null,
      2,
    ),
  );

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
