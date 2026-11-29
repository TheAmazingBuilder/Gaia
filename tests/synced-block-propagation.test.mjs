import test from "node:test";
import assert from "node:assert/strict";

import { propagateSyncedBlocks } from "../src/modules/notes/services/synced-block-propagation.ts";

const source = new Map([["sync-1", "new shared text"]]);
const parseStoredBlocks = (stored) => JSON.parse(stored ?? "[]");
const syncTextAcross = (blocks, syncId, text) =>
  blocks.map((block) => block.syncId === syncId ? { ...block, text } : block);

function target(blocks = [{ id: "block-1", syncId: "sync-1", text: "old text" }], updatedAt = new Date("2026-11-29T10:00:00.000Z")) {
  return { id: "target-1", blocks: JSON.stringify(blocks), updatedAt };
}

test("propagates synced text to an unchanged target with compare-and-swap", async () => {
  const calls = [];
  const initial = target();
  const pending = await propagateSyncedBlocks("user-1", "source-1", source, {
    loadTargets: async () => [initial],
    findActiveTarget: async () => null,
    updateTargetIfUnchanged: async (...args) => {
      calls.push(args);
      return { count: 1 };
    },
    parseStoredBlocks,
    syncTextAcross,
  });

  assert.deepEqual(pending, []);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "user-1");
  assert.equal(calls[0][1], "target-1");
  assert.equal(JSON.parse(calls[0][4])[0].text, "new shared text");
});

test("re-reads and reapplies synced text after a compare-and-swap conflict", async () => {
  const calls = [];
  const initial = target();
  const latest = target(
    [{ id: "block-1", syncId: "sync-1", text: "concurrent unrelated edit" }, { id: "block-2", text: "keep me" }],
    new Date("2026-11-29T10:01:00.000Z"),
  );
  const pending = await propagateSyncedBlocks("user-1", "source-1", source, {
    loadTargets: async () => [initial],
    findActiveTarget: async () => latest,
    updateTargetIfUnchanged: async (...args) => {
      calls.push(args);
      return { count: calls.length === 1 ? 0 : 1 };
    },
    parseStoredBlocks,
    syncTextAcross,
  });

  assert.deepEqual(pending, []);
  assert.equal(calls.length, 2);
  const retried = JSON.parse(calls[1][4]);
  assert.equal(retried[0].text, "new shared text");
  assert.equal(retried[1].text, "keep me");
  assert.equal(calls[1][3].toISOString(), latest.updatedAt.toISOString());
});

test("reports a target as pending after three consecutive compare-and-swap conflicts", async () => {
  let attempts = 0;
  const versions = [
    target(),
    target([{ id: "block-1", syncId: "sync-1", text: "edit 1" }], new Date("2026-11-29T10:01:00.000Z")),
    target([{ id: "block-1", syncId: "sync-1", text: "edit 2" }], new Date("2026-11-29T10:02:00.000Z")),
  ];
  const pending = await propagateSyncedBlocks("user-1", "source-1", source, {
    loadTargets: async () => [versions[0]],
    findActiveTarget: async () => versions[Math.min(attempts, 2)],
    updateTargetIfUnchanged: async () => {
      attempts += 1;
      return { count: 0 };
    },
    parseStoredBlocks,
    syncTextAcross,
  });

  assert.deepEqual(pending, ["target-1"]);
  assert.equal(attempts, 3);
});

test("does not update a target that was deleted during a compare-and-swap conflict", async () => {
  let attempts = 0;
  const pending = await propagateSyncedBlocks("user-1", "source-1", source, {
    loadTargets: async () => [target()],
    findActiveTarget: async () => null,
    updateTargetIfUnchanged: async () => {
      attempts += 1;
      return { count: 0 };
    },
    parseStoredBlocks,
    syncTextAcross,
  });

  assert.deepEqual(pending, ["target-1"]);
  assert.equal(attempts, 1);
});

test("ignores targets that do not contain the synchronized block", async () => {
  let writes = 0;
  const pending = await propagateSyncedBlocks("user-1", "source-1", source, {
    loadTargets: async () => [target([{ id: "other", text: "untouched" }])],
    findActiveTarget: async () => null,
    updateTargetIfUnchanged: async () => {
      writes += 1;
      return { count: 1 };
    },
    parseStoredBlocks,
    syncTextAcross,
  });

  assert.deepEqual(pending, []);
  assert.equal(writes, 0);
});
