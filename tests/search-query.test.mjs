import test from "node:test";
import assert from "node:assert/strict";

import {
  hasSearchOperators,
  parseSearchQuery,
  scoreSearchMatch,
  tokenizeSearchText,
} from "../src/modules/notes/domain/search-query.ts";

test("parseSearchQuery extracts free text and operators", () => {
  const parsed = parseSearchQuery("soupe tag:recette after:2026-11-01 is:favorite");
  assert.equal(parsed.text, "soupe");
  assert.deepEqual(parsed.tags, ["recette"]);
  assert.equal(parsed.after, "2026-11-01");
  assert.equal(parsed.favorite, true);
  assert.equal(hasSearchOperators(parsed), true);
});

test("parseSearchQuery supports quoted values with spaces", () => {
  const parsed = parseSearchQuery('folder:"Daily Notes" tag:"mon tag" journal');
  assert.deepEqual(parsed.folders, ["daily notes"]);
  assert.deepEqual(parsed.tags, ["mon tag"]);
  assert.equal(parsed.text, "journal");
});

test("parseSearchQuery treats unknown or invalid operators as free text", () => {
  const parsed = parseSearchQuery("foo:bar after:demain mastery:unknown");
  assert.equal(parsed.text, "foo:bar after:demain mastery:unknown");
  assert.equal(hasSearchOperators(parsed), false);
});

test("parseSearchQuery handles plain text and empty input", () => {
  assert.deepEqual(parseSearchQuery("  "), { text: "", tags: [], folders: [] });
  const parsed = parseSearchQuery("Recette de Soupe");
  assert.equal(parsed.text, "recette de soupe");
  assert.equal(hasSearchOperators(parsed), false);
});

test("tokenizeSearchText strips accents and stopwords (S05)", () => {
  assert.deepEqual(tokenizeSearchText("La recette de la soupe"), ["recette", "soupe"]);
  assert.deepEqual(tokenizeSearchText("Stratégie d'entrée"), ["strategie", "entree"]);
});

test("scoreSearchMatch ranks title and exact phrase above body words (S05)", () => {
  const exact = scoreSearchMatch("Recette de soupe", "rien", [], "recette de soupe");
  const body = scoreSearchMatch("Journal", "une recette et une soupe", [], "recette de soupe");
  const none = scoreSearchMatch("Autre", "rien à voir", [], "recette de soupe");
  assert.ok(exact > body);
  assert.ok(body > 0);
  assert.equal(none, 0);
});

test("scoreSearchMatch is accent-insensitive (S05)", () => {
  assert.ok(scoreSearchMatch("Stratégie", "", [], "strategie") > 0);
});

test("parseSearchQuery accepts before and mastery operators", () => {
  const parsed = parseSearchQuery("before:2026-12-01 mastery:mastered");
  assert.equal(parsed.before, "2026-12-01");
  assert.equal(parsed.mastery, "mastered");
  assert.equal(parsed.text, "");
});
