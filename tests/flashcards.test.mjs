import { test } from "node:test";
import assert from "node:assert/strict";

import {
  filterFlashcardsByDeck,
  flashcardFromBlock,
  flashcardFromSelection,
  isFlashcardDue,
  sortFlashcardsForReview,
  validateFlashcardDraft,
} from "../src/modules/knowledge/domain/flashcards.ts";
import { applyReview } from "../src/modules/knowledge/domain/spaced-repetition.ts";

const toggle = {
  id: "b1",
  type: "toggle",
  text: "What is a liquidity grab?",
  children: [
    { id: "b2", type: "paragraph", text: "A sweep of stops beyond a level." },
    { id: "b3", type: "bullet", text: "Then price reverses." },
  ],
};

test("flashcardFromBlock turns a toggle into question and answer", () => {
  const draft = flashcardFromBlock(toggle);
  assert.equal(draft.question, "What is a liquidity grab?");
  assert.equal(draft.answer, "A sweep of stops beyond a level.\nThen price reverses.");
});

test("flashcardFromBlock returns null without children or text", () => {
  assert.equal(flashcardFromBlock({ id: "x", type: "paragraph", text: "Lonely" }), null);
  assert.equal(flashcardFromBlock({ id: "x", type: "toggle", text: "  ", children: [] }), null);
  assert.equal(
    flashcardFromBlock({
      id: "x",
      type: "toggle",
      text: "Q",
      children: [{ id: "y", type: "paragraph", text: " " }],
    }),
    null,
  );
});

test("flashcardFromSelection uses first block as question and the rest as answer", () => {
  const draft = flashcardFromSelection([
    { id: "a", type: "h2", text: "Order block" },
    { id: "b", type: "paragraph", text: "Last opposing candle before displacement." },
    { id: "c", type: "paragraph", text: "Used as a reaction zone." },
  ]);
  assert.equal(draft.question, "Order block");
  assert.equal(
    draft.answer,
    "Last opposing candle before displacement.\nUsed as a reaction zone.",
  );
  assert.deepEqual(flashcardFromSelection([toggle]), flashcardFromBlock(toggle));
  assert.equal(flashcardFromSelection([]), null);
});

test("validateFlashcardDraft rejects empty or oversized sides", () => {
  assert.equal(validateFlashcardDraft({ question: "Q", answer: "A" }), null);
  assert.equal(validateFlashcardDraft({ question: " ", answer: "A" }), "FLASHCARD_QUESTION_EMPTY");
  assert.equal(validateFlashcardDraft({ question: "Q", answer: "" }), "FLASHCARD_ANSWER_EMPTY");
  assert.equal(
    validateFlashcardDraft({ question: "q".repeat(2001), answer: "A" }),
    "FLASHCARD_QUESTION_TOO_LONG",
  );
});

test("deck filters follow the source note tag and folder", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const cards = [
    { id: "c1", noteId: "n1", nextReviewAt: null, createdAt: now },
    { id: "c2", noteId: "n2", nextReviewAt: new Date("2026-12-10T00:00:00Z"), createdAt: now },
    { id: "c3", noteId: "n3", nextReviewAt: null, createdAt: now },
  ];
  const meta = new Map([
    ["n1", { tagIds: ["ict"], folderId: "f1" }],
    ["n2", { tagIds: ["ict"], folderId: "f2" }],
  ]);
  assert.deepEqual(
    filterFlashcardsByDeck(cards, meta, { tagId: "ict" }, now).map((c) => c.id),
    ["c1", "c2"],
  );
  assert.deepEqual(
    filterFlashcardsByDeck(cards, meta, { folderId: "f2" }, now).map((c) => c.id),
    ["c2"],
  );
  assert.deepEqual(
    filterFlashcardsByDeck(cards, meta, { dueOnly: true }, now).map((c) => c.id),
    ["c1", "c3"],
  );
  assert.equal(isFlashcardDue(cards[0], now), true);
  assert.equal(isFlashcardDue(cards[1], now), false);
});

test("sortFlashcardsForReview puts due cards first, deterministically", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const cards = [
    { id: "later", noteId: "n", nextReviewAt: new Date("2026-12-20T00:00:00Z"), createdAt: now },
    { id: "due-old", noteId: "n", nextReviewAt: new Date("2026-12-01T00:00:00Z"), createdAt: now },
    { id: "never", noteId: "n", nextReviewAt: null, createdAt: now },
    { id: "due-new", noteId: "n", nextReviewAt: new Date("2026-12-03T00:00:00Z"), createdAt: now },
  ];
  assert.deepEqual(
    sortFlashcardsForReview(cards, now).map((c) => c.id),
    ["never", "due-old", "due-new", "later"],
  );
});

test("flashcard scheduling reuses the SM-2 engine of note reviews", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const first = applyReview({ easeFactor: 2.5, intervalDays: 0 }, 2, now);
  assert.equal(first.intervalDays, 1);
  assert.equal(first.mastery, "fragile");
  const second = applyReview(
    { easeFactor: first.easeFactor, intervalDays: first.intervalDays },
    3,
    now,
  );
  assert.equal(second.intervalDays, 6);
  const forgot = applyReview({ easeFactor: 2.5, intervalDays: 6 }, 0, now);
  assert.equal(forgot.intervalDays, 1);
});
