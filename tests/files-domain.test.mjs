import test from "node:test";
import assert from "node:assert/strict";

import {
  GAIA_MAX_FILE_BYTES,
  GAIA_STORAGE_QUOTA_BYTES,
  fileExtension,
  fileKindOf,
  fileUploadError,
  formatFileSize,
  sanitizeFileName,
} from "../src/modules/files/domain/files.ts";

test("fileUploadError accepts ordinary files within the 25 MiB limit", () => {
  assert.equal(fileUploadError({ name: "photo.png", type: "image/png", size: 1024 }), null);
  assert.equal(
    fileUploadError({ name: "rapport.pdf", type: "application/pdf", size: GAIA_MAX_FILE_BYTES }),
    null,
  );
});

test("fileUploadError rejects files above 25 MiB", () => {
  assert.equal(
    fileUploadError({ name: "gros.zip", type: "application/zip", size: GAIA_MAX_FILE_BYTES + 1 }),
    "too-large",
  );
});

test("fileUploadError rejects empty files", () => {
  assert.equal(fileUploadError({ name: "vide.txt", type: "text/plain", size: 0 }), "empty");
});

test("fileUploadError blocks executable and active-content extensions", () => {
  for (const name of ["a.exe", "b.sh", "c.html", "d.svg", "e.js", "f.wasm"]) {
    assert.equal(fileUploadError({ name, type: "application/octet-stream", size: 10 }), "blocked-type", name);
  }
});

test("fileUploadError blocks active MIME types even with a harmless name", () => {
  assert.equal(fileUploadError({ name: "page.txt", type: "text/html", size: 10 }), "blocked-type");
  assert.equal(fileUploadError({ name: "img.png", type: "image/svg+xml", size: 10 }), "blocked-type");
  assert.equal(
    fileUploadError({ name: "x.bin", type: "application/x-executable", size: 10 }),
    "blocked-type",
  );
});

test("fileKindOf classifies by MIME first, then by extension", () => {
  assert.equal(fileKindOf("image/jpeg"), "image");
  assert.equal(fileKindOf("application/pdf"), "pdf");
  assert.equal(fileKindOf("audio/mpeg"), "audio");
  assert.equal(fileKindOf("video/mp4"), "video");
  assert.equal(fileKindOf("text/markdown"), "document");
  assert.equal(fileKindOf("", "notes.docx"), "document");
  assert.equal(fileKindOf("application/zip", "archive.zip"), "other");
});

test("sanitizeFileName strips accents, separators and leading dots", () => {
  assert.equal(sanitizeFileName("résumé final.pdf"), "resume-final.pdf");
  const traversal = sanitizeFileName("../../etc/passwd");
  assert.equal(traversal.includes("/"), false);
  assert.equal(traversal.startsWith("."), false);
  assert.equal(sanitizeFileName(""), "file");
});

test("formatFileSize and fileExtension behave on edge cases", () => {
  assert.equal(formatFileSize(42), "42 B");
  assert.equal(formatFileSize(1536), "1.5 KB");
  assert.equal(formatFileSize(-1), " - ");
  assert.equal(fileExtension("archive.TAR.GZ"), "gz");
  assert.equal(fileExtension("sans-extension"), "");
});

test("storage constants match the documented limits", () => {
  assert.equal(GAIA_MAX_FILE_BYTES, 25 * 1024 * 1024);
  assert.equal(GAIA_STORAGE_QUOTA_BYTES, 1024 * 1024 * 1024);
});
