import test from "node:test";
import assert from "node:assert/strict";

import { fileContentMatchesMime } from "../src/modules/files/services/file-validation.ts";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PDF = Buffer.from("%PDF-1.7\n");
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00]);

test("fileContentMatchesMime accepts matching signatures", () => {
  assert.equal(fileContentMatchesMime("image/png", PNG), true);
  assert.equal(fileContentMatchesMime("image/jpeg", JPEG), true);
  assert.equal(fileContentMatchesMime("application/pdf", PDF), true);
  assert.equal(fileContentMatchesMime("image/gif", Buffer.from("GIF89a")), true);
  assert.equal(
    fileContentMatchesMime("application/vnd.openxmlformats-officedocument.wordprocessingml.document", ZIP),
    true,
  );
  assert.equal(fileContentMatchesMime("application/msword", OLE), true);
  assert.equal(fileContentMatchesMime("application/rtf", Buffer.from("{\\rtf1")), true);
});

test("fileContentMatchesMime rejects spoofed content", () => {
  assert.equal(fileContentMatchesMime("image/png", PDF), false);
  assert.equal(fileContentMatchesMime("application/pdf", PNG), false);
  assert.equal(fileContentMatchesMime("image/jpeg", Buffer.from("not a jpeg")), false);
  assert.equal(fileContentMatchesMime("application/msword", ZIP), false);
});

test("fileContentMatchesMime validates text and JSON strictly", () => {
  assert.equal(fileContentMatchesMime("text/plain", Buffer.from("bonjour le monde")), true);
  assert.equal(fileContentMatchesMime("text/plain", Buffer.from([0x61, 0x00, 0x62])), false);
  assert.equal(fileContentMatchesMime("text/plain", Buffer.from([0xff, 0xfe, 0xfd])), false);
  assert.equal(fileContentMatchesMime("application/json", Buffer.from('{"a":1}')), true);
  assert.equal(fileContentMatchesMime("application/json", Buffer.from("{oops")), false);
});

test("fileContentMatchesMime rejects unknown image/audio/video MIME types", () => {
  assert.equal(fileContentMatchesMime("image/tiff", PNG), false);
  assert.equal(fileContentMatchesMime("video/avi", PNG), false);
});

test("fileContentMatchesMime lets octet-stream and unknown inert types through", () => {
  assert.equal(fileContentMatchesMime("application/octet-stream", Buffer.from([1, 2, 3])), true);
  assert.equal(fileContentMatchesMime("", Buffer.from([1, 2, 3])), true);
  assert.equal(fileContentMatchesMime("application/zip", ZIP), true);
});
