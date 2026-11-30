/**
 * Module 8 - I01 : conversion Markdown → blocs Gaïa (inverse de
 * blocksToMarkdown). Domaine pur, testable sans base.
 *
 * Couvre : titres #–###, paragraphes, listes (puces, numérotées, cases à
 * cocher), citations, blocs de code, séparateurs, tableaux GFM, images.
 * Le texte inline garde le Markdown (**gras**, *italique*, `code`, liens)
 * tel que l'éditeur l'affiche déjà. Les wikilinks Obsidian [[Titre]] sont
 * convertis en texte simple ici ; la résolution en références se fait dans
 * le service d'import (elle exige l'accès aux notes existantes).
 */
import { newBlockId } from "./block-ids.ts";
import type { GaiaBlock } from "./block-schema.ts";

const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^\s*[-*+]\s+(.*)$/;
const TODO = /^\s*[-*+]\s+\[( |x|X)\]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;
const FENCE = /^```(\w*)\s*$/;
const HR = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const IMAGE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)\s*$/;
const TABLE_ROW = /^\|.*\|\s*$/;
const TABLE_SEP = /^\|?[\s:|-]+\|?\s*$/;

function stripWikilinks(text: string): string {
  return text.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, target: string, alias?: string) =>
    alias ?? target,
  );
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

export function markdownToBlocks(markdown: string): GaiaBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: GaiaBlock[] = [];
  let i = 0;

  const push = (block: Omit<GaiaBlock, "id">) => {
    blocks.push({ id: newBlockId(), ...block });
  };

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // clôture
      push({ type: "code", text: body.join("\n") });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const level = Math.min(heading[1].length, 3);
      push({ type: `h${level}` as GaiaBlock["type"], text: stripWikilinks(heading[2].trim()) });
      i += 1;
      continue;
    }

    if (HR.test(line)) {
      push({ type: "divider", text: "" });
      i += 1;
      continue;
    }

    const image = IMAGE.exec(line.trim());
    if (image) {
      push({ type: "image", text: "", src: image[2], alt: image[1] });
      i += 1;
      continue;
    }

    if (TABLE_ROW.test(line.trim()) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1].trim())) {
      const rows: string[][] = [splitTableRow(line)];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i].trim())) {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      push({ type: "table", text: "", rows });
      continue;
    }

    const todo = TODO.exec(line);
    if (todo) {
      push({ type: "todo", text: stripWikilinks(todo[2].trim()), checked: todo[1].toLowerCase() === "x" });
      i += 1;
      continue;
    }

    const bullet = BULLET.exec(line);
    if (bullet) {
      push({ type: "bullet", text: stripWikilinks(bullet[1].trim()) });
      i += 1;
      continue;
    }

    const numbered = NUMBERED.exec(line);
    if (numbered) {
      push({ type: "numbered", text: stripWikilinks(numbered[1].trim()) });
      i += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) {
        body.push(QUOTE.exec(lines[i])![1]);
        i += 1;
      }
      push({ type: "quote", text: stripWikilinks(body.join("\n").trim()) });
      continue;
    }

    // Paragraphe : lignes consécutives jusqu'à une ligne vide ou un bloc.
    const body: string[] = [line.trim()];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !HEADING.test(lines[i]) &&
      !BULLET.test(lines[i]) &&
      !NUMBERED.test(lines[i]) &&
      !QUOTE.test(lines[i]) &&
      !FENCE.test(lines[i]) &&
      !HR.test(lines[i]) &&
      !TABLE_ROW.test(lines[i].trim())
    ) {
      body.push(lines[i].trim());
      i += 1;
    }
    push({ type: "paragraph", text: stripWikilinks(body.join(" ")) });
  }

  if (blocks.length === 0) push({ type: "paragraph", text: "" });
  return blocks;
}

/** Titre déduit : premier titre # du document, sinon null. */
export function markdownTitle(markdown: string): string | null {
  const match = /^#\s+(.+)$/m.exec(markdown);
  return match ? stripWikilinks(match[1].trim()) : null;
}
