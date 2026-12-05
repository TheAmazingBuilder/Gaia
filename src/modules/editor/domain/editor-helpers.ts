/**
 * Helpers purs de l'éditeur (LOT D2) - extraits de gaia-editor.tsx :
 * brouillon vide, clone profond, statistiques, export Markdown.
 * Aucun état React ici : logique testable unitairement.
 */
import { newBlockId } from "./block-ids.ts";
import { stripInlineMarkers } from "./inline.ts";
import { extractHeadings, flattenBlocks } from "./tree.ts";
import type { GaiaBlock, GaiaBlockType } from "./block-schema.ts";
import type { GaiaNoteProperty } from "@/modules/notes/types";
import type { GaiaRefKind, GaiaT } from "@/modules/editor/components/gaia-shared";
import type { EditorStats } from "@/modules/editor/components/gaia-editor-panels";

export interface DraftState {
  title: string;
  icon: string | null;
  folderId: string | null;
  tagIds: string[];
  favorite: boolean;
  blocks: GaiaBlock[];
  /** Module 1 : couverture (JSON sérialisé, null = aucune). */
  cover: string | null;
  /** Module 1 : objectif d'écriture de la note (mots), null = aucun. */
  wordGoal: number | null;
  /** Module 2 (K13) : propriétés personnalisées. */
  properties: GaiaNoteProperty[];
}

export function emptyDraft(): DraftState {
  return {
    title: "",
    icon: null,
    folderId: null,
    tagIds: [],
    favorite: false,
    blocks: [{ id: newBlockId(), type: "paragraph", text: "" }],
    cover: null,
    wordGoal: null,
    properties: [],
  };
}

/** Clone profond avec nouveaux ids (la copie synchronisée garde son syncId). */
export function cloneBlockDeep(block: GaiaBlock): GaiaBlock {
  const next: GaiaBlock = { ...structuredClone(block), id: newBlockId() };
  if (block.children) next.children = block.children.map(cloneBlockDeep);
  if (block.columns) next.columns = block.columns.map((col) => col.map(cloneBlockDeep));
  return next;
}

export function newSyncId(): string {
  return `sy-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

/** Statistiques avancées (E11) : mots visibles (marqueurs exclus), caractères, etc. */
export function editorStats(blocks: GaiaBlock[]): EditorStats {
  const flat = flattenBlocks(blocks);
  let words = 0;
  let chars = 0;
  for (const block of flat) {
    const text = stripInlineMarkers(block.text);
    if (text.trim() !== "") words += text.trim().split(/\s+/).length;
    chars += text.replace(/\s+/g, "").length;
    if (block.type === "table" && block.rows) {
      for (const row of block.rows) {
        for (const cell of row) {
          if (cell.trim() !== "") words += cell.trim().split(/\s+/).length;
          chars += cell.replace(/\s+/g, "").length;
        }
      }
    }
  }
  const paragraphs = flat.filter((b) =>
    ["paragraph", "bullet", "numbered", "todo", "quote", "callout", "toggle", "synced"].includes(
      b.type,
    ),
  ).length;
  const todos = flat.filter((b) => b.type === "todo");
  return {
    words,
    chars,
    paragraphs,
    headings: extractHeadings(blocks).length,
    todosOpen: todos.filter((b) => !b.checked).length,
    todosTotal: todos.length,
    readingMinutes: Math.max(1, Math.ceil(words / 200)),
  };
}

/** Lignes Markdown d'une liste de blocs (récursif : enfants + colonnes). */
export function blocksToMarkdownLines(blocks: GaiaBlock[], t: GaiaT): string[] {
  const lines: string[] = [];
  const refLabel = (kind: GaiaRefKind) => t(`gaia.refKinds.${kind.toLowerCase()}`);
  const pushChildren = (block: GaiaBlock, depth: number) => {
    if (block.type !== "toggle" && block.type !== "columns" && block.children) {
      lines.push(...blocksToMarkdownLinesDepth(block.children, t, depth + 1));
    }
  };
  const walk = (list: GaiaBlock[], depth: number) => {
    const indent = "  ".repeat(depth);
    for (const block of list) {
      switch (block.type) {
        case "h1":
          lines.push(`${indent}# ${block.text}`, "");
          break;
        case "h2":
          lines.push(`${indent}## ${block.text}`, "");
          break;
        case "h3":
          lines.push(`${indent}### ${block.text}`, "");
          break;
        case "bullet":
          lines.push(`${indent}- ${block.text}`);
          break;
        case "numbered":
          lines.push(`${indent}1. ${block.text}`);
          break;
        case "todo":
          lines.push(`${indent}- [${block.checked ? "x" : " "}] ${block.text}`);
          break;
        case "quote":
          lines.push(`${indent}> ${block.text}`, "");
          break;
        case "callout":
          lines.push(`${indent}> **${(block.tone ?? "info").toUpperCase()}** - ${block.text}`, "");
          break;
        case "code":
          lines.push(`${indent}\`\`\``, block.text, "```", "");
          break;
        case "divider":
          lines.push(`${indent}---`, "");
          break;
        case "image": {
          if (block.src) lines.push(`${indent}![${block.alt ?? block.caption ?? "image"}](${block.src})`);
          if (block.caption) lines.push(`${indent}*${block.caption}*`);
          lines.push("");
          break;
        }
        case "table": {
          const rows = block.rows ?? [];
          if (rows.length > 0) {
            lines.push(`${indent}| ${rows[0]!.join(" | ")} |`);
            lines.push(`${indent}| ${rows[0]!.map(() => "---").join(" | ")} |`);
            for (const row of rows.slice(1)) lines.push(`${indent}| ${row.join(" | ")} |`);
            lines.push("");
          }
          break;
        }
        case "ref": {
          if (block.ref) {
            const kindLabel = refLabel(block.ref.kind);
            const label = block.ref.label ?? kindLabel;
            lines.push(
              `${indent}> **${kindLabel}** - ${label}${block.ref.href ? ` (${block.ref.href})` : ""}`,
              "",
            );
          }
          break;
        }
        case "toggle":
          lines.push(`${indent}**${block.text}**`, "");
          if (block.children) lines.push(...blocksToMarkdownLinesDepth(block.children, t, depth + 1));
          break;
        case "columns":
          for (const col of block.columns ?? []) {
            lines.push(...blocksToMarkdownLinesDepth(col, t, depth));
            lines.push("");
          }
          break;
        case "equation":
          lines.push(`${indent}$$${block.text}$$`, "");
          break;
        case "drawing":
          if (block.src) lines.push(`${indent}![drawing](${block.src})`, "");
          break;
        case "mermaid":
          lines.push(`${indent}\`\`\`mermaid`, block.text, "```", "");
          break;
        case "embed":
          if (block.text.trim() !== "") lines.push(`${indent}[${block.text}](${block.text})`, "");
          break;
        case "file":
          if (block.fileId) lines.push(`${indent}[file: ${block.fileId}]`, "");
          break;
        case "citation": {
          const label = block.citation?.label ?? block.citation?.key;
          if (label) lines.push(`${indent}${label}`, "");
          break;
        }
        case "toc":
          lines.push(`${indent}<!-- table of contents -->`, "");
          break;
        case "synced":
          lines.push(`${indent}${block.text}`, "");
          break;
        default:
          lines.push(`${indent}${block.text}`, "");
      }
      pushChildren(block, depth);
    }
  };
  walk(blocks, 0);
  return lines;
}

function blocksToMarkdownLinesDepth(blocks: GaiaBlock[], t: GaiaT, depth: number): string[] {
  const lines: string[] = [];
  const indent = "  ".repeat(depth);
  for (const block of blocks) {
    const sub = blocksToMarkdownLines([block], t).map((l) =>
      l === "" ? "" : `${indent}${l}`,
    );
    lines.push(...sub);
  }
  return lines;
}

export function blocksToMarkdown(
  title: string,
  blocks: GaiaBlock[],
  t: GaiaT,
): string {
  const lines: string[] = [`# ${title === "" ? t("gaia.shared.untitledNote") : title}`, ""];
  lines.push(...blocksToMarkdownLines(blocks, t));
  return lines.join("\n");
}

export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? "note" : slug;
}

// ── Types de blocs (déplacés depuis gaia-blocks, LOT D2) ─────────────────────

export const TEXT_BLOCK_TYPES: GaiaBlockType[] = [
  "paragraph",
  "h1",
  "h2",
  "h3",
  "bullet",
  "numbered",
  "todo",
  "quote",
  "callout",
  "code",
  "toggle",
  "synced",
];

export const TURN_INTO_TYPES: GaiaBlockType[] = [...TEXT_BLOCK_TYPES];

export function blockTypeLabel(type: GaiaBlockType, t: GaiaT): string {
  if (type === "ref") return t("gaia.refKinds.note");
  return t(`gaia.blockTypes.${type}`);
}

/** Number within the current consecutive run of numbered blocks (per-section). */
export function numberedIndexFor(blocks: GaiaBlock[], index: number): number {
  let n = 0;
  for (let i = index; i >= 0; i--) {
    if (blocks[i].type !== "numbered") break;
    n++;
  }
  return n;
}
