/**
 * Gaïa - Module 11 (sans IA) : flashcards créées depuis les blocs.
 *
 * Pure functions only - no DB, no I/O, no AI. A flashcard is a
 * question/answer pair extracted from existing blocks:
 *  - a toggle block (or any block with children): the block text is
 *    the question, the flattened text of its children is the answer;
 *  - a multi-block selection: the first block is the question, the
 *    flattened text of the remaining blocks is the answer.
 * Scheduling reuses the simplified SM-2 engine of spaced-repetition.ts
 * (applyReview), exactly like note reviews in Memory.
 */

import { textOfBlocks } from "@/modules/editor/domain/text";
import type { GaiaBlock } from "@/modules/editor/domain/block-schema";
import { isDue } from "@/modules/knowledge/domain/spaced-repetition";

export const FLASHCARD_MAX_QUESTION = 2_000;
export const FLASHCARD_MAX_ANSWER = 10_000;

export interface FlashcardDraft {
  question: string;
  answer: string;
}

/** Minimal SRS-bearing shape used by the deck/review helpers. */
export interface FlashcardReviewState {
  id: string;
  noteId: string;
  nextReviewAt: Date | null;
  createdAt: Date;
}

/** Note metadata needed to resolve decks (a deck is a tag or a folder). */
export interface FlashcardNoteMeta {
  tagIds: string[];
  folderId: string | null;
}

export interface FlashcardDeckFilter {
  tagId?: string | null;
  folderId?: string | null;
  dueOnly?: boolean;
}

function clean(text: string): string {
  return text.trim();
}

/**
 * Extract a flashcard from a single block. Only blocks carrying
 * children can yield both sides on their own (toggles first of all);
 * a lone text block has no answer, so it returns null and the caller
 * should use a selection instead.
 */
export function flashcardFromBlock(block: GaiaBlock): FlashcardDraft | null {
  const question = clean(block.text);
  if (question === "") return null;
  const children = block.children ?? [];
  if (children.length === 0) return null;
  const answer = clean(textOfBlocks(children));
  if (answer === "") return null;
  return { question, answer };
}

/**
 * Extract a flashcard from an ordered multi-block selection: first
 * block = question, remaining blocks = answer. A single selected
 * block delegates to flashcardFromBlock.
 */
export function flashcardFromSelection(blocks: GaiaBlock[]): FlashcardDraft | null {
  if (blocks.length === 0) return null;
  if (blocks.length === 1) return flashcardFromBlock(blocks[0]);
  const question = clean(blocks[0].text);
  if (question === "") return null;
  const answer = clean(textOfBlocks(blocks.slice(1)));
  if (answer === "") return null;
  return { question, answer };
}

/** Returns an error code when the draft is unusable, null when valid. */
export function validateFlashcardDraft(draft: FlashcardDraft): string | null {
  if (clean(draft.question) === "") return "FLASHCARD_QUESTION_EMPTY";
  if (clean(draft.answer) === "") return "FLASHCARD_ANSWER_EMPTY";
  if (draft.question.length > FLASHCARD_MAX_QUESTION) return "FLASHCARD_QUESTION_TOO_LONG";
  if (draft.answer.length > FLASHCARD_MAX_ANSWER) return "FLASHCARD_ANSWER_TOO_LONG";
  return null;
}

/** A flashcard is due when never reviewed or its review date has passed. */
export function isFlashcardDue(
  card: Pick<FlashcardReviewState, "nextReviewAt">,
  now: Date = new Date(),
): boolean {
  return isDue(card.nextReviewAt, now);
}

/**
 * Deck filtering: a card belongs to the deck of its source note.
 * Cards whose note metadata is unknown are dropped when a tag or
 * folder filter is set (they cannot be proven to belong to the deck).
 */
export function filterFlashcardsByDeck<T extends FlashcardReviewState>(
  cards: T[],
  noteMeta: ReadonlyMap<string, FlashcardNoteMeta>,
  filter: FlashcardDeckFilter,
  now: Date = new Date(),
): T[] {
  return cards.filter((card) => {
    if (filter.dueOnly && !isFlashcardDue(card, now)) return false;
    if (filter.tagId) {
      const meta = noteMeta.get(card.noteId);
      if (!meta || !meta.tagIds.includes(filter.tagId)) return false;
    }
    if (filter.folderId) {
      const meta = noteMeta.get(card.noteId);
      if (!meta || meta.folderId !== filter.folderId) return false;
    }
    return true;
  });
}

/**
 * Review order: due cards first (never reviewed first, then oldest
 * due date), then upcoming cards by next review date. Deterministic:
 * createdAt then id break ties.
 */
export function sortFlashcardsForReview<T extends FlashcardReviewState>(
  cards: T[],
  now: Date = new Date(),
): T[] {
  const dueRank = (card: T): number => (isFlashcardDue(card, now) ? 0 : 1);
  const dueTime = (card: T): number =>
    card.nextReviewAt === null ? Number.NEGATIVE_INFINITY : card.nextReviewAt.getTime();
  return [...cards].sort((a, b) => {
    if (dueRank(a) !== dueRank(b)) return dueRank(a) - dueRank(b);
    if (dueTime(a) !== dueTime(b)) return dueTime(a) - dueTime(b);
    if (a.createdAt.getTime() !== b.createdAt.getTime()) {
      return a.createdAt.getTime() - b.createdAt.getTime();
    }
    return a.id.localeCompare(b.id);
  });
}
