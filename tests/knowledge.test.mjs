import test from "node:test";
import assert from "node:assert/strict";

import {
  buildTree,
  descendantIds,
  isDescendantOf,
  matchCollectionCriteria,
} from "../src/modules/knowledge/domain/knowledge.ts";

test("buildTree preserves hierarchy, sorts siblings, and assigns depth", () => {
  const tree = buildTree([
    { id: "b", name: "Beta", parentId: null },
    { id: "child", name: "Child", parentId: "a" },
    { id: "a", name: "Alpha", parentId: null },
  ]);

  assert.deepEqual(tree.map((node) => node.id), ["a", "b"]);
  assert.equal(tree[0].children[0].id, "child");
  assert.equal(tree[0].depth, 0);
  assert.equal(tree[0].children[0].depth, 1);
});

test("buildTree promotes orphaned folders instead of dropping them", () => {
  const tree = buildTree([
    { id: "orphan", name: "Orphan", parentId: "missing-parent" },
    { id: "valid", name: "Valid", parentId: null },
  ]);

  assert.deepEqual(tree.map((node) => node.id), ["orphan", "valid"]);
  assert.equal(tree.length, 2);
});

test("buildTree breaks parent cycles deterministically and keeps every node", () => {
  const tree = buildTree([
    { id: "b", name: "Beta", parentId: "a" },
    { id: "a", name: "Alpha", parentId: "b" },
  ]);

  assert.equal(tree.length, 1);
  assert.equal(tree[0].id, "a");
  assert.equal(tree[0].children[0].id, "b");
  assert.deepEqual(descendantIds(tree, "a"), ["a", "b"]);
});

test("isDescendantOf detects direct and transitive descendants", () => {
  const folders = [
    { id: "root", parentId: null },
    { id: "child", parentId: "root" },
    { id: "grandchild", parentId: "child" },
  ];

  assert.equal(isDescendantOf(folders, "child", "root"), true);
  assert.equal(isDescendantOf(folders, "grandchild", "root"), true);
  assert.equal(isDescendantOf(folders, "root", "grandchild"), false);
});

test("isDescendantOf treats an existing cycle conservatively", () => {
  const folders = [
    { id: "a", parentId: "b" },
    { id: "b", parentId: "a" },
  ];

  assert.equal(isDescendantOf(folders, "a", "unrelated"), true);
});

test("matchCollectionCriteria applies folder descendants and all requested tags", () => {
  const note = {
    folderId: "child-folder",
    tagIds: ["tag-a", "tag-b"],
    mastery: "advanced",
    favorite: false,
    title: "Database isolation",
    text: "PostgreSQL row-level security",
    properties: [{ key: "status", value: "reviewed" }],
  };

  assert.equal(matchCollectionCriteria(note, {
    folderId: "root-folder",
    tagIds: ["tag-a", "tag-b"],
  }, ["child-folder"]), true);
  assert.equal(matchCollectionCriteria(note, {
    folderId: "root-folder",
    tagIds: ["tag-a", "missing-tag"],
  }, ["child-folder"]), false);
});

test("matchCollectionCriteria respects favorite=false, text search, mastery and properties", () => {
  const note = {
    folderId: null,
    tagIds: [],
    mastery: "advanced",
    favorite: false,
    title: "Database isolation",
    text: "PostgreSQL row-level security",
    properties: [{ key: "Status", value: "reviewed" }],
  };

  assert.equal(matchCollectionCriteria(note, { favorite: false }), true);
  assert.equal(matchCollectionCriteria(note, { favorite: true }), false);
  assert.equal(matchCollectionCriteria(note, { q: "POSTGRESQL" }), true);
  assert.equal(matchCollectionCriteria(note, { mastery: "advanced" }), true);
  assert.equal(matchCollectionCriteria(note, {
    properties: [{ key: "status", value: "reviewed" }],
  }), true);
  assert.equal(matchCollectionCriteria(note, {
    properties: [{ key: "status", value: "draft" }],
  }), false);
});


import {
  dailyNoteTitle,
  isValidDateString,
  isoWeek,
  shiftDateString,
  suggestLinks,
  tokenize,
  weekDayDateStrings,
  weekStart,
  weeklyNoteTitle,
} from "../src/modules/knowledge/domain/knowledge.ts";

test("isValidDateString accepts real dates and rejects malformed ones", () => {
  assert.equal(isValidDateString("2026-11-30"), true);
  assert.equal(isValidDateString("2026-02-29"), false);
  assert.equal(isValidDateString("2026-13-01"), false);
  assert.equal(isValidDateString("30/11/2026"), false);
  assert.equal(isValidDateString(20261130), false);
  assert.equal(isValidDateString(undefined), false);
});

test("shiftDateString moves across month and year boundaries", () => {
  assert.equal(shiftDateString("2026-11-30", 1), "2026-12-01");
  assert.equal(shiftDateString("2026-01-01", -1), "2025-12-31");
  assert.equal(shiftDateString("2026-11-30", 7), "2026-12-07");
  assert.equal(shiftDateString("2026-11-30", 0), "2026-11-30");
});

test("weekDayDateStrings returns Monday to Sunday of the containing week", () => {
  // 2026-11-30 is a Monday.
  assert.deepEqual(weekDayDateStrings("2026-11-30"), [
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ]);
  // Sunday 2026-11-29 belongs to the week starting Monday 2026-11-23.
  assert.equal(weekDayDateStrings("2026-11-29")[0], "2026-11-23");
  assert.equal(weekDayDateStrings("2026-11-29")[6], "2026-11-29");
});

test("tokenize removes accents, stopwords and duplicate terms", () => {
  assert.deepEqual(
    tokenize("Élévation de PostgreSQL avec transactions PostgreSQL"),
    ["elevation", "postgresql", "transactions"],
  );
});

test("suggestLinks ranks shared title/body terms and tags deterministically", () => {
  const suggestions = suggestLinks(
    {
      title: "Database Design",
      text: "PostgreSQL transactions",
      tagIds: ["database"],
    },
    [
      { id: "tagged", title: "Database Indexes", text: "Query planner", tagIds: ["database"] },
      { id: "untagged", title: "Database Indexes", text: "Query planner", tagIds: [] },
      { id: "weak", title: "PostgreSQL", text: "Transactions", tagIds: [] },
    ],
  );

  assert.deepEqual(suggestions, [
    { id: "tagged", score: 5, sharedWords: ["database"] },
    { id: "untagged", score: 3, sharedWords: ["database"] },
  ]);
});

test("suggestLinks uses stable id ordering for equal scores and respects limit", () => {
  const suggestions = suggestLinks(
    { title: "Database Design", text: "", tagIds: [] },
    [
      { id: "z-note", title: "Database Index", text: "", tagIds: [] },
      { id: "a-note", title: "Database Schema", text: "", tagIds: [] },
    ],
    1,
  );

  assert.deepEqual(suggestions.map((item) => item.id), ["a-note"]);
});

test("ISO week calculation handles year boundaries", () => {
  assert.deepEqual(isoWeek(new Date(2021, 0, 1, 12)), { year: 2020, week: 53 });
  assert.deepEqual(isoWeek(new Date(2026, 0, 1, 12)), { year: 2026, week: 1 });
  assert.equal(weeklyNoteTitle(new Date(2026, 10, 29, 12)), "Week 48 · 2026");
});

test("daily note title respects the requested timezone near midnight", () => {
  assert.equal(
    dailyNoteTitle(new Date("2026-11-29T03:00:00.000Z"), "America/Toronto"),
    "2026-11-28",
  );
});

test("weekStart returns Monday at local midnight", () => {
  const monday = weekStart(new Date(2026, 10, 29, 15, 30));
  assert.equal(monday.getFullYear(), 2026);
  assert.equal(monday.getMonth(), 10);
  assert.equal(monday.getDate(), 23);
  assert.equal(monday.getDay(), 1);
  assert.equal(monday.getHours(), 0);
});
