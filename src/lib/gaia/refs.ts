// Façade temporaire (migration modulaire) : le code vit désormais dans
// src/modules/knowledge/repositories/refs.ts. À supprimer après migration
// de tous les consommateurs (Étape 5).
export { GAIA_REF_KINDS, resolveRef, resolveNoteRefs, listRefs } from "@/modules/knowledge/repositories/refs";
export type { GaiaRefHit } from "@/modules/knowledge/repositories/refs";
