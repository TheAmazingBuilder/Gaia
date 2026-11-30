import test from "node:test";
import assert from "node:assert/strict";

import { normalizeBlocks, parseJsonBlocks, parseStoredBlocks } from "../src/modules/editor/domain/block-serialization.ts";
import { countChars, countOpenTodos, countWords, excerptOf, readingTimeMinutes, searchSnippet, textOfBlocks, wordCountOf } from "../src/modules/editor/domain/text.ts";
import { isSafeEmbedUrl, isSafeImageSrc } from "../src/modules/editor/domain/block-safety.ts";
import { parseInlineSegments, stripInlineMarkers } from "../src/modules/editor/domain/inline.ts";

// ── Sérialisation ──────────────────────────────────────────────────────────

test("parseJsonBlocks round-trips stored blocks and tolerates garbage", () => {
  const blocks = [{ id: "a", type: "paragraph", text: "bonjour" }];
  assert.deepEqual(parseJsonBlocks(JSON.stringify(blocks)), blocks);
  assert.deepEqual(parseJsonBlocks(null), []);
  assert.deepEqual(parseJsonBlocks(undefined), []);
  assert.deepEqual(parseJsonBlocks("pas du json"), []);
  assert.deepEqual(parseJsonBlocks('{"pas":"un tableau"}'), []);
});

test("parseStoredBlocks filters malformed entries", () => {
  const parsed = parseStoredBlocks([
    { id: "a", type: "paragraph", text: "ok" },
    null,
    "chaîne",
    { type: "paragraph" },
    { id: "b", type: "h1", text: "titre" },
  ]);
  assert.deepEqual(parsed.map((b) => b.id), ["a", "b"]);
});

test("normalizeBlocks preserves ids and defaults missing text", () => {
  const [block] = normalizeBlocks([{ id: "x1", type: "paragraph" }]);
  assert.equal(block.id, "x1");
  assert.equal(block.text, "");
  const [withText] = normalizeBlocks([{ id: "x2", type: "paragraph", text: "salut" }]);
  assert.equal(withText.text, "salut");
});

// ── Texte ──────────────────────────────────────────────────────────────────

const sampleBlocks = [
  { id: "1", type: "h1", text: "Titre principal" },
  { id: "2", type: "paragraph", text: "Un paragraphe avec plusieurs mots." },
  { id: "3", type: "todo", text: "à faire", checked: false },
  { id: "4", type: "todo", text: "fait", checked: true },
];

test("textOfBlocks flattens visible text", () => {
  const text = textOfBlocks(sampleBlocks);
  assert.match(text, /Titre principal/);
  assert.match(text, /Un paragraphe/);
});

test("word and char counters agree with the flattened text", () => {
  assert.equal(wordCountOf("un deux trois"), 3);
  assert.equal(wordCountOf("   "), 0);
  assert.equal(countWords(sampleBlocks), 2 + 5 + 2 + 1);
  assert.ok(countChars(sampleBlocks) > 0);
  assert.equal(readingTimeMinutes(200), 1);
  assert.equal(readingTimeMinutes(401), 3);
  assert.equal(countOpenTodos(sampleBlocks), 1);
});

test("excerptOf and searchSnippet return bounded, relevant text", () => {
  assert.ok(excerptOf(sampleBlocks).length > 0);
  const snippet = searchSnippet(sampleBlocks, "paragraphe");
  assert.match(snippet.toLowerCase(), /paragraphe/);
  assert.equal(searchSnippet(sampleBlocks, "introuvable"), excerptOf(sampleBlocks));
});

// ── Sécurité des blocs ─────────────────────────────────────────────────────

test("isSafeImageSrc only allows http(s) and data images", () => {
  assert.equal(isSafeImageSrc("https://example.com/a.png"), true);
  assert.equal(isSafeImageSrc("http://example.com/a.png"), true);
  assert.equal(isSafeImageSrc("javascript:alert(1)"), false);
  assert.equal(isSafeImageSrc(""), false);
  assert.equal(isSafeImageSrc(undefined), true); // absent = rien à charger
  assert.equal(isSafeImageSrc("data:image/png;base64,iVBOR"), true);
  assert.equal(isSafeImageSrc("data:text/html;base64,PHNjcmlwdD4="), false);
});

test("isSafeEmbedUrl only allows https embeds", () => {
  assert.equal(isSafeEmbedUrl("https://www.youtube.com/embed/x"), true);
  assert.equal(isSafeEmbedUrl("http://example.com/embed"), false);
  assert.equal(isSafeEmbedUrl("javascript:alert(1)"), false);
  assert.equal(isSafeEmbedUrl(undefined), true); // absent = rien à embarquer
});

// ── Inline ─────────────────────────────────────────────────────────────────

test("stripInlineMarkers removes formatting markers but keeps the text", () => {
  assert.equal(stripInlineMarkers("**gras** et *italique*"), "gras et italique");
  assert.equal(stripInlineMarkers("texte simple"), "texte simple");
});

test("parseInlineSegments splits formatted runs", () => {
  const segments = parseInlineSegments("avant **gras** après");
  assert.ok(segments.length >= 2);
  const joined = segments.map((s) => s.text).join("");
  assert.equal(joined, "avant gras après");
  assert.ok(segments.some((s) => s.bold && s.text === "gras"));
});
