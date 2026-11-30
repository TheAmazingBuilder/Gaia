// Façade temporaire (migration modulaire, Étape 2.4 Editor) : le code vit
// désormais dans src/modules/editor/domain/block-serialization.ts. À
// supprimer après migration de tous les consommateurs (Étape 5).
export { normalizeBlocks, parseStoredBlocks, parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
