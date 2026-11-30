// Façade temporaire (migration modulaire, Étape 2.4 Editor) : le code vit
// désormais dans src/modules/editor/domain/text.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { textOfBlocks, wordCountOf, countWords, countChars, readingTimeMinutes, countOpenTodos, excerptOf, searchSnippet } from "@/modules/editor/domain/text";
