import { test } from "node:test";
import assert from "node:assert/strict";

import {
  STALE_NOTE_DAYS,
  TODAY_CAPS,
  classifyTasksForToday,
  dayKeyUtc,
  selectDueNotes,
  selectStaleNotes,
  startOfDayUtc,
} from "../src/modules/knowledge/domain/today.ts";

const NOW = new Date("2026-12-05T15:00:00.000Z");
const DAY = 86_400_000;
const daysAgo = (n) => new Date(NOW.getTime() - n * DAY);
const daysAhead = (n) => new Date(NOW.getTime() + n * DAY);

function note(overrides = {}) {
  return {
    id: "n1",
    deletedAt: null,
    nextReviewAt: null,
    lastViewedAt: NOW,
    createdAt: daysAgo(90),
    updatedAt: daysAgo(1),
    ...overrides,
  };
}

function task(overrides = {}) {
  return {
    id: "t1",
    status: "todo",
    dueAt: NOW,
    position: 0,
    createdAt: daysAgo(2),
    ...overrides,
  };
}

test("dayKeyUtc and startOfDayUtc use the UTC day boundary", () => {
  assert.equal(dayKeyUtc(NOW), "2026-12-05");
  assert.equal(startOfDayUtc(NOW).toISOString(), "2026-12-05T00:00:00.000Z");
  assert.equal(
    startOfDayUtc(new Date("2026-12-05T00:00:00.000Z")).toISOString(),
    "2026-12-05T00:00:00.000Z",
  );
});

test("selectDueNotes keeps never-reviewed and past-due notes, drops future and trashed", () => {
  const { notes, total } = selectDueNotes(
    [
      note({ id: "never", nextReviewAt: null }),
      note({ id: "past", nextReviewAt: daysAgo(2) }),
      note({ id: "future", nextReviewAt: daysAhead(3) }),
      note({ id: "trashed", nextReviewAt: null, deletedAt: daysAgo(1) }),
      note({ id: "exact", nextReviewAt: NOW }),
    ],
    NOW,
  );
  assert.equal(total, 3);
  assert.deepEqual(
    notes.map((n) => n.id),
    ["never", "past", "exact"],
  );
});

test("selectDueNotes orders oldest due first, then least recently edited, then id", () => {
  const { notes } = selectDueNotes(
    [
      note({ id: "b", nextReviewAt: daysAgo(1), updatedAt: daysAgo(5) }),
      note({ id: "a", nextReviewAt: daysAgo(1), updatedAt: daysAgo(5) }),
      note({ id: "c", nextReviewAt: daysAgo(1), updatedAt: daysAgo(9) }),
      note({ id: "old", nextReviewAt: daysAgo(10), updatedAt: daysAgo(1) }),
    ],
    NOW,
  );
  assert.deepEqual(
    notes.map((n) => n.id),
    ["old", "c", "a", "b"],
  );
});

test("selectDueNotes caps the list but keeps the real total", () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    note({ id: `n${i}`, nextReviewAt: daysAgo(i + 1) }),
  );
  const { notes, total } = selectDueNotes(many, NOW);
  assert.equal(total, 12);
  assert.equal(notes.length, TODAY_CAPS.dueNotes);
  assert.equal(notes[0].id, "n11");
  assert.deepEqual(selectDueNotes([], NOW), { notes: [], total: 0 });
});

test("selectStaleNotes uses lastViewedAt, falls back to createdAt, excludes trashed", () => {
  const { notes, total } = selectStaleNotes(
    [
      note({ id: "recent", lastViewedAt: daysAgo(3) }),
      note({ id: "stale", lastViewedAt: daysAgo(STALE_NOTE_DAYS + 5) }),
      note({ id: "edge", lastViewedAt: daysAgo(STALE_NOTE_DAYS) }),
      note({ id: "never-old", lastViewedAt: null, createdAt: daysAgo(60) }),
      note({ id: "never-new", lastViewedAt: null, createdAt: daysAgo(2) }),
      note({ id: "trashed", lastViewedAt: daysAgo(90), deletedAt: daysAgo(1) }),
    ],
    NOW,
  );
  assert.equal(total, 3);
  assert.deepEqual(
    notes.map((n) => n.id),
    ["never-old", "stale", "edge"],
  );
});

test("selectStaleNotes honours custom staleDays and cap", () => {
  const many = Array.from({ length: 9 }, (_, i) =>
    note({ id: `s${i}`, lastViewedAt: daysAgo(10 + i) }),
  );
  const { notes, total } = selectStaleNotes(many, NOW, { staleDays: 7, cap: 4 });
  assert.equal(total, 9);
  assert.equal(notes.length, 4);
  assert.equal(notes[0].id, "s8");
  assert.deepEqual(selectStaleNotes([], NOW), { notes: [], total: 0 });
});

test("classifyTasksForToday splits overdue and due-today on the UTC day", () => {
  const result = classifyTasksForToday(
    [
      task({ id: "overdue", dueAt: new Date("2026-12-04T23:59:59.000Z") }),
      task({ id: "midnight", dueAt: new Date("2026-12-05T00:00:00.000Z") }),
      task({ id: "later-today", dueAt: new Date("2026-12-05T23:59:59.000Z") }),
      task({ id: "tomorrow", dueAt: new Date("2026-12-06T00:00:00.000Z") }),
      task({ id: "done", status: "done", dueAt: daysAgo(3) }),
      task({ id: "doing", status: "doing", dueAt: daysAgo(1) }),
      task({ id: "no-date", dueAt: null }),
    ],
    NOW,
  );
  assert.equal(result.overdueTotal, 2);
  assert.deepEqual(
    result.overdue.map((t) => t.id),
    ["doing", "overdue"],
  );
  assert.equal(result.dueTodayTotal, 2);
  assert.deepEqual(
    result.dueToday.map((t) => t.id),
    ["midnight", "later-today"],
  );
});

test("classifyTasksForToday orders by due date, position, creation, id, and caps", () => {
  const sameDue = new Date("2026-12-05T10:00:00.000Z");
  const { dueToday, dueTodayTotal } = classifyTasksForToday(
    [
      task({ id: "b", dueAt: sameDue, position: 2, createdAt: daysAgo(1) }),
      task({ id: "a", dueAt: sameDue, position: 2, createdAt: daysAgo(1) }),
      task({ id: "c", dueAt: sameDue, position: 1, createdAt: daysAgo(3) }),
      task({ id: "d", dueAt: sameDue, position: 2, createdAt: daysAgo(4) }),
    ],
    NOW,
    3,
  );
  assert.equal(dueTodayTotal, 4);
  assert.deepEqual(
    dueToday.map((t) => t.id),
    ["c", "d", "a"],
  );
  assert.deepEqual(classifyTasksForToday([], NOW), {
    overdue: [],
    dueToday: [],
    overdueTotal: 0,
    dueTodayTotal: 0,
  });
});
