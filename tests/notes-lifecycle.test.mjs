import test from "node:test";
import assert from "node:assert/strict";

import { purgeNoteCommand } from "../src/modules/notes/services/lifecycle.ts";

const errors = {
  noteNotFound: () => Object.assign(new Error("Note not found"), { code: "NOTE_NOT_FOUND" }),
};

function dependencies(note, purgeResult = true) {
  const calls = [];
  return {
    calls,
    findOwnedNote: async (userId, noteId) => {
      calls.push(["findOwnedNote", userId, noteId]);
      return note;
    },
    purgeOwnedNoteAndRelations: async (userId, noteId) => {
      calls.push(["purgeOwnedNoteAndRelations", userId, noteId]);
      return purgeResult;
    },
  };
}

test("purgeNoteCommand rejects a note that is not in the trash", async () => {
  const deps = dependencies({ id: "note-1", deletedAt: null });

  await assert.rejects(
    purgeNoteCommand("user-1", "note-1", deps, errors),
    (error) => error.code === "NOTE_NOT_FOUND",
  );
  assert.deepEqual(deps.calls, [["findOwnedNote", "user-1", "note-1"]]);
});

test("purgeNoteCommand rejects a note not found in the owner's scope", async () => {
  const deps = dependencies(null);

  await assert.rejects(
    purgeNoteCommand("user-1", "note-1", deps, errors),
    (error) => error.code === "NOTE_NOT_FOUND",
  );
  assert.deepEqual(deps.calls, [["findOwnedNote", "user-1", "note-1"]]);
});

test("purgeNoteCommand delegates a trashed note to the atomic repository operation", async () => {
  const deletedAt = new Date("2026-11-28T12:00:00.000Z");
  const deps = dependencies({ id: "note-1", deletedAt });

  assert.deepEqual(
    await purgeNoteCommand("user-1", "note-1", deps, errors),
    { ok: true },
  );
  assert.deepEqual(deps.calls, [
    ["findOwnedNote", "user-1", "note-1"],
    ["purgeOwnedNoteAndRelations", "user-1", "note-1"],
  ]);
});

test("purgeNoteCommand reports a concurrent purge or state change as not found", async () => {
  const deps = dependencies(
    { id: "note-1", deletedAt: new Date("2026-11-28T12:00:00.000Z") },
    false,
  );

  await assert.rejects(
    purgeNoteCommand("user-1", "note-1", deps, errors),
    (error) => error.code === "NOTE_NOT_FOUND",
  );
  assert.deepEqual(deps.calls, [
    ["findOwnedNote", "user-1", "note-1"],
    ["purgeOwnedNoteAndRelations", "user-1", "note-1"],
  ]);
});


test("trashNoteCommand soft-deletes an owned active note", async () => {
  const calls = [];
  const deps = {
    ...dependencies({ id: "note-1", deletedAt: null }),
    findNoteForTrash: async (userId, noteId) => {
      calls.push(["findNoteForTrash", userId, noteId]);
      return { id: "note-1", deletedAt: null };
    },
    transitionOwnedNoteTrashState: async (...args) => {
      calls.push(["transitionOwnedNoteTrashState", ...args]);
      return true;
    },
  };

  assert.deepEqual(await (await import("../src/modules/notes/services/lifecycle.ts")).trashNoteCommand(
    "user-1", "note-1", deps, errors,
  ), { ok: true });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], ["findNoteForTrash", "user-1", "note-1"]);
  assert.equal(calls[1][0], "transitionOwnedNoteTrashState");
  assert.deepEqual(calls[1].slice(1, 4), ["user-1", "note-1", null]);
  assert.ok(calls[1][4] instanceof Date);
  assert.ok(calls[1][5] instanceof Date);
});

test("trashNoteCommand rejects a note outside the owner's scope", async () => {
  const calls = [];
  const deps = {
    ...dependencies(null),
    findNoteForTrash: async () => null,
    transitionOwnedNoteTrashState: async (...args) => { calls.push(args); return true; },
  };

  const { trashNoteCommand } = await import("../src/modules/notes/services/lifecycle.ts");
  await assert.rejects(
    trashNoteCommand("user-1", "note-1", deps, errors),
    (error) => error.code === "NOTE_NOT_FOUND",
  );
  assert.deepEqual(calls, []);
});

test("restoreNoteCommand restores a trashed note", async () => {
  const calls = [];
  const deps = {
    ...dependencies({ id: "note-1", deletedAt: new Date("2026-11-28T12:00:00.000Z") }),
    transitionOwnedNoteTrashState: async (...args) => { calls.push(args); return true; },
  };

  const { restoreNoteCommand } = await import("../src/modules/notes/services/lifecycle.ts");
  assert.deepEqual(await restoreNoteCommand("user-1", "note-1", deps, errors), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "user-1");
  assert.equal(calls[0][1], "note-1");
  assert.ok(calls[0][2] instanceof Date);
  assert.equal(calls[0][3], null);
  assert.ok(calls[0][4] instanceof Date);
});

test("restoreNoteCommand rejects a note that is already active", async () => {
  const calls = [];
  const deps = {
    ...dependencies({ id: "note-1", deletedAt: null }),
    transitionOwnedNoteTrashState: async (...args) => calls.push(args),
  };

  const { restoreNoteCommand } = await import("../src/modules/notes/services/lifecycle.ts");
  await assert.rejects(
    restoreNoteCommand("user-1", "note-1", deps, errors),
    (error) => error.code === "NOTE_NOT_FOUND",
  );
  assert.deepEqual(calls, []);
});


test("trashNoteCommand reports a lost compare-and-swap race", async () => {
  const deps = {
    ...dependencies(null),
    findNoteForTrash: async () => ({ id: "note-1", deletedAt: null }),
    transitionOwnedNoteTrashState: async () => false,
  };

  const { trashNoteCommand } = await import("../src/modules/notes/services/lifecycle.ts");
  await assert.rejects(
    trashNoteCommand("user-1", "note-1", deps, errors),
    (error) => error.code === "NOTE_NOT_FOUND",
  );
});

test("restoreNoteCommand reports a lost compare-and-swap race", async () => {
  const deps = {
    ...dependencies({ id: "note-1", deletedAt: new Date("2026-11-28T12:00:00.000Z") }),
    transitionOwnedNoteTrashState: async () => false,
  };

  const { restoreNoteCommand } = await import("../src/modules/notes/services/lifecycle.ts");
  await assert.rejects(
    restoreNoteCommand("user-1", "note-1", deps, errors),
    (error) => error.code === "NOTE_NOT_FOUND",
  );
});
