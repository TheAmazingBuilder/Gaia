// Façade temporaire (migration modulaire, Étape 2.4 Editor) : le code vit
// désormais dans src/modules/editor/domain/inline.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { parseInlineSegments, stripInlineMarkers } from "@/modules/editor/domain/inline";
export type { InlineSegment } from "@/modules/editor/domain/inline";
