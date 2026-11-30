import test from "node:test";
import assert from "node:assert/strict";

import { searchNotesQuery } from "../src/modules/notes/services/search.ts";

function note(id, title, text, tagIds = []) {
  return {
    id,
    title,
    tagIds: JSON.stringify(tagIds),
    blocks: JSON.stringify([{ id: `${id}-b`, type: "paragraph", text }]),
    updatedAt: new Date("2026-11-29T00:00:00Z"),
  };
}

function fakeDeps(allNotes, tags = []) {
  const calls = [];
  return {
    calls,
    deps: {
      loadFolders: async () => [],
      loadTags: async () => tags,
      searchPage: async (_userId, query, matchingTagIds, skip, take) => {
        calls.push({ query, matchingTagIds, skip, take });
        // Simule le pré-filtre base : contains sur titre/JSON ou tag matché.
        const prefiltered = allNotes.filter(
          (n) =>
            n.title.toLowerCase().includes(query) ||
            n.blocks.toLowerCase().includes(query) ||
            JSON.parse(n.tagIds).some((id) => matchingTagIds.includes(id)),
        );
        return prefiltered.slice(skip, skip + take);
      },
      countMatches: async () => allNotes.length,
      parseBlocks: (raw) => JSON.parse(raw ?? "[]"),
      parseTagIds: (raw) => JSON.parse(raw ?? "[]"),
      textOfBlocks: (blocks) => blocks.map((b) => b.text ?? "").join(" "),
      searchSnippet: (blocks, q) => `snippet:${q}`,
      excerptOf: () => "excerpt",
      tagNamesOf: (ids, allTags) => allTags.filter((t) => ids.includes(t.id)).map((t) => t.name),
      toRow: (n) => ({ id: n.id, title: n.title, updatedAt: n.updatedAt.toISOString() }),
    },
  };
}

test("search returns exact matches with snippets and pagination metadata", async () => {
  const { deps } = fakeDeps([
    note("n1", "Recette de soupe", "des carottes et du bouillon"),
    note("n2", "Journal", "rien à signaler"),
  ]);
  const result = await searchNotesQuery("u1", "soupe", deps);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].id, "n1");
  assert.equal(result.page, 1);
  assert.equal(result.pageSize, 30);
});

test("search re-verifies page rows exactly (JSON key matches are dropped)", async () => {
  // "paragraph" apparaît dans le JSON des blocs (clé type) mais pas dans le texte.
  const { deps } = fakeDeps([note("n1", "Titre", "contenu quelconque")]);
  const result = await searchNotesQuery("u1", "paragraph", deps);
  assert.equal(result.results.length, 0);
});

test("search resolves matching tag names to tag ids for the DB pre-filter", async () => {
  const tags = [{ id: "t1", name: "Cuisine" }];
  const { deps, calls } = fakeDeps([note("n1", "Plat", "texte", ["t1"])], tags);
  const result = await searchNotesQuery("u1", "cuisine", deps);
  assert.deepEqual(calls[0].matchingTagIds, ["t1"]);
  assert.equal(result.results.length, 1);
});

test("search paginates with bounded page size", async () => {
  const many = Array.from({ length: 5 }, (_, i) => note(`n${i}`, `soupe ${i}`, "soupe"));
  const { deps, calls } = fakeDeps(many);
  const page2 = await searchNotesQuery("u1", "soupe", deps, { page: 2, pageSize: 2 });
  assert.equal(page2.results.length, 2);
  assert.equal(calls[0].skip, 2);
  assert.equal(calls[0].take, 2);
  const capped = await searchNotesQuery("u1", "soupe", deps, { pageSize: 5000 });
  assert.equal(capped.pageSize, 100);
});

test("empty query short-circuits without touching the database", async () => {
  const { deps, calls } = fakeDeps([note("n1", "soupe", "soupe")]);
  const result = await searchNotesQuery("u1", "   ", deps);
  assert.deepEqual(result.results, []);
  assert.equal(calls.length, 0);
});
