import { test } from "node:test";
import assert from "node:assert/strict";
import { accessAtLeast, parsePermission, slugifyTitle } from "../src/modules/sharing/domain/access.ts";

test("access ranking", () => {
  assert.equal(accessAtLeast("owner", "edit"), true);
  assert.equal(accessAtLeast("comment", "edit"), false);
  assert.equal(accessAtLeast("view", "view"), true);
  assert.equal(accessAtLeast(null, "view"), false);
});

test("permission parsing falls back to view", () => {
  assert.equal(parsePermission("edit"), "edit");
  assert.equal(parsePermission("admin"), "view");
});

test("slugify handles accents and empties", () => {
  assert.equal(slugifyTitle("Ma Note Été 2026!"), "ma-note-ete-2026");
  assert.equal(slugifyTitle(""), "note");
});
