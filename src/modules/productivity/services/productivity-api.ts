import { emitWebhookEvent } from "@/modules/integrations/services/webhooks";
import { runAutomationsForEvent } from "@/modules/knowledge/services/automations";
import "server-only";

import {
  createBookmarkCommand,
  createGoalCommand,
  createHabitCommand,
  createTaskCommand,
  deleteBookmarkCommand,
  deleteGoalCommand,
  deleteHabitCommand,
  deleteTaskCommand,
  listBookmarksQuery,
  listGoalsQuery,
  listHabitsQuery,
  listTasksQuery,
  productivityStatsQuery,
  setHabitCheckCommand,
  updateBookmarkCommand,
  updateGoalCommand,
  updateHabitCommand,
  updateTaskCommand,
  type ProductivityDependencies,
} from "@/modules/productivity/services/productivity";
import {
  createUserBookmark,
  createUserGoal,
  createUserHabit,
  createUserTask,
  deleteUserBookmark,
  deleteUserGoal,
  deleteUserHabit,
  deleteUserTask,
  findUserBookmark,
  findUserGoal,
  findUserHabit,
  findUserTask,
  listUserBookmarks,
  listUserGoals,
  listUserHabits,
  listUserTasks,
  setHabitCheck,
  updateUserBookmark,
  updateUserGoal,
  updateUserHabit,
  updateUserTask,
} from "@/modules/productivity/repositories/productivity";
import { notFound, validationError } from "@/shared/errors/gaia-error";

const deps: ProductivityDependencies = {
  validationError,
  taskNotFound: () => notFound("TASK_NOT_FOUND", "Task not found."),
  habitNotFound: () => notFound("HABIT_NOT_FOUND", "Habit not found."),
  goalNotFound: () => notFound("GOAL_NOT_FOUND", "Goal not found."),
  bookmarkNotFound: () => notFound("BOOKMARK_NOT_FOUND", "Bookmark not found."),
  listTasks: listUserTasks,
  createTask: (userId, data) => createUserTask(userId, data as Parameters<typeof createUserTask>[1]),
  findTask: findUserTask,
  updateTask: (taskId, data) => updateUserTask(taskId, data as Parameters<typeof updateUserTask>[1]),
  deleteTask: deleteUserTask,
  listHabits: listUserHabits,
  createHabit: (userId, data) => createUserHabit(userId, data as Parameters<typeof createUserHabit>[1]),
  findHabit: findUserHabit,
  updateHabit: (habitId, data) => updateUserHabit(habitId, data as Parameters<typeof updateUserHabit>[1]),
  deleteHabit: deleteUserHabit,
  setHabitCheck,
  listGoals: listUserGoals,
  createGoal: (userId, data) => createUserGoal(userId, data as Parameters<typeof createUserGoal>[1]),
  findGoal: findUserGoal,
  updateGoal: (goalId, data) => updateUserGoal(goalId, data as Parameters<typeof updateUserGoal>[1]),
  deleteGoal: deleteUserGoal,
  listBookmarks: listUserBookmarks,
  createBookmark: (userId, data) =>
    createUserBookmark(userId, data as Parameters<typeof createUserBookmark>[1]),
  findBookmark: findUserBookmark,
  updateBookmark: (bookmarkId, data) =>
    updateUserBookmark(bookmarkId, data as Parameters<typeof updateUserBookmark>[1]),
  deleteBookmark: deleteUserBookmark,
};

export function listTasks(userId: string) {
  return listTasksQuery(userId, deps);
}
export async function createTask(userId: string, input: unknown) {
  const result = await createTaskCommand(userId, input, deps);
  void emitWebhookEvent(userId, "task.created", { taskId: result.task.id, title: result.task.title });
  // Module 11 automations (best effort, journaled server-side).
  void runAutomationsForEvent(userId, {
    type: "task.created",
    taskId: result.task.id,
    taskTitle: result.task.title,
    taskPriority: result.task.priority,
  });
  return result;
}
export async function updateTask(userId: string, taskId: string, input: unknown) {
  // Module 11 automations: task.completed fires on the transition
  // to done only, so the pre-update status is captured first.
  const beforeTask = await findUserTask(userId, taskId).catch(() => null);
  const result = await updateTaskCommand(userId, taskId, input, deps);
  if (result.task.status === "done") {
    void emitWebhookEvent(userId, "task.completed", { taskId: result.task.id, title: result.task.title });
    if (beforeTask && beforeTask.status !== "done") {
      void runAutomationsForEvent(userId, {
        type: "task.completed",
        taskId: result.task.id,
        taskTitle: result.task.title,
        taskPriority: result.task.priority,
      });
    }
  }
  return result;
}
export function deleteTask(userId: string, taskId: string) {
  return deleteTaskCommand(userId, taskId, deps);
}
export function listHabits(userId: string) {
  return listHabitsQuery(userId, deps);
}
export function createHabit(userId: string, input: unknown) {
  return createHabitCommand(userId, input, deps);
}
export function updateHabit(userId: string, habitId: string, input: unknown) {
  return updateHabitCommand(userId, habitId, input, deps);
}
export function deleteHabit(userId: string, habitId: string) {
  return deleteHabitCommand(userId, habitId, deps);
}
export function setHabitChecked(userId: string, habitId: string, input: unknown) {
  return setHabitCheckCommand(userId, habitId, input, deps);
}
export function listGoals(userId: string) {
  return listGoalsQuery(userId, deps);
}
export function createGoal(userId: string, input: unknown) {
  return createGoalCommand(userId, input, deps);
}
export function updateGoal(userId: string, goalId: string, input: unknown) {
  return updateGoalCommand(userId, goalId, input, deps);
}
export function deleteGoal(userId: string, goalId: string) {
  return deleteGoalCommand(userId, goalId, deps);
}
export function listBookmarks(userId: string) {
  return listBookmarksQuery(userId, deps);
}
export function createBookmark(userId: string, input: unknown) {
  return createBookmarkCommand(userId, input, deps);
}
export function updateBookmark(userId: string, bookmarkId: string, input: unknown) {
  return updateBookmarkCommand(userId, bookmarkId, input, deps);
}
export function deleteBookmark(userId: string, bookmarkId: string) {
  return deleteBookmarkCommand(userId, bookmarkId, deps);
}
export function productivityStats(userId: string) {
  return productivityStatsQuery(userId, deps);
}
