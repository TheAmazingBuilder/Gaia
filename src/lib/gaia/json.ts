// Façade temporaire (migration modulaire, Étape 2.4 Editor) : le code vit
// désormais dans src/modules/editor/domain/json.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { parseJsonStringArray } from "@/modules/editor/domain/json";
