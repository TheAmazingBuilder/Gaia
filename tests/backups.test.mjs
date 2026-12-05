import { test } from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";

import {
  BackupFormatError,
  backupFileName,
  backupStoragePath,
  generateBackupToken,
  hashBackupToken,
  isBackupDue,
  normalizeBackupToken,
  parseBackupManifest,
  planBackupRestore,
  selectBackupsToPrune,
  validateBackupRetention,
} from "../src/modules/notes/domain/backups.ts";
import { buildWorkspaceZip } from "../src/modules/notes/domain/workspace-export.ts";
import { markdownToBlocks } from "../src/modules/editor/domain/markdown-import.ts";

const NOW = new Date("2026-12-05T12:00:00.000Z");

// ── Token helpers ───────────────────────────────────────────────────────────

test("generated tokens are 64 hex chars with a matching hash and prefix", () => {
  const { token, tokenHash, prefix } = generateBackupToken();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(tokenHash, hashBackupToken(token));
  assert.equal(prefix, token.slice(0, 8));
  assert.notEqual(generateBackupToken().token, token);
});

test("normalizeBackupToken trims, lowercases and validates shape", () => {
  const { token } = generateBackupToken();
  assert.equal(normalizeBackupToken(token), token);
  assert.equal(normalizeBackupToken(`  ${token.toUpperCase()} `), token);
  assert.equal(normalizeBackupToken(""), null);
  assert.equal(normalizeBackupToken("not-a-token"), null);
  assert.equal(normalizeBackupToken(token.slice(0, 63)), null);
});

// ── Schedule ────────────────────────────────────────────────────────────────

test("validateBackupRetention accepts 1..30 integers only", () => {
  assert.equal(validateBackupRetention(1), 1);
  assert.equal(validateBackupRetention(7), 7);
  assert.equal(validateBackupRetention(30), 30);
  assert.equal(validateBackupRetention(0), null);
  assert.equal(validateBackupRetention(31), null);
  assert.equal(validateBackupRetention(2.5), null);
  assert.equal(validateBackupRetention("7"), null);
  assert.equal(validateBackupRetention(null), null);
});

test("isBackupDue: disabled is never due, never-run is due, interval must elapse", () => {
  assert.equal(isBackupDue({ enabled: false, frequency: "daily", lastRunAt: null }, NOW), false);
  assert.equal(isBackupDue({ enabled: true, frequency: "daily", lastRunAt: null }, NOW), true);
  const oneHourAgo = new Date(NOW.getTime() - 60 * 60 * 1000);
  assert.equal(isBackupDue({ enabled: true, frequency: "daily", lastRunAt: oneHourAgo }, NOW), false);
  const oneDayAgo = new Date(NOW.getTime() - 24 * 60 * 60 * 1000);
  assert.equal(isBackupDue({ enabled: true, frequency: "daily", lastRunAt: oneDayAgo }, NOW), true);
  assert.equal(isBackupDue({ enabled: true, frequency: "weekly", lastRunAt: oneDayAgo }, NOW), false);
  const oneWeekAgo = new Date(NOW.getTime() - 7 * 24 * 60 * 60 * 1000);
  assert.equal(isBackupDue({ enabled: true, frequency: "weekly", lastRunAt: oneWeekAgo }, NOW), true);
});

// ── Retention ───────────────────────────────────────────────────────────────

function record(id, daysAgo) {
  return { id, createdAt: new Date(NOW.getTime() - daysAgo * 24 * 60 * 60 * 1000) };
}

test("selectBackupsToPrune keeps the newest N regardless of input order", () => {
  const records = [record("a", 5), record("b", 1), record("c", 3), record("d", 2)];
  const pruned = selectBackupsToPrune(records, 2).map((r) => r.id).sort();
  assert.deepEqual(pruned, ["a", "c"]);
  assert.deepEqual(selectBackupsToPrune(records, 4), []);
  assert.deepEqual(selectBackupsToPrune(records, 10), []);
  assert.equal(selectBackupsToPrune(records, 0).length, 4);
});

test("selectBackupsToPrune breaks same-date ties by id desc, deterministically", () => {
  const sameDay = [record("a", 1), record("c", 1), record("b", 1)];
  const pruned = selectBackupsToPrune(sameDay, 1).map((r) => r.id);
  assert.deepEqual(pruned, ["b", "a"]);
});

// ── Naming ──────────────────────────────────────────────────────────────────

test("backupFileName uses the UTC date", () => {
  assert.equal(backupFileName(new Date("2026-12-05T23:59:00.000Z")), "gaia-backup-2026-12-05.zip");
  assert.equal(backupFileName(new Date("2027-01-02T00:01:00.000Z")), "gaia-backup-2027-01-02.zip");
});

test("backupStoragePath namespaces backups under the user", () => {
  assert.equal(
    backupStoragePath("user1", "seg1", "gaia-backup-2026-12-05.zip"),
    "user1/backups/seg1/gaia-backup-2026-12-05.zip",
  );
});

// ── Manifest validation ─────────────────────────────────────────────────────

test("parseBackupManifest accepts the workspace export format", () => {
  const manifest = parseBackupManifest(
    JSON.stringify({
      app: "Gaia",
      format: "gaia-workspace-export",
      version: 1,
      exportedAt: "2026-12-05T12:00:00.000Z",
      notes: 3,
      files: 1,
    }),
  );
  assert.equal(manifest.notes, 3);
  assert.equal(manifest.files, 1);
});

test("parseBackupManifest refuses foreign or broken manifests", () => {
  assert.throws(() => parseBackupManifest("not json"), BackupFormatError);
  assert.throws(() => parseBackupManifest(JSON.stringify({ format: "other", version: 1 })), BackupFormatError);
  assert.throws(
    () => parseBackupManifest(JSON.stringify({ format: "gaia-workspace-export", version: 99 })),
    BackupFormatError,
  );
});

// ── Restore round-trip: export format -> import pipeline ────────────────────

function fixtureInput() {
  return {
    notes: [
      {
        id: "note1",
        title: "Roadmap 2027",
        folderName: "Projects",
        tagNames: ["planning"],
        favorite: true,
        blocks: [
          { id: "b1", type: "paragraph", text: "Ship the backup tranche." },
          { id: "b2", type: "todo", text: "Write the restore test", checked: true },
        ],
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
        updatedAt: new Date("2026-12-02T09:00:00.000Z"),
      },
      {
        id: "note2",
        title: "Shopping list",
        folderName: null,
        tagNames: [],
        favorite: false,
        blocks: [{ id: "b3", type: "bullet", text: "Coffee" }],
        createdAt: new Date("2026-12-03T09:00:00.000Z"),
        updatedAt: new Date("2026-12-03T10:00:00.000Z"),
      },
    ],
    folders: [{ id: "f1", name: "Projects", parentId: null }],
    tags: [{ id: "t1", name: "planning" }],
    collections: [],
    tasks: [],
    habits: [],
    goals: [],
    bookmarks: [],
    files: [
      {
        id: "file1",
        name: "diagram.png",
        mimeType: "image/png",
        size: 4,
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
      },
    ],
    fileBinaries: new Map([["file1", new Uint8Array([137, 80, 78, 71]).buffer]]),
    exportedAt: NOW,
  };
}

test("restore round-trip: a backup ZIP plans back into the same notes", async () => {
  const zip = await buildWorkspaceZip(fixtureInput());
  const plan = await planBackupRestore(zip);

  assert.equal(plan.manifest.format, "gaia-workspace-export");
  assert.equal(plan.manifest.notes, 2);
  assert.equal(plan.manifest.files, 1);

  // Only the .md twins are restorable notes; the .json twins,
  // data.json, manifest.json and the binary are skipped - exactly
  // what the existing ZIP import would do with this archive.
  assert.deepEqual(plan.notes.map((n) => n.title).sort(), ["Roadmap 2027", "Shopping list"]);
  assert.ok(plan.skipped.includes("data.json"));
  assert.ok(plan.skipped.includes("manifest.json"));
  assert.ok(plan.skipped.includes("notes/Roadmap 2027.json"));
  assert.ok(plan.skipped.includes("files/diagram.png"));

  // Feed the planned notes through the real Markdown import
  // conversion: titles and block text survive the round-trip.
  const roadmap = plan.notes.find((n) => n.title === "Roadmap 2027");
  const blocks = markdownToBlocks(roadmap.content);
  const texts = blocks.map((b) => b.text ?? "");
  assert.ok(texts.some((text) => text.includes("Ship the backup tranche.")));
  assert.ok(texts.some((text) => text.includes("Write the restore test")));

  const shopping = plan.notes.find((n) => n.title === "Shopping list");
  const shoppingBlocks = markdownToBlocks(shopping.content);
  assert.ok(shoppingBlocks.some((b) => (b.text ?? "").includes("Coffee")));
});

test("planBackupRestore refuses archives that are not Gaia backups", async () => {
  await assert.rejects(() => planBackupRestore(Buffer.from("not a zip")), BackupFormatError);

  const foreign = new JSZip();
  foreign.file("notes/hello.md", "# Hello");
  const foreignBuffer = await foreign.generateAsync({ type: "nodebuffer" });
  await assert.rejects(() => planBackupRestore(foreignBuffer), BackupFormatError);

  const wrongFormat = new JSZip();
  wrongFormat.file("manifest.json", JSON.stringify({ format: "other-app", version: 1 }));
  wrongFormat.file("notes/hello.md", "# Hello");
  const wrongFormatBuffer = await wrongFormat.generateAsync({ type: "nodebuffer" });
  await assert.rejects(() => planBackupRestore(wrongFormatBuffer), BackupFormatError);
});
