import test from "node:test";
import assert from "node:assert/strict";

import { sweepExpiredUploadIntents } from "../src/modules/files/services/orphan-sweep.ts";

function fakeDeps(intents, { failPaths = new Set() } = {}) {
  const removed = [];
  const expired = [];
  return {
    removed,
    expired,
    deps: {
      listExpiredPendingIntents: async (_userId, _now, limit) => intents.slice(0, limit),
      removeObjects: async (paths) => {
        if (paths.some((p) => failPaths.has(p))) throw new Error("storage down");
        removed.push(...paths);
      },
      markIntentExpired: async (id) => {
        expired.push(id);
      },
    },
  };
}

test("sweep removes expired objects, marks intents expired and counts bytes", async () => {
  const { deps, removed, expired } = fakeDeps([
    { id: "i1", storagePath: "u1/a.bin", size: 100 },
    { id: "i2", storagePath: "u1/b.bin", size: 250 },
  ]);
  const result = await sweepExpiredUploadIntents(deps, "u1", new Date("2026-11-29T00:00:00Z"));
  assert.deepEqual(result, { examined: 2, swept: 2, bytesReclaimed: 350, failed: 0 });
  assert.deepEqual(removed, ["u1/a.bin", "u1/b.bin"]);
  assert.deepEqual(expired, ["i1", "i2"]);
});

test("sweep keeps intents pending when Storage removal is not confirmed", async () => {
  const { deps, expired } = fakeDeps(
    [
      { id: "i1", storagePath: "u1/a.bin", size: 100 },
      { id: "i2", storagePath: "u1/b.bin", size: 250 },
    ],
    { failPaths: new Set(["u1/b.bin"]) },
  );
  const result = await sweepExpiredUploadIntents(deps, "u1", new Date("2026-11-29T00:00:00Z"));
  assert.deepEqual(result, { examined: 2, swept: 1, bytesReclaimed: 100, failed: 1 });
  assert.deepEqual(expired, ["i1"]);
});

test("sweep is bounded to the batch limit", async () => {
  const many = Array.from({ length: 80 }, (_, i) => ({
    id: `i${i}`,
    storagePath: `u1/${i}.bin`,
    size: 1,
  }));
  const { deps } = fakeDeps(many);
  const result = await sweepExpiredUploadIntents(deps, "u1", new Date("2026-11-29T00:00:00Z"), 500);
  assert.equal(result.examined, 50);
  assert.equal(result.swept, 50);
});

test("sweep with no expired intents is a no-op", async () => {
  const { deps } = fakeDeps([]);
  const result = await sweepExpiredUploadIntents(deps, "u1", new Date("2026-11-29T00:00:00Z"));
  assert.deepEqual(result, { examined: 0, swept: 0, bytesReclaimed: 0, failed: 0 });
});
