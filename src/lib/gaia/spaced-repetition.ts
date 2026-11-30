// Façade temporaire (migration modulaire) : le code vit désormais dans
// src/modules/knowledge/domain/spaced-repetition.ts. À supprimer après
// migration de tous les consommateurs (Étape 5).
export { MASTERY_LEVELS, MASTERY_VALUE, isMasteryLevel, isReviewQuality, masteryFromInterval, applyReview, moveToMastery, isDue, TIME_PERIODS, isTimePeriod, periodOf, moveToPeriod } from "@/modules/knowledge/domain/spaced-repetition";
export type { MasteryLevel, ReviewQuality, ReviewState, ReviewResult, MoveToMasteryResult, TimePeriod, MoveToPeriodResult } from "@/modules/knowledge/domain/spaced-repetition";
