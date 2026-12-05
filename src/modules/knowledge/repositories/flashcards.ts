import { db } from "@/shared/database/client";

/**
 * Module 11 - Flashcard persistence.
 *
 * The gaia_flashcards table only exists after the operator runs
 * `npx prisma db push` (see the tranche 2 operator checklist). Until
 * then every query fails with Prisma P2021 ("table does not exist"),
 * and a stale generated client may not even expose the delegate.
 * Both cases are reported as FlashcardTableMissingError so services
 * can degrade to an "à activer" state instead of breaking the app.
 */

export class FlashcardTableMissingError extends Error {
  constructor() {
    super("gaia_flashcards table is not available yet");
    this.name = "FlashcardTableMissingError";
  }
}

export function isFlashcardTableMissingError(error: unknown): boolean {
  if (error instanceof FlashcardTableMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021") return true;
  const message = error instanceof Error ? error.message : "";
  return message.includes("gaia_flashcards") && message.includes("does not exist");
}

export interface FlashcardRecord {
  id: string;
  userId: string;
  noteId: string;
  blockId: string | null;
  question: string;
  answer: string;
  mastery: string;
  lastReviewedAt: Date | null;
  nextReviewAt: Date | null;
  reviewCount: number;
  easeFactor: number;
  intervalDays: number;
  createdAt: Date;
  updatedAt: Date;
}

interface FlashcardDelegate {
  create(args: { data: Record<string, unknown> }): Promise<FlashcardRecord>;
  findMany(args: Record<string, unknown>): Promise<FlashcardRecord[]>;
  findFirst(args: Record<string, unknown>): Promise<FlashcardRecord | null>;
  update(args: Record<string, unknown>): Promise<FlashcardRecord>;
  deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
}

function flashcardDelegate(): FlashcardDelegate {
  const delegate = (db as unknown as { flashcard?: FlashcardDelegate }).flashcard;
  if (!delegate) throw new FlashcardTableMissingError();
  return delegate;
}

async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isFlashcardTableMissingError(error)) throw new FlashcardTableMissingError();
    throw error;
  }
}

export function createFlashcardRecord(data: {
  userId: string;
  noteId: string;
  blockId: string | null;
  question: string;
  answer: string;
}): Promise<FlashcardRecord> {
  return run(() => flashcardDelegate().create({ data }));
}

export function listFlashcardRecords(userId: string): Promise<FlashcardRecord[]> {
  return run(() =>
    flashcardDelegate().findMany({
      where: { userId },
      orderBy: [{ nextReviewAt: "asc" }, { createdAt: "asc" }],
    }),
  );
}

export function findFlashcardRecord(
  userId: string,
  flashcardId: string,
): Promise<FlashcardRecord | null> {
  return run(() =>
    flashcardDelegate().findFirst({ where: { userId, id: flashcardId } }),
  );
}

export function updateFlashcardReviewRecord(
  flashcardId: string,
  data: {
    mastery: string;
    intervalDays: number;
    easeFactor: number;
    nextReviewAt: Date;
    lastReviewedAt: Date;
    reviewCount: number;
    updatedAt: Date;
  },
): Promise<FlashcardRecord> {
  return run(() =>
    flashcardDelegate().update({ where: { id: flashcardId }, data }),
  );
}

export function deleteFlashcardRecord(
  userId: string,
  flashcardId: string,
): Promise<{ count: number }> {
  return run(() =>
    flashcardDelegate().deleteMany({ where: { userId, id: flashcardId } }),
  );
}

export interface FlashcardNoteMetaRecord {
  id: string;
  title: string;
  tagIds: string;
  folderId: string | null;
}

/** Deck metadata (tags + folder) for the notes owning flashcards. */
export async function loadFlashcardNoteMeta(
  userId: string,
): Promise<FlashcardNoteMetaRecord[]> {
  const notes = await db.note.findMany({
    where: { userId, deletedAt: null },
    select: { id: true, title: true, tagIds: true, folderId: true },
  });
  return notes;
}
