import { test } from "node:test";
import assert from "node:assert/strict";
import { markdownToBlocks, markdownTitle } from "../src/modules/editor/domain/markdown-import.ts";

test("headings, paragraphs, lists, todos, quotes, code, divider", () => {
  const md = [
    "# Titre",
    "",
    "Un paragraphe",
    "sur deux lignes.",
    "",
    "- puce",
    "1. numérotée",
    "- [x] fait",
    "- [ ] à faire",
    "",
    "> citation",
    "> suite",
    "",
    "```js",
    "const a = 1;",
    "```",
    "",
    "---",
  ].join("\n");
  const blocks = markdownToBlocks(md);
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["h1", "paragraph", "bullet", "numbered", "todo", "todo", "quote", "code", "divider"],
  );
  assert.equal(blocks[1].text, "Un paragraphe sur deux lignes.");
  assert.equal(blocks[4].checked, true);
  assert.equal(blocks[5].checked, false);
  assert.equal(blocks[7].text, "const a = 1;");
  assert.equal(markdownTitle(md), "Titre");
});

test("GFM table and image", () => {
  const md = ["| A | B |", "|---|---|", "| 1 | 2 |", "", "![alt](https://x.test/i.png)"].join("\n");
  const blocks = markdownToBlocks(md);
  assert.equal(blocks[0].type, "table");
  assert.deepEqual(blocks[0].rows, [["A", "B"], ["1", "2"]]);
  assert.equal(blocks[1].type, "image");
  assert.equal(blocks[1].src, "https://x.test/i.png");
});

test("wikilinks become plain text (alias wins)", () => {
  const blocks = markdownToBlocks("Voir [[Ma Note]] et [[Autre|alias]].");
  assert.equal(blocks[0].text, "Voir Ma Note et alias.");
});

test("empty markdown yields one empty paragraph", () => {
  const blocks = markdownToBlocks("");
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, "paragraph");
});
