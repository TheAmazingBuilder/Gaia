/**
 * Gaïa - Module 11 : revue quotidienne "Aujourd'hui" (sans IA).
 *
 * Pure, deterministic selection rules for the Today view. No DB, no I/O,
 * no LLM: due reviews reuse the Memory rule (isDue), tasks reuse the
 * productivity day convention (UTC day keys, same as dateKeyOf in the
 * productivity domain), and stale notes are a plain age rule on
 * lastViewedAt (falling back to createdAt for never-viewed notes).
 *
 * Day boundaries are UTC, consistent with the existing productivity
 * stats (dueToday / overdue) and the overview week math. The daily
 * note itself keeps its own definition: it is named in the user's
 * timezone by the periodic-notes mechanism, and the Today service
 * only looks it up, it never renames or recreates it here.
 */
import { isDue } from "@/modules/knowledge/domain/spaced-repetition";

/** A note is "stale" after this many days without being viewed. */
export const STALE_NOTE_DAYS = 30;

/** Maximum items shown per Today section (totals stay uncapped). */
export const TODAY_CAPS = {
  dueNotes: 8,
  flashcards: 5,
  tasks: 8,
  staleNotes: 6,
} as const;

const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" in UTC - same convention as productivity dateKeyOf. */
export function dayKeyUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Midnight UTC at the start of the day containing `now`. */
export function startOfDayUtc(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

export interface TodayNoteInput {
  id: string;
  deletedAt: Date | null;
  nextReviewAt: Date | null;
  lastViewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TodayTaskInput {
  id: string;
  status: string;
  dueAt: Date | null;
  position: number;
  createdAt: Date;
}

function byIdAsc(a: { id: string }, b: { id: string }): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Notes due for SRS review: active notes whose nextReviewAt is null
 * (never reviewed) or in the past - the exact Memory rule. Oldest due
 * first (never-reviewed notes first), then least recently edited,
 * then id, so the order is fully deterministic.
 */
export function selectDueNotes<T extends TodayNoteInput>(
  notes: T[],
  now: Date,
  cap: number = TODAY_CAPS.dueNotes,
): { notes: T[]; total: number } {
  const due = notes.filter(
    (note) => note.deletedAt === null && isDue(note.nextReviewAt, now),
  );
  const dueTime = (note: T): number =>
    note.nextReviewAt === null
      ? Number.NEGATIVE_INFINITY
      : note.nextReviewAt.getTime();
  const sorted = [...due].sort((a, b) => {
    if (dueTime(a) !== dueTime(b)) return dueTime(a) - dueTime(b);
    if (a.updatedAt.getTime() !== b.updatedAt.getTime()) {
      return a.updatedAt.getTime() - b.updatedAt.getTime();
    }
    return byIdAsc(a, b);
  });
  return { notes: sorted.slice(0, Math.max(0, cap)), total: due.length };
}

/**
 * Stale notes: active notes not viewed for at least `staleDays` days.
 * The last-seen instant is lastViewedAt, or createdAt for notes that
 * were never opened (a brand new note is therefore never stale).
 * Oldest last-seen first, then id.
 */
export function selectStaleNotes<T extends TodayNoteInput>(
  notes: T[],
  now: Date,
  options: { staleDays?: number; cap?: number } = {},
): { notes: T[]; total: number } {
  const staleDays = options.staleDays ?? STALE_NOTE_DAYS;
  const cap = options.cap ?? TODAY_CAPS.staleNotes;
  const threshold = now.getTime() - staleDays * DAY_MS;
  const lastSeen = (note: T): number =>
    (note.lastViewedAt ?? note.createdAt).getTime();
  const stale = notes.filter(
    (note) => note.deletedAt === null && lastSeen(note) <= threshold,
  );
  const sorted = [...stale].sort((a, b) => {
    if (lastSeen(a) !== lastSeen(b)) return lastSeen(a) - lastSeen(b);
    return byIdAsc(a, b);
  });
  return { notes: sorted.slice(0, Math.max(0, cap)), total: stale.length };
}

export interface TodayTaskSelection<T> {
  overdue: T[];
  dueToday: T[];
  overdueTotal: number;
  dueTodayTotal: number;
}

/**
 * Open tasks (status other than "done") with a due date, split into
 * overdue (due before today, UTC) and due today (same UTC day).
 * Tasks without a due date and completed tasks are excluded.
 * Order: due date ascending, then board position, then creation, then id.
 */
export function classifyTasksForToday<T extends TodayTaskInput>(
  tasks: T[],
  now: Date,
  cap: number = TODAY_CAPS.tasks,
): TodayTaskSelection<T> {
  const start = startOfDayUtc(now).getTime();
  const end = start + DAY_MS;
  const open = tasks.filter(
    (task) => task.status !== "done" && task.dueAt !== null,
  );
  const byDue = (a: T, b: T): number => {
    const da = (a.dueAt as Date).getTime();
    const db = (b.dueAt as Date).getTime();
    if (da !== db) return da - db;
    if (a.position !== b.position) return a.position - b.position;
    if (a.createdAt.getTime() !== b.createdAt.getTime()) {
      return a.createdAt.getTime() - b.createdAt.getTime();
    }
    return byIdAsc(a, b);
  };
  const overdue = open
    .filter((task) => (task.dueAt as Date).getTime() < start)
    .sort(byDue);
  const dueToday = open
    .filter((task) => {
      const t = (task.dueAt as Date).getTime();
      return t >= start && t < end;
    })
    .sort(byDue);
  const limit = Math.max(0, cap);
  return {
    overdue: overdue.slice(0, limit),
    dueToday: dueToday.slice(0, limit),
    overdueTotal: overdue.length,
    dueTodayTotal: dueToday.length,
  };
}
