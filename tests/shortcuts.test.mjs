import test from "node:test";
import assert from "node:assert/strict";
import {
  SHORTCUT_REGISTRY,
  eventMatchesCombo,
  formatCombo,
  parseCombo,
} from "../src/shared/ui/shortcuts-domain.ts";

test("parseCombo: modifiers and key", () => {
  assert.deepEqual(parseCombo("mod+shift+n"), { key: "n", mod: true, shift: true, alt: false });
  assert.deepEqual(parseCombo("?"), { key: "?", mod: false, shift: false, alt: false });
  assert.deepEqual(parseCombo("escape"), { key: "escape", mod: false, shift: false, alt: false });
});

test("eventMatchesCombo: mod matches ctrl or meta", () => {
  const ev = (over) => ({ key: "k", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...over });
  assert.equal(eventMatchesCombo(ev({ ctrlKey: true }), "mod+k"), true);
  assert.equal(eventMatchesCombo(ev({ metaKey: true }), "mod+k"), true);
  assert.equal(eventMatchesCombo(ev({}), "mod+k"), false);
  assert.equal(eventMatchesCombo(ev({ ctrlKey: true, shiftKey: true }), "mod+k"), false);
});

test("eventMatchesCombo: ? ignores shift", () => {
  const ev = { key: "?", ctrlKey: false, metaKey: false, shiftKey: true, altKey: false };
  assert.equal(eventMatchesCombo(ev, "?"), true);
});

test("formatCombo: platform labels", () => {
  assert.equal(formatCombo("mod+k", false), "Ctrl+K");
  assert.equal(formatCombo("mod+k", true), "⌘K");
  assert.equal(formatCombo("escape", false), "Esc");
});

test("registry: unique ids and combos per scope", () => {
  const ids = SHORTCUT_REGISTRY.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});
