import test from "node:test";
import assert from "node:assert/strict";

import {
  buildTree,
  descendantIds,
  isDescendantOf,
  matchCollectionCriteria,
} from "../src/lib/gaia/knowledge.ts";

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
