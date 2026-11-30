// Façade temporaire (migration modulaire) : le code vit désormais dans
// src/modules/knowledge/domain/graph-layout.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { layoutGraph } from "@/modules/knowledge/domain/graph-layout";
export type { GraphLayoutNode, GraphLayoutEdge, GraphPosition } from "@/modules/knowledge/domain/graph-layout";
