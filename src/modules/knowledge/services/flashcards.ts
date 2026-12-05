import "server-only";

import { z } from "zod";
import { notFound, validationError } from "@/shared/errors/gaia-error";
import { parseOrThrow } from "@/shared/validation/parse-or-throw";
import { parseJsonStringArray } from "@/modules/editor/domain/json";
import {
  FLASHCARD_MAX_ANSWER,
  FLASHCARD_MAX_QUESTION,
  filterFlashcardsByDeck,
  isFlashcardDue,
  sortFlashcardsForReview,
  validateFlashcardDraft,
} from "@/modules/knowledge/domain/flashcards";
import {
  applyReview,
  isMasteryLevel,
  type ReviewQuality,
} from "@/modules/knowledge/domain/spaced-repetition";
import {
  createFlashcardRecord,
  deleteFlashcardRecord,
  findFlashcardRecord,
  isFlashcardTableMissingError,
  listFlashcardRecords,
  loadFlashcardNoteMeta,
  updateFlashcardReviewRecord,
  type FlashcardRecord,
} from "@/modules/knowledge/repositories/flashcards";
import { findActiveNote } from "@/modules/notes/repositories/notes";
import type { GaiaFlashcard, GaiaFlashcardsResponse } from "@/modules/knowledge/types";

/**
 * Module 11 - Flashcard commands and queries (no AI).
 *
 * Every entry point degrades to { activated: false } while the
 * gaia_flashcards table is missing (operator db push pending), so
 * the app keeps working before activation.
 */

const createInputSchema = z.object({
  noteId: z.string().min(1).max(64),
  blockId: z.string().min(1).max(64).nullable().optional(),
  question: z.string().min(1).max(FLASHCARD_MAX_QUESTION),
  answer: z.string().min(1).max(FLASHCARD_MAX_ANSWER),
});

const reviewInputSchema = z.object({
  quality: z.number().int().min(0).max(3),
});

function toDTO(record: FlashcardRecord, noteTitle: string): GaiaFlashcard {
  return {
    id: record.id,
    noteId: record.noteId,
    noteTitle,
    blockId: record.blockId,
    question: record.question,
    answer: record.answer,
    mastery: isMasteryLevel(record.mastery) ? record.mastery : "fragile",
    lastReviewedAt: record.lastReviewedAt?.toISOString() ?? null,
    nextReviewAt: record.nextReviewAt?.toISOString() ?? null,
    reviewCount: record.reviewCount,
    easeFactor: record.easeFactor,
    intervalDays: record.intervalDays,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

export async function createFlashcard(
  userId: string,
  input: unknown,
): Promise<{ activated: boolean; flashcard: GaiaFlashcard | null }> {
  const parsed = parseOrThrow(createInputSchema, input, validationError);
  const draftError = validateFlashcardDraft(parsed);
  if (draftError) throw validationError("Invalid flashcard.", [{ path: "question", message: draftError }]);
  const note = await findActiveNote(userId, parsed.noteId);
  if (!note) throw notFound("NOTE_NOT_FOUND", "Note not found.");
  try {
    const record = await createFlashcardRecord({
      userId,
      noteId: parsed.noteId,
      blockId: parsed.blockId ?? null,
      question: parsed.question.trim(),
      answer: parsed.answer.trim(),
    });
    return { activated: true, flashcard: toDTO(record, note.title) };
  } catch (error) {
    if (isFlashcardTableMissingError(error)) return { activated: false, flashcard: null };
    throw error;
  }
}

export async function listFlashcards(
  userId: string,
  filter: { tagId?: string | null; folderId?: string | null; dueOnly?: boolean },
): Promise<GaiaFlashcardsResponse> {
  try {
    const [records, notes] = await Promise.all([
      listFlashcardRecords(userId),
      loadFlashcardNoteMeta(userId),
    ]);
    const noteMeta = new Map(
      notes.map((note) => [
        note.id,
        { tagIds: parseJsonStringArray(note.tagIds), folderId: note.folderId },
      ]),
    );
    const titles = new Map(notes.map((note) => [note.id, note.title]));
    const now = new Date();
    const visible = sortFlashcardsForReview(
      filterFlashcardsByDeck(records, noteMeta, filter, now),
      now,
    );
    return {
      activated: true,
      flashcards: visible.map((record) => toDTO(record, titles.get(record.noteId) ?? "")),
      dueCount: records.filter((record) => isFlashcardDue(record, now)).length,
    };
  } catch (error) {
    if (isFlashcardTableMissingError(error)) {
      return { activated: false, flashcards: [], dueCount: 0 };
    }
    throw error;
  }
}

export async function reviewFlashcard(
  userId: string,
  flashcardId: string,
  input: unknown,
): Promise<{ activated: boolean; flashcard: GaiaFlashcard | null }> {
  const parsed = parseOrThrow(reviewInputSchema, input, validationError);
  try {
    const record = await findFlashcardRecord(userId, flashcardId);
    if (!record) throw notFound("FLASHCARD_NOT_FOUND", "Flashcard not found.");
    const now = new Date();
    const result = applyReview(
      { easeFactor: record.easeFactor, intervalDays: record.intervalDays },
      parsed.quality as ReviewQuality,
      now,
    );
    const updated = await updateFlashcardReviewRecord(record.id, {
      mastery: result.mastery,
      intervalDays: result.intervalDays,
      easeFactor: result.easeFactor,
      nextReviewAt: result.nextReviewAt,
      lastReviewedAt: now,
      reviewCount: record.reviewCount + 1,
      updatedAt: now,
    });
    const note = await findActiveNote(userId, record.noteId);
    return { activated: true, flashcard: toDTO(updated, note?.title ?? "") };
  } catch (error) {
    if (isFlashcardTableMissingError(error)) return { activated: false, flashcard: null };
    throw error;
  }
}

export async function deleteFlashcard(
  userId: string,
  flashcardId: string,
): Promise<{ activated: boolean; deleted: boolean }> {
  try {
    const result = await deleteFlashcardRecord(userId, flashcardId);
    if (result.count === 0) throw notFound("FLASHCARD_NOT_FOUND", "Flashcard not found.");
    return { activated: true, deleted: true };
  } catch (error) {
    if (isFlashcardTableMissingError(error)) return { activated: false, deleted: false };
    throw error;
  }
}
