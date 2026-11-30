import test from "node:test";
import assert from "node:assert/strict";

import { retryPendingPropagations } from "../src/modules/notes/services/sync-retry.ts";

function target(id, text) {
  return {
    id,
    blocks: JSON.stringify([{ id: `${id}-b`, type: "paragraph", syncId: "s1", text }]),
    updatedAt: new Date("2026-11-29T00:00:00Z"),
  };
}

function fakeDeps(rows, targets, { conflictIds = new Set() } = {}) {
  const deleted = [];
  const bumped = [];
  const store = new Map(targets.map((t) => [t.id, t]));
  return {
    deleted,
    bumped,
    store,
    deps: {
      listPending: async (_userId, limit) => rows.slice(0, limit),
      deletePending: async (id) => deleted.push(id),
      bumpAttempts: async (id) => bumped.push(id),
      propagation: {
        loadTargets: async () => [...store.values()],
        findActiveTarget: async (_u, id) => store.get(id) ?? null,
        updateTargetIfUnchanged: async (_u, id, _expectedBlocks, _expectedUpdatedAt, nextBlocks) => {
          if (conflictIds.has(id)) return { count: 0 };
          const current = store.get(id);
          store.set(id, { ...current, blocks: nextBlocks, updatedAt: new Date() });
          return { count: 1 };
        },
        parseStoredBlocks: (raw) => JSON.parse(raw ?? "[]"),
        syncTextAcross: (blocks, syncId, text) =>
          blocks.map((b) => (b.syncId === syncId ? { ...b, text } : b)),
      },
    },
  };
}

test("retry applies pending synced texts and deletes resolved rows", async () => {
  const rows = [
    { id: "p1", sourceNoteId: "src", targetNoteId: "t1", syncedTexts: JSON.stringify([["s1", "nouveau texte"]]), attempts: 1 },
  ];
  const { deps, deleted, store } = fakeDeps(rows, [target("t1", "ancien texte")]);
  const result = await retryPendingPropagations(deps, "u1");
  assert.deepEqual(result, { examined: 1, resolved: 1, stillPending: 0 });
  assert.deepEqual(deleted, ["p1"]);
  assert.match(store.get("t1").blocks, /nouveau texte/);
});

test("retry keeps conflicting targets pending and bumps attempts", async () => {
  const rows = [
    { id: "p1", sourceNoteId: "src", targetNoteId: "t1", syncedTexts: JSON.stringify([["s1", "nouveau"]]), attempts: 2 },
  ];
  const { deps, bumped, deleted } = fakeDeps(rows, [target("t1", "ancien")], {
    conflictIds: new Set(["t1"]),
  });
  const result = await retryPendingPropagations(deps, "u1");
  assert.deepEqual(result, { examined: 1, resolved: 0, stillPending: 1 });
  assert.deepEqual(bumped, ["p1"]);
  assert.deepEqual(deleted, []);
});

test("retry with no pending rows is a no-op", async () => {
  const { deps } = fakeDeps([], []);
  const result = await retryPendingPropagations(deps, "u1");
  assert.deepEqual(result, { examined: 0, resolved: 0, stillPending: 0 });
});
