import test from "node:test";
import assert from "node:assert/strict";

import {
  createTaskCommand,
  updateTaskCommand,
} from "../src/modules/productivity/services/productivity.ts";

function taskRecord(overrides = {}) {
  return {
    id: "t1",
    title: "Relire la stratégie",
    description: "",
    status: "todo",
    priority: "high",
    dueAt: new Date("2026-11-30T09:00:00.000Z"),
    recurrence: "weekly",
    noteId: null,
    position: 0,
    completedAt: null,
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
    ...overrides,
  };
}

function fakeDeps(existing) {
  const created = [];
  const updates = [];
  let current = existing;
  return {
    created,
    updates,
    deps: {
      validationError: (message) => new Error(message),
      taskNotFound: () => new Error("TASK_NOT_FOUND"),
      habitNotFound: () => new Error("HABIT_NOT_FOUND"),
      goalNotFound: () => new Error("GOAL_NOT_FOUND"),
      bookmarkNotFound: () => new Error("BOOKMARK_NOT_FOUND"),
      listTasks: async () => [current],
      createTask: async (_userId, data) => {
        const row = taskRecord({ id: `t${created.length + 2}`, ...data });
        created.push(row);
        return row;
      },
      findTask: async () => current,
      updateTask: async (_taskId, data) => {
        updates.push(data);
        current = { ...current, ...data };
        return current;
      },
      deleteTask: async () => ({}),
      listHabits: async () => [],
      createHabit: async () => ({}),
      findHabit: async () => null,
      updateHabit: async () => ({}),
      deleteHabit: async () => ({}),
      setHabitCheck: async () => ({}),
      listGoals: async () => [],
      createGoal: async () => ({}),
      findGoal: async () => null,
      updateGoal: async () => ({}),
      deleteGoal: async () => ({}),
      listBookmarks: async () => [],
      createBookmark: async () => ({}),
      findBookmark: async () => null,
      updateBookmark: async () => ({}),
      deleteBookmark: async () => ({}),
    },
  };
}

test("completing a recurring task creates the next occurrence (P07)", async () => {
  const { deps, created, updates } = fakeDeps(taskRecord());
  const result = await updateTaskCommand("u1", "t1", { status: "done" }, deps);
  assert.equal(result.task.status, "done");
  assert.ok(result.task.completedAt);
  assert.equal(created.length, 1);
  assert.equal(created[0].status, "todo");
  assert.equal(created[0].dueAt.toISOString(), "2026-12-07T09:00:00.000Z");
  assert.equal(result.nextOccurrence.dueAt, "2026-12-07T09:00:00.000Z");
  assert.equal(updates[0].status, "done");
});

test("completing a non-recurring task creates nothing (P07)", async () => {
  const { deps, created } = fakeDeps(taskRecord({ recurrence: "none" }));
  const result = await updateTaskCommand("u1", "t1", { status: "done" }, deps);
  assert.equal(created.length, 0);
  assert.equal(result.nextOccurrence, null);
});

test("createTask validates input and defaults (P01)", async () => {
  const { deps, created } = fakeDeps(taskRecord());
  const result = await createTaskCommand("u1", { title: "Nouvelle tâche" }, deps);
  assert.equal(result.task.title, "Nouvelle tâche");
  assert.equal(created[0].status, "todo");
  await assert.rejects(() => createTaskCommand("u1", { title: "" }, deps));
});
