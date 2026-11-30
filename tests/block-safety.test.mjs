import { test } from "node:test";
import assert from "node:assert/strict";
import { isSafeImageSrc } from "../src/modules/editor/domain/block-safety.ts";

test("image src: http(s), data URL and internal file download URLs accepted", () => {
  assert.equal(isSafeImageSrc("https://example.com/a.png"), true);
  assert.equal(isSafeImageSrc("data:image/png;base64,AAAA"), true);
  assert.equal(isSafeImageSrc("/api/v1/gaia/files/clx123/download"), true);
  assert.equal(isSafeImageSrc("/api/gaia/files/clx123/download"), true);
});

test("image src: other schemes and paths rejected", () => {
  assert.equal(isSafeImageSrc("javascript:alert(1)"), false);
  assert.equal(isSafeImageSrc("data:text/html;base64,AAAA"), false);
  assert.equal(isSafeImageSrc("/api/v1/gaia/notes/123"), false);
  assert.equal(isSafeImageSrc(undefined), true);
});
