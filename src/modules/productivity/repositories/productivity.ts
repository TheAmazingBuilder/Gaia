import { db } from "@/shared/database/client";

/** Module 6 — accès base productivité (tâches, habitudes, objectifs, signets). */

export type TaskCreateData = {
  title: string;
  description?: string;
  status?: string;
  priority?: string;
  dueAt?: Date | null;
  recurrence?: string;
  noteId?: string | null;
  position?: number;
};

export type TaskPatchData = TaskCreateData & { completedAt?: Date | null };

export function listUserTasks(userId: string) {
  return db.gaiaTask.findMany({
    where: { userId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    take: 500,
  });
}

export function createUserTask(userId: string, data: TaskCreateData) {
  return db.gaiaTask.create({ data: { userId, ...data } });
}

export function findUserTask(userId: string, taskId: string) {
  return db.gaiaTask.findFirst({ where: { id: taskId, userId } });
}

export function updateUserTask(taskId: string, data: TaskPatchData) {
  return db.gaiaTask.update({ where: { id: taskId }, data });
}

export function deleteUserTask(taskId: string) {
  return db.gaiaTask.delete({ where: { id: taskId } });
}

export function listUserHabits(userId: string) {
  return db.habit.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { checks: { orderBy: { date: "asc" }, select: { date: true } } },
  });
}

export function createUserHabit(userId: string, data: { name: string; icon?: string | null }) {
  return db.habit.create({
    data: { userId, ...data },
    include: { checks: { orderBy: { date: "asc" }, select: { date: true } } },
  });
}

export function findUserHabit(userId: string, habitId: string) {
  return db.habit.findFirst({
    where: { id: habitId, userId },
    include: { checks: { orderBy: { date: "asc" }, select: { date: true } } },
  });
}

export function updateUserHabit(habitId: string, data: { name?: string; icon?: string | null }) {
  return db.habit.update({
    where: { id: habitId },
    data,
    include: { checks: { orderBy: { date: "asc" }, select: { date: true } } },
  });
}

export function deleteUserHabit(habitId: string) {
  return db.habit.delete({ where: { id: habitId } });
}

export function setHabitCheck(userId: string, habitId: string, date: string, checked: boolean) {
  if (checked) {
    return db.habitCheck.upsert({
      where: { habitId_date: { habitId, date } },
      create: { userId, habitId, date },
      update: {},
    });
  }
  return db.habitCheck.deleteMany({ where: { habitId, date } });
}

export type GoalCreateData = {
  title: string;
  description?: string;
  target?: number | null;
  progress?: number;
  unit?: string;
  deadline?: Date | null;
  status?: string;
};

export function listUserGoals(userId: string) {
  return db.goal.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 200 });
}

export function createUserGoal(userId: string, data: GoalCreateData) {
  return db.goal.create({ data: { userId, ...data } });
}

export function findUserGoal(userId: string, goalId: string) {
  return db.goal.findFirst({ where: { id: goalId, userId } });
}

export function updateUserGoal(goalId: string, data: Partial<GoalCreateData>) {
  return db.goal.update({ where: { id: goalId }, data });
}

export function deleteUserGoal(goalId: string) {
  return db.goal.delete({ where: { id: goalId } });
}

export type BookmarkCreateData = {
  url: string;
  title?: string;
  description?: string;
  kind?: string;
};

export type BookmarkPatchData = Partial<BookmarkCreateData> & { readAt?: Date | null };

export function listUserBookmarks(userId: string) {
  return db.bookmark.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 500 });
}

export function createUserBookmark(userId: string, data: BookmarkCreateData) {
  return db.bookmark.create({ data: { userId, ...data } });
}

export function findUserBookmark(userId: string, bookmarkId: string) {
  return db.bookmark.findFirst({ where: { id: bookmarkId, userId } });
}

export function updateUserBookmark(bookmarkId: string, data: BookmarkPatchData) {
  return db.bookmark.update({ where: { id: bookmarkId }, data });
}

export function deleteUserBookmark(bookmarkId: string) {
  return db.bookmark.delete({ where: { id: bookmarkId } });
}
