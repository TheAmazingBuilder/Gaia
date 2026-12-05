/**
 * Gaia - ZIP import entry selection (pure, shared).
 *
 * Single source of truth for which entries of an uploaded ZIP are
 * importable as notes and what title each one gets. Used by the
 * Module 8 ZIP import (services/import-api.ts) and by the Module 11
 * tranche 10 backup restore planning (domain/backups.ts), so a
 * backup ZIP is restored with exactly the same rules as a manual
 * ZIP import - no parallel selection logic that could drift.
 *
 * Rules (unchanged from the original importZipArchive): directory
 * entries, dotfiles and __MACOSX artefacts are skipped; .md and
 * .markdown become Markdown notes, .html/.htm HTML notes, .txt text
 * notes; everything else is skipped. The note title is the file
 * name without its extension.
 */
import type JSZip from "jszip";

export type ImportableEntryKind = "markdown" | "html" | "text";

export interface ImportableEntry {
  /** Full path inside the ZIP (for skip reporting). */
  entryName: string;
  /** Note title: file name without extension. */
  title: string;
  kind: ImportableEntryKind;
  content: string;
}

export interface ZipEntrySelection {
  importable: ImportableEntry[];
  skipped: string[];
}

function kindForFileName(lowerName: string): ImportableEntryKind | null {
  if (lowerName.endsWith(".md") || lowerName.endsWith(".markdown")) return "markdown";
  if (lowerName.endsWith(".html") || lowerName.endsWith(".htm")) return "html";
  if (lowerName.endsWith(".txt")) return "text";
  return null;
}

function titleForFileName(name: string, kind: ImportableEntryKind): string {
  if (kind === "markdown") return name.replace(/\.(md|markdown)$/i, "");
  if (kind === "html") return name.replace(/\.html?$/i, "");
  return name.replace(/\.txt$/i, "");
}

/**
 * Split the entries of a loaded ZIP into importable notes and
 * skipped paths, reading the text content of importable entries.
 * Entries whose content cannot be read land in `skipped`.
 */
export async function selectImportableEntries(zip: JSZip): Promise<ZipEntrySelection> {
  const importable: ImportableEntry[] = [];
  const skipped: string[] = [];
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  for (const entry of entries) {
    const name = entry.name.split("/").pop() ?? entry.name;
    const kind = kindForFileName(name.toLowerCase());
    if (name.startsWith(".") || entry.name.includes("__MACOSX") || !kind) {
      skipped.push(entry.name);
      continue;
    }
    try {
      const content = await entry.async("string");
      importable.push({ entryName: entry.name, title: titleForFileName(name, kind), kind, content });
    } catch {
      skipped.push(entry.name);
    }
  }
  return { importable, skipped };
}
