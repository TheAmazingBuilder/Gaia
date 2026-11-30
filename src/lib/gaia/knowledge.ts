// Façade temporaire (migration modulaire) : le code vit désormais dans
// src/modules/knowledge/domain/knowledge.ts. À supprimer après migration
// de tous les consommateurs (Étape 5).
export { buildTree, descendantIds, isDescendantOf, matchCollectionCriteria, tokenize, suggestLinks, isoWeek, dailyNoteTitle, weeklyNoteTitle, weekStart } from "@/modules/knowledge/domain/knowledge";
export type { KnowledgeFolderNode, KnowledgeTagNode, KnowledgeTreeNode, KnowledgeCollectionCriteria, KnowledgeCollectionNote, LinkSuggestionCandidate } from "@/modules/knowledge/domain/knowledge";
