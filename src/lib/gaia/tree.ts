// Façade temporaire (migration modulaire, Étape 2.4 Editor) : le code vit
// désormais dans src/modules/editor/domain/tree.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { ROOT_LIST_ID, childrenListId, columnsListId, getList, findBlock, findBlockLocation, updateList, insertIntoList, removeBlockDeep, updateBlockDeep, moveBlockDeep, visibleFlatBlocks, blockDepth, countBlocksDeep, syncTextAcross, collectSyncedTexts, flattenBlocks, extractHeadings } from "@/modules/editor/domain/tree";
export type { BlockListId, BlockLocation } from "@/modules/editor/domain/tree";
