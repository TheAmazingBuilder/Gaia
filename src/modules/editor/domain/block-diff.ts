/**
 * Module 7 - C12 : diff bloc par bloc entre brouillon local et version
 * serveur, et fusion selon les choix de l'utilisateur (domaine pur).
 */
import type { GaiaBlock } from "./block-schema.ts";

export interface BlockDiffEntry {
  blockId: string;
  kind: "changed" | "only-local" | "only-server";
  localText: string;
  serverText: string;
}

function flatten(blocks: GaiaBlock[], into = new Map<string, GaiaBlock>()): Map<string, GaiaBlock> {
  for (const block of blocks) {
    into.set(block.id, block);
    if (block.children) flatten(block.children, into);
    if (block.columns) for (const column of block.columns) flatten(column, into);
  }
  return into;
}

function blockSignature(block: GaiaBlock): string {
  const { comments: _c, children: _ch, columns: _co, ...rest } = block;
  return JSON.stringify(rest);
}

export function diffBlocks(local: GaiaBlock[], server: GaiaBlock[]): BlockDiffEntry[] {
  const localMap = flatten(local);
  const serverMap = flatten(server);
  const entries: BlockDiffEntry[] = [];
  for (const [id, localBlock] of localMap) {
    const serverBlock = serverMap.get(id);
    if (!serverBlock) {
      entries.push({ blockId: id, kind: "only-local", localText: localBlock.text, serverText: "" });
    } else if (blockSignature(localBlock) !== blockSignature(serverBlock)) {
      entries.push({ blockId: id, kind: "changed", localText: localBlock.text, serverText: serverBlock.text });
    }
  }
  for (const [id, serverBlock] of serverMap) {
    if (!localMap.has(id)) {
      entries.push({ blockId: id, kind: "only-server", localText: "", serverText: serverBlock.text });
    }
  }
  return entries;
}

/**
 * Fusion : part de la version serveur, substitue les blocs « changed »
 * choisis côté local, ajoute les blocs « only-local » choisis en fin de
 * liste racine, retire les « only-server » refusés.
 */
export function mergeBlocks(
  local: GaiaBlock[],
  server: GaiaBlock[],
  keepLocal: Set<string>,
): GaiaBlock[] {
  const localMap = flatten(local);
  const substitute = (blocks: GaiaBlock[]): GaiaBlock[] =>
    blocks
      .filter((block) => {
        // only-server refusé = présent serveur, absent local, non coché.
        if (!localMap.has(block.id) && !keepLocal.has(block.id)) return false;
        return true;
      })
      .map((block) => {
        const localBlock = localMap.get(block.id);
        const chosen = localBlock && keepLocal.has(block.id) ? localBlock : block;
        return {
          ...chosen,
          children: block.children ? substitute(block.children) : chosen.children,
          columns: block.columns ? block.columns.map((col) => substitute(col)) : chosen.columns,
        };
      });
  const merged = substitute(server);
  const serverIds = new Set(flatten(server).keys());
  for (const block of local) {
    if (!serverIds.has(block.id) && keepLocal.has(block.id)) merged.push(block);
  }
  return merged;
}
