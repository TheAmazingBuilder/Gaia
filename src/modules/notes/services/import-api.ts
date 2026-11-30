/**
 * Module 8 — imports (I01 Markdown, I04 HTML, I02/I03 ZIP Notion/Obsidian,
 * I05 DOCX et I06 PDF via conversion de fichier).
 * Tout passe par createNote : mêmes validations que la création manuelle.
 */
import TurndownService from "turndown";
import JSZip from "jszip";
import { markdownTitle, markdownToBlocks } from "@/modules/editor/domain/markdown-import";
import { createNote } from "@/modules/notes/services/notes-write";
import { db } from "@/shared/database/client";
import { downloadFromStorage, getStorageClient, isStorageConfigured } from "@/shared/storage/storage";

const turndown = new TurndownService({ headingStyle: "atx", codeBlockStyle: "fenced" });

export function htmlToMarkdown(html: string): string {
  return turndown.turndown(html);
}

export interface ImportResult {
  noteId: string;
  title: string;
}

export async function importMarkdownNote(
  userId: string,
  markdown: string,
  options: { title?: string; folderId?: string | null } = {},
): Promise<ImportResult> {
  const title = (options.title ?? markdownTitle(markdown) ?? "Imported note").slice(0, 200);
  const result = await createNote(userId, {
    title,
    folderId: options.folderId ?? undefined,
    blocks: markdownToBlocks(markdown),
  });
  return { noteId: result.note.id, title };
}

export async function importHtmlNote(
  userId: string,
  html: string,
  options: { title?: string; folderId?: string | null } = {},
): Promise<ImportResult> {
  return importMarkdownNote(userId, htmlToMarkdown(html), options);
}

export async function importTextNote(
  userId: string,
  text: string,
  options: { title?: string; folderId?: string | null } = {},
): Promise<ImportResult> {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
  const markdown = paragraphs.join("\n\n");
  return importMarkdownNote(userId, markdown, options);
}

export interface ZipImportReport {
  imported: ImportResult[];
  skipped: string[];
}

/**
 * I02/I03 : import d'un ZIP (vault Obsidian, export Notion). Chaque .md
 * devient une note (titre = nom de fichier sans extension), chaque .html
 * est converti. Les wikilinks deviennent du texte : les mentions non liées
 * (K03) proposent ensuite la liaison par titre.
 */
export async function importZipArchive(userId: string, data: ArrayBuffer): Promise<ZipImportReport> {
  const zip = await JSZip.loadAsync(data);
  const imported: ImportResult[] = [];
  const skipped: string[] = [];
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  for (const entry of entries) {
    const name = entry.name.split("/").pop() ?? entry.name;
    const lower = name.toLowerCase();
    if (name.startsWith(".") || entry.name.includes("__MACOSX")) {
      skipped.push(entry.name);
      continue;
    }
    try {
      if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
        const content = await entry.async("string");
        imported.push(
          await importMarkdownNote(userId, content, { title: name.replace(/\.(md|markdown)$/i, "") }),
        );
      } else if (lower.endsWith(".html") || lower.endsWith(".htm")) {
        const content = await entry.async("string");
        imported.push(await importHtmlNote(userId, content, { title: name.replace(/\.html?$/i, "") }));
      } else if (lower.endsWith(".txt")) {
        const content = await entry.async("string");
        imported.push(await importTextNote(userId, content, { title: name.replace(/\.txt$/i, "") }));
      } else {
        skipped.push(entry.name);
      }
    } catch {
      skipped.push(entry.name);
    }
  }
  return { imported, skipped };
}

/**
 * I05/I06 : convertit un fichier déjà téléversé en note éditable.
 * DOCX via mammoth (HTML → Markdown → blocs), PDF via le texte extrait
 * (couche texte/OCR déjà indexée), texte brut via paragraphes.
 */
export async function convertFileToNote(userId: string, fileId: string): Promise<ImportResult> {
  const file = await db.gaiaFile.findFirst({ where: { id: fileId, userId } });
  if (!file) throw new Error("FILE_NOT_FOUND");
  const title = file.name.replace(/\.[^.]+$/, "").slice(0, 200);
  const lower = file.name.toLowerCase();

  if (lower.endsWith(".pdf")) {
    if (!file.ocrText || file.ocrText.trim() === "") throw new Error("NO_EXTRACTED_TEXT");
    return importTextNote(userId, file.ocrText, { title });
  }

  if (!isStorageConfigured()) throw new Error("STORAGE_NOT_CONFIGURED");
  const client = getStorageClient();
  if (!client) throw new Error("STORAGE_NOT_CONFIGURED");
  const downloaded = await downloadFromStorage(client, file.storagePath);
  if (!downloaded.ok) throw new Error("DOWNLOAD_FAILED");
  const bytes = await downloaded.blob.arrayBuffer();

  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const { value: html } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
    return importHtmlNote(userId, html, { title });
  }
  if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
    return importMarkdownNote(userId, Buffer.from(bytes).toString("utf8"), { title });
  }
  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    return importHtmlNote(userId, Buffer.from(bytes).toString("utf8"), { title });
  }
  if (lower.endsWith(".txt") || file.mimeType.startsWith("text/")) {
    return importTextNote(userId, Buffer.from(bytes).toString("utf8"), { title });
  }
  throw new Error("UNSUPPORTED_FILE_TYPE");
}
