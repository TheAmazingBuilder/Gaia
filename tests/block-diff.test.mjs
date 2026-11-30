import { test } from "node:test";
import assert from "node:assert/strict";
import { diffBlocks, mergeBlocks } from "../src/modules/editor/domain/block-diff.ts";

const b = (id, text) => ({ id, type: "paragraph", text });

test("diff detects changed, only-local, only-server", () => {
  const local = [b("1", "a"), b("2", "mine"), b("3", "new")];
  const server = [b("1", "a"), b("2", "theirs"), b("4", "added")];
  const diff = diffBlocks(local, server);
  assert.deepEqual(
    diff.map((d) => `${d.blockId}:${d.kind}`).sort(),
    ["2:changed", "3:only-local", "4:only-server"],
  );
});

test("merge keeps chosen local blocks and drops refused server blocks", () => {
  const local = [b("1", "a"), b("2", "mine"), b("3", "new")];
  const server = [b("1", "a"), b("2", "theirs"), b("4", "added")];
  const merged = mergeBlocks(local, server, new Set(["2", "3"]));
  assert.deepEqual(merged.map((x) => `${x.id}:${x.text}`), ["1:a", "2:mine", "3:new"]);
});

test("merge defaults to server when nothing chosen", () => {
  const local = [b("1", "mine")];
  const server = [b("1", "theirs"), b("2", "extra")];
  const merged = mergeBlocks(local, server, new Set(["2"]));
  assert.deepEqual(merged.map((x) => x.text), ["theirs", "extra"]);
});
