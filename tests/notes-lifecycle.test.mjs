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
