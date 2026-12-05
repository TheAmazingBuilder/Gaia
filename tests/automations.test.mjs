import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_AUTOMATION_DEFINITION,
  MAX_RUNS_PER_EVENT,
  diffTagIds,
  matchesRule,
  normalizeRuleDefinition,
  planAction,
  renderTitleTemplate,
  selectRulesForEvent,
  validateRuleDefinition,
} from "../src/modules/knowledge/domain/automations.ts";

function def(overrides = {}) {
  return {
    ...DEFAULT_AUTOMATION_DEFINITION,
    conditions: { ...DEFAULT_AUTOMATION_DEFINITION.conditions },
    actionConfig: { ...DEFAULT_AUTOMATION_DEFINITION.actionConfig },
    ...overrides,
  };
}

function rule(id, overrides = {}) {
  return { id, enabled: true, definition: def(overrides) };
}

// ── normalizeRuleDefinition ─────────────────────────────────────────────────

test("normalizeRuleDefinition: defaults on empty or broken input", () => {
  assert.deepEqual(normalizeRuleDefinition(null, null), DEFAULT_AUTOMATION_DEFINITION);
  assert.deepEqual(
    normalizeRuleDefinition("not json", 42),
    DEFAULT_AUTOMATION_DEFINITION,
  );
});

test("normalizeRuleDefinition: stored trigger and action columns win", () => {
  const parsed = normalizeRuleDefinition({}, {}, "tag.added", "addTag");
  assert.equal(parsed.trigger, "tag.added");
  assert.equal(parsed.actionType, "addTag");
  assert.equal(normalizeRuleDefinition({}, {}, "nope", "nope").trigger, "note.created");
});

test("normalizeRuleDefinition: repairs conditions and action config", () => {
  const parsed = normalizeRuleDefinition(
    { folderId: " f1 ", tagId: "", titleContains: "abc", priority: "bogus" },
    { title: "Do it", priority: "high", dueInDays: 3.9, folderId: "f2", tagId: "t1" },
    "note.created",
    "createTask",
  );
  assert.deepEqual(parsed.conditions, {
    folderId: "f1",
    tagId: null,
    titleContains: "abc",
    priority: null,
  });
  assert.deepEqual(parsed.actionConfig, {
    title: "Do it",
    priority: "high",
    dueInDays: 3,
    folderId: "f2",
    tagId: "t1",
  });
  // Out-of-range due offsets fall back to no due date.
  assert.equal(
    normalizeRuleDefinition({}, { dueInDays: 9999 }).actionConfig.dueInDays,
    null,
  );
  assert.equal(
    normalizeRuleDefinition({}, { dueInDays: -1 }).actionConfig.dueInDays,
    null,
  );
});

// ── validateRuleDefinition ──────────────────────────────────────────────────

test("validateRuleDefinition: accepts a plain createTask rule", () => {
  assert.equal(
    validateRuleDefinition(
      def({ actionConfig: { ...def().actionConfig, title: "Review" } }),
    ),
    null,
  );
});

test("validateRuleDefinition: rejects inapplicable conditions", () => {
  const taskRule = def({
    trigger: "task.created",
    conditions: { ...def().conditions, folderId: "f1" },
    actionConfig: { ...def().actionConfig, title: "X" },
  });
  assert.equal(
    validateRuleDefinition(taskRule),
    "AUTOMATION_FOLDER_CONDITION_NOT_APPLICABLE",
  );
  const noteRule = def({
    conditions: { ...def().conditions, priority: "high" },
    actionConfig: { ...def().actionConfig, title: "X" },
  });
  assert.equal(
    validateRuleDefinition(noteRule),
    "AUTOMATION_PRIORITY_CONDITION_NOT_APPLICABLE",
  );
});

test("validateRuleDefinition: addTag needs a note trigger and a tag", () => {
  const onTask = def({
    trigger: "task.completed",
    actionType: "addTag",
    actionConfig: { ...def().actionConfig, tagId: "t1" },
  });
  assert.equal(validateRuleDefinition(onTask), "AUTOMATION_ADD_TAG_NEEDS_NOTE_TRIGGER");
  const noTag = def({ actionType: "addTag" });
  assert.equal(validateRuleDefinition(noTag), "AUTOMATION_ACTION_TAG_REQUIRED");
});

test("validateRuleDefinition: create actions need a title template", () => {
  assert.equal(validateRuleDefinition(def()), "AUTOMATION_ACTION_TITLE_REQUIRED");
  assert.equal(
    validateRuleDefinition(def({ actionType: "createNote" })),
    "AUTOMATION_ACTION_TITLE_REQUIRED",
  );
});

// ── diffTagIds ──────────────────────────────────────────────────────────────

test("diffTagIds: added and removed, order preserved", () => {
  assert.deepEqual(diffTagIds(["a", "b"], ["b", "c"]), {
    added: ["c"],
    removed: ["a"],
  });
  assert.deepEqual(diffTagIds([], []), { added: [], removed: [] });
  assert.deepEqual(diffTagIds(["a"], ["a"]), { added: [], removed: [] });
  assert.deepEqual(diffTagIds([], ["x", "y"]), { added: ["x", "y"], removed: [] });
});

// ── matchesRule ─────────────────────────────────────────────────────────────

test("matchesRule: trigger must be equal", () => {
  const d = def({ actionConfig: { ...def().actionConfig, title: "X" } });
  assert.equal(matchesRule(d, { type: "note.created", noteTitle: "Hi" }), true);
  assert.equal(matchesRule(d, { type: "note.updated", noteTitle: "Hi" }), false);
});

test("matchesRule: folder and tag conditions on note triggers", () => {
  const d = def({
    conditions: { ...def().conditions, folderId: "f1", tagId: "t2" },
  });
  const base = { type: "note.created", noteTitle: "N", folderId: "f1", tagIds: ["t1", "t2"] };
  assert.equal(matchesRule(d, base), true);
  assert.equal(matchesRule(d, { ...base, folderId: "f9" }), false);
  assert.equal(matchesRule(d, { ...base, folderId: null }), false);
  assert.equal(matchesRule(d, { ...base, tagIds: ["t1"] }), false);
});

test("matchesRule: tag condition reads the diff on tag triggers", () => {
  const added = def({
    trigger: "tag.added",
    conditions: { ...def().conditions, tagId: "t2" },
  });
  const event = {
    type: "tag.added",
    noteTitle: "N",
    tagIds: ["t1", "t2"],
    addedTagIds: ["t2"],
    removedTagIds: [],
  };
  assert.equal(matchesRule(added, event), true);
  // Tag already carried before this update: not in the added diff.
  assert.equal(matchesRule(added, { ...event, addedTagIds: ["t1"] }), false);

  const removed = def({
    trigger: "tag.removed",
    conditions: { ...def().conditions, tagId: "t2" },
  });
  assert.equal(
    matchesRule(removed, {
      type: "tag.removed",
      noteTitle: "N",
      tagIds: ["t1"],
      addedTagIds: [],
      removedTagIds: ["t2"],
    }),
    true,
  );
});

test("matchesRule: titleContains is case-insensitive, empty matches all", () => {
  const d = def({
    conditions: { ...def().conditions, titleContains: "  ReView " },
  });
  assert.equal(
    matchesRule(d, { type: "note.created", noteTitle: "Weekly REVIEW" }),
    true,
  );
  assert.equal(
    matchesRule(d, { type: "note.created", noteTitle: "Other" }),
    false,
  );
  assert.equal(matchesRule(def(), { type: "note.created", noteTitle: "" }), true);
});

test("matchesRule: priority condition on task triggers", () => {
  const d = def({
    trigger: "task.completed",
    conditions: { ...def().conditions, priority: "high" },
  });
  const event = { type: "task.completed", taskTitle: "T", taskPriority: "high" };
  assert.equal(matchesRule(d, event), true);
  assert.equal(matchesRule(d, { ...event, taskPriority: "low" }), false);
});

test("matchesRule: inapplicable conditions never match (defense in depth)", () => {
  const folderOnTask = def({
    trigger: "task.created",
    conditions: { ...def().conditions, folderId: "f1" },
  });
  assert.equal(
    matchesRule(folderOnTask, { type: "task.created", taskTitle: "T" }),
    false,
  );
  const priorityOnNote = def({
    conditions: { ...def().conditions, priority: "low" },
  });
  assert.equal(
    matchesRule(priorityOnNote, { type: "note.created", noteTitle: "N" }),
    false,
  );
});

// ── selectRulesForEvent ─────────────────────────────────────────────────────

test("selectRulesForEvent: only enabled matching rules, order preserved", () => {
  const rules = [
    rule("a"),
    { ...rule("b"), enabled: false },
    rule("c", { trigger: "note.updated" }),
    rule("d"),
  ];
  const { toRun, skipped } = selectRulesForEvent(rules, {
    type: "note.created",
    noteTitle: "N",
  });
  assert.deepEqual(toRun.map((r) => r.id), ["a", "d"]);
  assert.deepEqual(skipped, []);
});

test("selectRulesForEvent: cap splits overflow into skipped (loop bound)", () => {
  const rules = Array.from({ length: MAX_RUNS_PER_EVENT + 3 }, (_, i) =>
    rule(`r${i}`),
  );
  const { toRun, skipped } = selectRulesForEvent(rules, {
    type: "note.created",
    noteTitle: "N",
  });
  assert.equal(toRun.length, MAX_RUNS_PER_EVENT);
  assert.equal(skipped.length, 3);
  assert.equal(MAX_RUNS_PER_EVENT, 10);
});

// ── planAction / renderTitleTemplate ────────────────────────────────────────

test("renderTitleTemplate: replaces every {title} placeholder", () => {
  assert.equal(
    renderTitleTemplate("Review {title} / {title}", { noteTitle: "Alpha" }),
    "Review Alpha / Alpha",
  );
  assert.equal(renderTitleTemplate("Plain", { taskTitle: "Beta" }), "Plain");
  assert.equal(renderTitleTemplate("{title}", {}), "");
});

test("planAction: createTask links the triggering note, keeps config", () => {
  const d = def({
    actionConfig: {
      ...def().actionConfig,
      title: "Review {title}",
      priority: "high",
      dueInDays: 2,
    },
  });
  assert.deepEqual(
    planAction(d, { type: "note.created", noteId: "n1", noteTitle: "Alpha" }),
    {
      kind: "createTask",
      title: "Review Alpha",
      priority: "high",
      dueInDays: 2,
      noteId: "n1",
    },
  );
  // Task triggers have no note to link.
  assert.equal(
    planAction(d, { type: "task.created", taskId: "t1", taskTitle: "Beta" }).noteId,
    null,
  );
});

test("planAction: createNote keeps folder, addTag needs note and tag", () => {
  const note = def({
    actionType: "createNote",
    actionConfig: { ...def().actionConfig, title: "Follow-up {title}", folderId: "f9" },
  });
  assert.deepEqual(
    planAction(note, { type: "task.completed", taskId: "t1", taskTitle: "Beta" }),
    { kind: "createNote", title: "Follow-up Beta", folderId: "f9" },
  );

  const tag = def({
    trigger: "tag.added",
    actionType: "addTag",
    actionConfig: { ...def().actionConfig, tagId: "t7" },
  });
  assert.deepEqual(
    planAction(tag, { type: "tag.added", noteId: "n1", addedTagIds: ["t1"] }),
    { kind: "addTag", noteId: "n1", tagId: "t7" },
  );
  // No note subject: the plan cannot apply.
  assert.equal(planAction(tag, { type: "tag.added" }), null);
});
