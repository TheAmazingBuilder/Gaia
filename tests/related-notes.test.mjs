import { test } from "node:test";
import assert from "node:assert/strict";

import { rankRelatedNotes } from "../src/modules/knowledge/domain/related-notes.ts";

const source = {
  id: "src",
  title: "PostgreSQL transactions",
  text: "isolation levels and locking",
  tagIds: ["db"],
  folderId: "f1",
};

test("rankRelatedNotes ranks a note sharing rare terms above a generic one", () => {
  const ranked = rankRelatedNotes(source, [
    { id: "rare", title: "PostgreSQL locking", text: "isolation", tagIds: [], folderId: null },
    { id: "generic", title: "Cooking recipes", text: "levels of spice", tagIds: [], folderId: null },
  ]);
  assert.equal(ranked[0].id, "rare");
  assert.ok(ranked[0].score > (ranked[1]?.score ?? 0));
  assert.ok(ranked[0].sharedWords.includes("postgresql"));
});

test("rankRelatedNotes adds tag, folder and common-neighbour bonuses with reasons", () => {
  const neighbors = new Map([
    ["src", new Set(["n1", "n2"])],
    ["cand", new Set(["n1"])],
  ]);
  const ranked = rankRelatedNotes(
    source,
    [{ id: "cand", title: "PostgreSQL", text: "", tagIds: ["db"], folderId: "f1" }],
    neighbors,
  );
  assert.equal(ranked.length, 1);
  assert.deepEqual(ranked[0].sharedTagIds, ["db"]);
  assert.equal(ranked[0].sameFolder, true);
  assert.deepEqual(ranked[0].commonNeighborIds, ["n1"]);
  assert.ok(ranked[0].score >= 8 + 6 + 10);
});

test("rankRelatedNotes drops notes with no shared word, tag or neighbour", () => {
  const ranked = rankRelatedNotes(source, [
    { id: "unrelated", title: "Gardening", text: "tomatoes and basil", tagIds: [], folderId: "f1" },
  ]);
  assert.deepEqual(ranked, []);
});

test("rankRelatedNotes is deterministic and respects the limit", () => {
  const candidates = [
    { id: "b-note", title: "PostgreSQL", text: "", tagIds: [], folderId: null },
    { id: "a-note", title: "PostgreSQL", text: "", tagIds: [], folderId: null },
  ];
  const ranked = rankRelatedNotes(source, candidates, new Map(), 1);
  assert.deepEqual(ranked.map((item) => item.id), ["a-note"]);
});

test("rankRelatedNotes returns nothing for empty candidates or empty source", () => {
  assert.deepEqual(rankRelatedNotes(source, []), []);
  const ranked = rankRelatedNotes(
    { id: "x", title: "", text: "", tagIds: [], folderId: null },
    [{ id: "y", title: "PostgreSQL", text: "", tagIds: [], folderId: null }],
  );
  assert.deepEqual(ranked, []);
});
