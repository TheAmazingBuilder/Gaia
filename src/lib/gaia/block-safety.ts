// Façade temporaire (migration modulaire, Étape 2.4 Editor) : le code vit
// désormais dans src/modules/editor/domain/block-safety.ts. À supprimer
// après migration de tous les consommateurs (Étape 5).
export { isSafeImageSrc, isSafeEmbedUrl } from "@/modules/editor/domain/block-safety";
