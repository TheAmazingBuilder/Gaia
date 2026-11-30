import test from "node:test";
import assert from "node:assert/strict";

import {
  blocksToMarkdown,
  cloneBlockDeep,
  editorStats,
  emptyDraft,
  slugify,
} from "../src/modules/editor/domain/editor-helpers.ts";

const t = (key) => key;

test("emptyDraft starts with a single empty paragraph", () => {
  const draft = emptyDraft();
  assert.equal(draft.title, "");
  assert.equal(draft.blocks.length, 1);
  assert.equal(draft.blocks[0].type, "paragraph");
  assert.deepEqual(draft.tagIds, []);
  assert.deepEqual(draft.properties, []);
});

test("cloneBlockDeep assigns fresh ids but keeps syncId", () => {
  const original = {
    id: "b1",
    type: "synced",
    text: "partagé",
    syncId: "sy-1",
    children: [{ id: "b2", type: "paragraph", text: "enfant" }],
  };
  const copy = cloneBlockDeep(original);
  assert.notEqual(copy.id, "b1");
  assert.equal(copy.syncId, "sy-1");
  assert.notEqual(copy.children[0].id, "b2");
  assert.equal(copy.children[0].text, "enfant");
});

test("editorStats counts words, headings and open todos", () => {
  const blocks = [
    { id: "1", type: "h1", text: "Titre principal" },
    { id: "2", type: "paragraph", text: "trois mots ici" },
    { id: "3", type: "todo", text: "à faire", checked: false },
    { id: "4", type: "todo", text: "fait", checked: true },
  ];
  const stats = editorStats(blocks);
  assert.equal(stats.words, 2 + 3 + 2 + 1);
  assert.equal(stats.headings, 1);
  assert.equal(stats.todosOpen, 1);
  assert.equal(stats.todosTotal, 2);
  assert.equal(stats.paragraphs, 3);
});

test("blocksToMarkdown renders headings, todos and lists", () => {
  const blocks = [
    { id: "1", type: "h1", text: "Titre" },
    { id: "2", type: "todo", text: "tâche", checked: true },
    { id: "3", type: "bullet", text: "point" },
    { id: "4", type: "paragraph", text: "texte libre" },
  ];
  const md = blocksToMarkdown("Ma note", blocks, t);
  assert.match(md, /^# Ma note/);
  assert.match(md, /# Titre/);
  assert.match(md, /tâche/);
  assert.match(md, /texte libre/);
});

test("slugify normalizes titles for filenames", () => {
  assert.equal(slugify("Mon Titre Génial !"), "mon-titre-g-nial");
  assert.equal(slugify(""), "note");
  assert.equal(slugify("déjà-vu"), "d-j-vu");
});
