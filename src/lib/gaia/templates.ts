// Façade temporaire (migration modulaire) : le code vit désormais dans
// src/modules/notes/domain/templates.ts. À supprimer après migration de
// tous les consommateurs (Étape 5).
export { builtInTemplates, findBuiltInTemplate } from "@/modules/notes/domain/templates";
export type { GaiaBuiltInTemplate } from "@/modules/notes/domain/templates";
