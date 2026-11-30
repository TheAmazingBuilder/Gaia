import {
  bookmarkInputSchema,
  bookmarkPatchSchema,
  goalInputSchema,
  goalPatchSchema,
  habitCheckSchema,
  habitInputSchema,
  habitPatchSchema,
  taskInputSchema,
  taskPatchSchema,
} from "../schemas/index.ts";
import {
  completionRate,
  dateKeyOf,
  habitStreaks,
  nextRecurrenceDue,
} from "../domain/productivity.ts";
import type {
  GaiaBookmarkDTO,
  GaiaGoalDTO,
  GaiaHabitDTO,
  GaiaProductivityStats,
  GaiaTaskDTO,
} from "@/modules/productivity/types";

/** Parse un input et convertit les problèmes Zod en erreur métier (via deps). */
function parseOrThrow<T>(
  schema: {
    safeParse: (
      input: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: Array<{ path: PropertyKey[]; message: string }> } };
  },
  input: unknown,
  makeValidationError: ProductivityDependencies["validationError"],
): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw makeValidationError(
      "Some fields are invalid.",
      parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return parsed.data;
}

/**
 * Module 6 — services productivité.
 *
 * Les tâches sont indépendantes des checklists de l'éditeur (consigne
 * de Rody). Compléter une tâche récurrente crée automatiquement la
 * prochaine occurrence (P07).
 */

type TaskRecord = {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  dueAt: Date | null;
  recurrence: string;
  noteId: string | null;
  position: number;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type HabitRecord = {
  id: string;
  name: string;
  icon: string | null;
  createdAt: Date;
  checks: { date: string }[];
};

type GoalRecord = {
  id: string;
  title: string;
  description: string;
  target: number | null;
  progress: number;
  unit: string;
  deadline: Date | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

type BookmarkRecord = {
  id: string;
  url: string;
  title: string;
  description: string;
  kind: string;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type ProductivityDependencies = {
  validationError: (
    message: string,
    issues?: { path: string; message: string }[],
  ) => Error;
  taskNotFound: () => Error;
  habitNotFound: () => Error;
  goalNotFound: () => Error;
  bookmarkNotFound: () => Error;
  listTasks: (userId: string) => Promise<TaskRecord[]>;
  createTask: (userId: string, data: Record<string, unknown>) => Promise<TaskRecord>;
  findTask: (userId: string, taskId: string) => Promise<TaskRecord | null>;
  updateTask: (taskId: string, data: Record<string, unknown>) => Promise<TaskRecord>;
  deleteTask: (taskId: string) => Promise<unknown>;
  listHabits: (userId: string) => Promise<HabitRecord[]>;
  createHabit: (userId: string, data: Record<string, unknown>) => Promise<HabitRecord>;
  findHabit: (userId: string, habitId: string) => Promise<HabitRecord | null>;
  updateHabit: (habitId: string, data: Record<string, unknown>) => Promise<HabitRecord>;
  deleteHabit: (habitId: string) => Promise<unknown>;
  setHabitCheck: (userId: string, habitId: string, date: string, checked: boolean) => Promise<unknown>;
  listGoals: (userId: string) => Promise<GoalRecord[]>;
  createGoal: (userId: string, data: Record<string, unknown>) => Promise<GoalRecord>;
  findGoal: (userId: string, goalId: string) => Promise<GoalRecord | null>;
  updateGoal: (goalId: string, data: Record<string, unknown>) => Promise<GoalRecord>;
  deleteGoal: (goalId: string) => Promise<unknown>;
  listBookmarks: (userId: string) => Promise<BookmarkRecord[]>;
  createBookmark: (userId: string, data: Record<string, unknown>) => Promise<BookmarkRecord>;
  findBookmark: (userId: string, bookmarkId: string) => Promise<BookmarkRecord | null>;
  updateBookmark: (bookmarkId: string, data: Record<string, unknown>) => Promise<BookmarkRecord>;
  deleteBookmark: (bookmarkId: string) => Promise<unknown>;
};

function taskToDTO(row: TaskRecord): GaiaTaskDTO {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    dueAt: row.dueAt?.toISOString() ?? null,
    recurrence: row.recurrence,
    noteId: row.noteId,
    position: row.position,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function habitToDTO(row: HabitRecord, today: string): GaiaHabitDTO {
  const checkedDates = row.checks.map((c) => c.date);
  const streaks = habitStreaks(checkedDates, today);
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    checkedDates,
    currentStreak: streaks.current,
    bestStreak: streaks.best,
    createdAt: row.createdAt.toISOString(),
  };
}

function goalToDTO(row: GoalRecord): GaiaGoalDTO {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    target: row.target,
    progress: row.progress,
    unit: row.unit,
    deadline: row.deadline?.toISOString() ?? null,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function bookmarkToDTO(row: BookmarkRecord): GaiaBookmarkDTO {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    description: row.description,
    kind: row.kind,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ── Tâches (P01–P03, P07) ────────────────────────────────────────────────

export async function listTasksQuery(userId: string, deps: ProductivityDependencies) {
  const rows = await deps.listTasks(userId);
  return { tasks: rows.map(taskToDTO) };
}

export async function createTaskCommand(
  userId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const parsed = parseOrThrow(taskInputSchema, input, deps.validationError);
  const row = await deps.createTask(userId, {
    title: parsed.title,
    description: parsed.description ?? "",
    status: parsed.status ?? "todo",
    priority: parsed.priority ?? "medium",
    dueAt: parsed.dueAt ? new Date(parsed.dueAt) : null,
    recurrence: parsed.recurrence ?? "none",
    noteId: parsed.noteId ?? null,
    position: parsed.position ?? 0,
    completedAt: parsed.status === "done" ? new Date() : null,
  });
  return { task: taskToDTO(row) };
}

export async function updateTaskCommand(
  userId: string,
  taskId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findTask(userId, taskId);
  if (!existing) throw deps.taskNotFound();
  const parsed = parseOrThrow(taskPatchSchema, input, deps.validationError);

  const data: Record<string, unknown> = {};
  if (parsed.title !== undefined) data.title = parsed.title;
  if (parsed.description !== undefined) data.description = parsed.description;
  if (parsed.priority !== undefined) data.priority = parsed.priority;
  if (parsed.dueAt !== undefined) data.dueAt = parsed.dueAt ? new Date(parsed.dueAt) : null;
  if (parsed.recurrence !== undefined) data.recurrence = parsed.recurrence;
  if (parsed.noteId !== undefined) data.noteId = parsed.noteId;
  if (parsed.position !== undefined) data.position = parsed.position;

  let nextOccurrence: GaiaTaskDTO | null = null;
  if (parsed.status !== undefined && parsed.status !== existing.status) {
    data.status = parsed.status;
    if (parsed.status === "done") {
      data.completedAt = new Date();
      // P07 : une tâche récurrente complétée engendre la suivante.
      const nextDue = nextRecurrenceDue(existing.recurrence, existing.dueAt);
      if (nextDue) {
        const created = await deps.createTask(userId, {
          title: existing.title,
          description: existing.description,
          status: "todo",
          priority: existing.priority,
          dueAt: nextDue,
          recurrence: existing.recurrence,
          noteId: existing.noteId,
          position: existing.position,
          completedAt: null,
        });
        nextOccurrence = taskToDTO(created);
      }
    } else {
      data.completedAt = null;
    }
  }

  const row = await deps.updateTask(taskId, data);
  return { task: taskToDTO(row), nextOccurrence };
}

export async function deleteTaskCommand(
  userId: string,
  taskId: string,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findTask(userId, taskId);
  if (!existing) throw deps.taskNotFound();
  await deps.deleteTask(taskId);
  return { ok: true };
}

// ── Habitudes (P08) ──────────────────────────────────────────────────────

export async function listHabitsQuery(userId: string, deps: ProductivityDependencies) {
  const rows = await deps.listHabits(userId);
  const today = dateKeyOf(new Date());
  return { habits: rows.map((row) => habitToDTO(row, today)) };
}

export async function createHabitCommand(
  userId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const parsed = parseOrThrow(habitInputSchema, input, deps.validationError);
  const row = await deps.createHabit(userId, {
    name: parsed.name,
    icon: parsed.icon ?? null,
  });
  return { habit: habitToDTO({ ...row, checks: row.checks ?? [] }, dateKeyOf(new Date())) };
}

export async function updateHabitCommand(
  userId: string,
  habitId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findHabit(userId, habitId);
  if (!existing) throw deps.habitNotFound();
  const parsed = parseOrThrow(habitPatchSchema, input, deps.validationError);
  const row = await deps.updateHabit(habitId, {
    ...(parsed.name !== undefined ? { name: parsed.name } : {}),
    ...(parsed.icon !== undefined ? { icon: parsed.icon } : {}),
  });
  return { habit: habitToDTO({ ...row, checks: row.checks ?? [] }, dateKeyOf(new Date())) };
}

export async function deleteHabitCommand(
  userId: string,
  habitId: string,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findHabit(userId, habitId);
  if (!existing) throw deps.habitNotFound();
  await deps.deleteHabit(habitId);
  return { ok: true };
}

export async function setHabitCheckCommand(
  userId: string,
  habitId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findHabit(userId, habitId);
  if (!existing) throw deps.habitNotFound();
  const parsed = parseOrThrow(habitCheckSchema, input, deps.validationError);
  await deps.setHabitCheck(userId, habitId, parsed.date, parsed.checked);
  const habits = await deps.listHabits(userId);
  const updated = habits.find((h) => h.id === habitId);
  return {
    habit: updated ? habitToDTO(updated, dateKeyOf(new Date())) : null,
  };
}

// ── Objectifs (P11) ──────────────────────────────────────────────────────

export async function listGoalsQuery(userId: string, deps: ProductivityDependencies) {
  const rows = await deps.listGoals(userId);
  return { goals: rows.map(goalToDTO) };
}

export async function createGoalCommand(
  userId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const parsed = parseOrThrow(goalInputSchema, input, deps.validationError);
  const row = await deps.createGoal(userId, {
    title: parsed.title,
    description: parsed.description ?? "",
    target: parsed.target ?? null,
    progress: parsed.progress ?? 0,
    unit: parsed.unit ?? "",
    deadline: parsed.deadline ? new Date(parsed.deadline) : null,
    status: parsed.status ?? "active",
  });
  return { goal: goalToDTO(row) };
}

export async function updateGoalCommand(
  userId: string,
  goalId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findGoal(userId, goalId);
  if (!existing) throw deps.goalNotFound();
  const parsed = parseOrThrow(goalPatchSchema, input, deps.validationError);
  const row = await deps.updateGoal(goalId, {
    ...(parsed.title !== undefined ? { title: parsed.title } : {}),
    ...(parsed.description !== undefined ? { description: parsed.description } : {}),
    ...(parsed.target !== undefined ? { target: parsed.target } : {}),
    ...(parsed.progress !== undefined ? { progress: parsed.progress } : {}),
    ...(parsed.unit !== undefined ? { unit: parsed.unit } : {}),
    ...(parsed.deadline !== undefined
      ? { deadline: parsed.deadline ? new Date(parsed.deadline) : null }
      : {}),
    ...(parsed.status !== undefined ? { status: parsed.status } : {}),
  });
  return { goal: goalToDTO(row) };
}

export async function deleteGoalCommand(
  userId: string,
  goalId: string,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findGoal(userId, goalId);
  if (!existing) throw deps.goalNotFound();
  await deps.deleteGoal(goalId);
  return { ok: true };
}

// ── Signets & lectures (P12/P13) ─────────────────────────────────────────

export async function listBookmarksQuery(userId: string, deps: ProductivityDependencies) {
  const rows = await deps.listBookmarks(userId);
  return { bookmarks: rows.map(bookmarkToDTO) };
}

export async function createBookmarkCommand(
  userId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const parsed = parseOrThrow(bookmarkInputSchema, input, deps.validationError);
  const row = await deps.createBookmark(userId, {
    url: parsed.url,
    title: parsed.title ?? "",
    description: parsed.description ?? "",
    kind: parsed.kind ?? "bookmark",
  });
  return { bookmark: bookmarkToDTO(row) };
}

export async function updateBookmarkCommand(
  userId: string,
  bookmarkId: string,
  input: unknown,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findBookmark(userId, bookmarkId);
  if (!existing) throw deps.bookmarkNotFound();
  const parsed = parseOrThrow(bookmarkPatchSchema, input, deps.validationError);
  const row = await deps.updateBookmark(bookmarkId, {
    ...(parsed.url !== undefined ? { url: parsed.url } : {}),
    ...(parsed.title !== undefined ? { title: parsed.title } : {}),
    ...(parsed.description !== undefined ? { description: parsed.description } : {}),
    ...(parsed.kind !== undefined ? { kind: parsed.kind } : {}),
    ...(parsed.read !== undefined ? { readAt: parsed.read ? new Date() : null } : {}),
  });
  return { bookmark: bookmarkToDTO(row) };
}

export async function deleteBookmarkCommand(
  userId: string,
  bookmarkId: string,
  deps: ProductivityDependencies,
) {
  const existing = await deps.findBookmark(userId, bookmarkId);
  if (!existing) throw deps.bookmarkNotFound();
  await deps.deleteBookmark(bookmarkId);
  return { ok: true };
}

// ── Statistiques (P15) ───────────────────────────────────────────────────

export async function productivityStatsQuery(
  userId: string,
  deps: ProductivityDependencies,
): Promise<GaiaProductivityStats> {
  const [tasks, habits, goals, bookmarks] = await Promise.all([
    deps.listTasks(userId),
    deps.listHabits(userId),
    deps.listGoals(userId),
    deps.listBookmarks(userId),
  ]);
  const now = new Date();
  const todayKey = dateKeyOf(now);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const done = tasks.filter((t) => t.status === "done").length;
  const openTasks = tasks.filter((t) => t.status !== "done");
  const overdue = openTasks.filter((t) => t.dueAt && t.dueAt < now).length;
  const dueToday = openTasks.filter(
    (t) => t.dueAt && dateKeyOf(t.dueAt) === todayKey,
  ).length;
  const completedThisWeek = tasks.filter(
    (t) => t.completedAt && t.completedAt >= weekAgo,
  ).length;

  return {
    tasks: {
      total: tasks.length,
      done,
      open: openTasks.length,
      overdue,
      dueToday,
      completedThisWeek,
      completionRate: completionRate(done, tasks.length),
    },
    habits: {
      total: habits.length,
      checkedToday: habits.filter((h) => h.checks.some((c) => c.date === todayKey)).length,
    },
    goals: {
      active: goals.filter((g) => g.status === "active").length,
      done: goals.filter((g) => g.status === "done").length,
    },
    reading: {
      toRead: bookmarks.filter((b) => b.kind === "reading" && !b.readAt).length,
      read: bookmarks.filter((b) => b.kind === "reading" && b.readAt).length,
    },
  };
}
