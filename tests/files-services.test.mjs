import test from "node:test";
import assert from "node:assert/strict";

import {
  createFileAnnotationCommand,
  deleteFileAnnotationCommand,
} from "../src/modules/files/services/commands.ts";
import {
  attachFileToNoteCommand,
  detachFileFromNoteCommand,
} from "../src/modules/files/services/associations.ts";
import {
  replaceFileCommand,
  restoreFileVersionCommand,
} from "../src/modules/files/services/lifecycle.ts";

const fileRow = {
  id: "f1",
  name: "doc.pdf",
  mimeType: "application/pdf",
  size: 100,
  folderId: null,
  ocrText: "",
  createdAt: new Date("2026-11-29T00:00:00Z"),
  updatedAt: new Date("2026-11-29T00:00:00Z"),
};

const lifecycleRow = { ...fileRow, userId: "u1", storagePath: "u1/f1/v2", versions: [{ version: 2 }] };

const err = (code) => () => new Error(code);

// ── Annotations (F05) ──────────────────────────────────────────────────────

test("createFileAnnotationCommand annotates an owned file", async () => {
  const created = [];
  const deps = {
    findOwnedFileRecord: async () => fileRow,
    createFileAnnotationRecord: async (data) => {
      const record = { id: "a1", ...data, createdAt: new Date() };
      created.push(record);
      return record;
    },
  };
  const { annotation } = await createFileAnnotationCommand(
    "u1",
    "f1",
    { page: 2, x: 10, y: 20, type: "pin", text: "à revoir", color: "red" },
    err("FILE_NOT_FOUND"),
    deps,
  );
  assert.equal(annotation.id, "a1");
  assert.equal(annotation.page, 2);
  assert.equal(created[0].userId, "u1");
  assert.equal(created[0].width, null);
});

test("createFileAnnotationCommand rejects files the user does not own", async () => {
  const deps = {
    findOwnedFileRecord: async () => null,
    createFileAnnotationRecord: async () => {
      throw new Error("must not be called");
    },
  };
  await assert.rejects(
    createFileAnnotationCommand("u2", "f1", { page: 1, x: 0, y: 0, type: "pin", text: "", color: "red" }, err("FILE_NOT_FOUND"), deps),
    /FILE_NOT_FOUND/,
  );
});

test("deleteFileAnnotationCommand only deletes owned annotations", async () => {
  const deleted = [];
  const deps = {
    findOwnedFileAnnotation: async (_u, _f, id) => (id === "a1" ? { id } : null),
    deleteFileAnnotationRecord: async (id) => deleted.push(id),
  };
  assert.deepEqual(await deleteFileAnnotationCommand("u1", "f1", "a1", err("ANNOTATION_NOT_FOUND"), deps), { ok: true });
  assert.deepEqual(deleted, ["a1"]);
  await assert.rejects(
    deleteFileAnnotationCommand("u1", "f1", "aX", err("ANNOTATION_NOT_FOUND"), deps),
    /ANNOTATION_NOT_FOUND/,
  );
});

// ── Associations notes ↔ fichiers (F06) ────────────────────────────────────

test("attachFileToNoteCommand requires both note and file to be owned", async () => {
  const attached = [];
  const deps = {
    findNoteForFileAssociation: async (_u, noteId) => (noteId === "n1" ? { id: "n1" } : null),
    findOwnedFile: async (_u, fileId) => (fileId === "f1" ? { id: "f1" } : null),
    attachFileToNote: async (fileId, noteId) => attached.push([fileId, noteId]),
  };
  const errors = { noteNotFound: err("NOTE_NOT_FOUND"), fileNotFound: err("FILE_NOT_FOUND") };
  assert.deepEqual(await attachFileToNoteCommand("u1", "n1", "f1", errors, deps), { ok: true });
  assert.deepEqual(attached, [["f1", "n1"]]);
  await assert.rejects(attachFileToNoteCommand("u1", "nX", "f1", errors, deps), /NOTE_NOT_FOUND/);
  await assert.rejects(attachFileToNoteCommand("u1", "n1", "fX", errors, deps), /FILE_NOT_FOUND/);
});

test("detachFileFromNoteCommand keeps the file, only removes the link", async () => {
  const detached = [];
  const deps = {
    findNoteForFileAssociation: async () => ({ id: "n1" }),
    findOwnedFile: async () => ({ id: "f1" }),
    detachFileFromNote: async (fileId, noteId) => detached.push([fileId, noteId]),
  };
  const errors = { noteNotFound: err("NOTE_NOT_FOUND"), fileNotFound: err("FILE_NOT_FOUND") };
  assert.deepEqual(await detachFileFromNoteCommand("u1", "n1", "f1", errors, deps), { ok: true });
  assert.deepEqual(detached, [["f1", "n1"]]);
});

// ── Restaurations et remplacements (versioning) ────────────────────────────

const lifecycleErrors = {
  fileNotFound: err("FILE_NOT_FOUND"),
  versionNotFound: err("VERSION_NOT_FOUND"),
  validationError: (m) => new Error(m),
  versionConflict: err("VERSION_CONFLICT"),
  storageNotConfigured: err("STORAGE_NOT_CONFIGURED"),
  storageUploadFailed: (m) => new Error(m),
  storageCleanupFailed: (m) => new Error(m),
  storageQuotaExceeded: err("STORAGE_QUOTA_EXCEEDED"),
};

test("restoreFileVersionCommand restores an older version as a new head", async () => {
  const deps = {
    findOwnedFileForLifecycle: async () => lifecycleRow,
    findFileVersion: async () => ({ storagePath: "u1/f1/v1", size: 90 }),
    createRestoredFileVersion: async (data) => ({
      file: { ...fileRow, size: data.targetSize },
      nextVersion: data.version,
    }),
    findFolderForFile: async () => null,
    countNotesAttachedToFile: async () => 0,
  };
  const { file } = await restoreFileVersionCommand("u1", "f1", 1, lifecycleErrors, deps);
  assert.equal(file.size, 90);
});

test("restoreFileVersionCommand refuses the already-current version", async () => {
  const deps = {
    findOwnedFileForLifecycle: async () => lifecycleRow,
    findFileVersion: async () => ({ storagePath: "u1/f1/v2", size: 100 }),
    createRestoredFileVersion: async () => {
      throw new Error("must not be called");
    },
    findFolderForFile: async () => null,
    countNotesAttachedToFile: async () => 0,
  };
  await assert.rejects(
    restoreFileVersionCommand("u1", "f1", 2, lifecycleErrors, deps),
    /already the current one/,
  );
});

test("restoreFileVersionCommand surfaces CAS conflicts", async () => {
  const deps = {
    findOwnedFileForLifecycle: async () => lifecycleRow,
    findFileVersion: async () => ({ storagePath: "u1/f1/v1", size: 90 }),
    createRestoredFileVersion: async () => null,
    findFolderForFile: async () => null,
    countNotesAttachedToFile: async () => 0,
  };
  await assert.rejects(restoreFileVersionCommand("u1", "f1", 1, lifecycleErrors, deps), /VERSION_CONFLICT/);
});

test("replaceFileCommand deletes the losing binary when the CAS fails", async () => {
  const removed = [];
  const storage = {
    isConfigured: () => true,
    getClient: () => ({}),
    pathFor: (_u, _f, v, name) => `u1/f1/v${v}-${name}`,
    upload: async () => ({ ok: true }),
    remove: async (_c, paths) => removed.push(...paths),
  };
  const deps = {
    findOwnedFileForLifecycle: async () => lifecycleRow,
    createReplacementFileVersion: async () => null,
    findFolderForFile: async () => null,
    countNotesAttachedToFile: async () => 0,
  };
  await assert.rejects(
    replaceFileCommand("u1", "f1", { name: "doc.pdf", mimeType: "application/pdf", size: 110, buffer: Buffer.from("x") }, lifecycleErrors, storage, deps),
    /VERSION_CONFLICT/,
  );
  assert.equal(removed.length, 1);
  assert.match(removed[0], /^u1\/f1\/v3-/);
});

test("replaceFileCommand maps quota failures after cleaning up the upload", async () => {
  const removed = [];
  const storage = {
    isConfigured: () => true,
    getClient: () => ({}),
    pathFor: (_u, _f, v, name) => `u1/f1/v${v}-${name}`,
    upload: async () => ({ ok: true }),
    remove: async (_c, paths) => removed.push(...paths),
  };
  const deps = {
    findOwnedFileForLifecycle: async () => lifecycleRow,
    createReplacementFileVersion: async () => {
      throw new Error("STORAGE_QUOTA_EXCEEDED");
    },
    findFolderForFile: async () => null,
    countNotesAttachedToFile: async () => 0,
  };
  await assert.rejects(
    replaceFileCommand("u1", "f1", { name: "doc.pdf", mimeType: "application/pdf", size: 110, buffer: Buffer.from("x") }, lifecycleErrors, storage, deps),
    /STORAGE_QUOTA_EXCEEDED/,
  );
  assert.equal(removed.length, 1);
});
