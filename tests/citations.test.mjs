import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildBibliography,
  collectCitedSourceIds,
  escapeBibtex,
  formatBibliographyEntry,
  formatCitation,
  isValidBibtexKey,
  parseAuthors,
  shortAuthorLabel,
  sourceToBibtex,
  sourcesToBibtex,
  suggestBibtexKey,
  validateSourceDraft,
} from "../src/modules/knowledge/domain/citations.ts";
import {
  normalizeBlocks,
  parseStoredBlocks,
} from "../src/modules/editor/domain/block-serialization.ts";

const book = {
  id: "s1",
  type: "book",
  title: "Trading in the Zone",
  authors: "Douglas, Mark",
  year: 2000,
  publisher: "Prentice Hall",
  containerTitle: null,
  volume: null,
  issue: null,
  pages: null,
  url: null,
  doi: null,
  bibtexKey: "douglas2000trading",
};

const article = {
  id: "s2",
  type: "article",
  title: "Market Microstructure",
  authors: "Smith, John A. ; Jones, Mary",
  year: 2020,
  publisher: null,
  containerTitle: "Journal of Finance",
  volume: "12",
  issue: "3",
  pages: "45-67",
  url: null,
  doi: "10.1000/xyz123",
  bibtexKey: "smith2020market",
};

const web = {
  id: "s3",
  type: "web",
  title: "ICT Concepts Explained",
  authors: "",
  year: null,
  publisher: null,
  containerTitle: "Example Blog",
  volume: null,
  issue: null,
  pages: null,
  url: "https://example.com/ict",
  doi: null,
  bibtexKey: "anonndict",
};

test("parseAuthors handles Last, First entries separated by semicolons", () => {
  assert.deepEqual(parseAuthors("Smith, John ; Jones, Mary A."), [
    { last: "Smith", first: "John" },
    { last: "Jones", first: "Mary A." },
  ]);
  assert.deepEqual(parseAuthors("Plato"), [{ last: "Plato", first: "" }]);
  assert.deepEqual(parseAuthors("  ; ;"), []);
  assert.deepEqual(parseAuthors(""), []);
});

test("shortAuthorLabel follows the author-year rules", () => {
  assert.equal(shortAuthorLabel("Smith, John"), "Smith");
  assert.equal(shortAuthorLabel("Smith, John ; Jones, Mary"), "Smith & Jones");
  assert.equal(shortAuthorLabel("Smith, J ; Jones, M ; Lee, K"), "Smith et al.");
  assert.equal(shortAuthorLabel(""), "");
});

test("formatCitation renders author-year with optional locator", () => {
  assert.equal(formatCitation(book), "(Douglas, 2000)");
  assert.equal(formatCitation(book, "p. 12"), "(Douglas, 2000, p. 12)");
  assert.equal(formatCitation(article), "(Smith & Jones, 2020)");
  assert.equal(formatCitation(web), "(ICT Concepts Explained, n.d.)");
});

test("formatBibliographyEntry renders each source type", () => {
  assert.equal(
    formatBibliographyEntry(book),
    "Douglas, M. (2000). Trading in the Zone. Prentice Hall.",
  );
  assert.equal(
    formatBibliographyEntry(article),
    "Smith, J. A. & Jones, M. (2020). Market Microstructure. Journal of Finance, 12(3), 45-67. https://doi.org/10.1000/xyz123",
  );
  assert.equal(
    formatBibliographyEntry(web),
    "(n.d.). ICT Concepts Explained. Example Blog. https://example.com/ict",
  );
});

test("collectCitedSourceIds walks children and columns, dedupes in order", () => {
  const blocks = [
    { id: "b1", type: "paragraph", text: "intro" },
    { id: "b2", type: "citation", text: "", citation: { sourceId: "s2" } },
    {
      id: "b3",
      type: "toggle",
      text: "more",
      children: [
        { id: "b4", type: "citation", text: "", citation: { sourceId: "s1" } },
        { id: "b5", type: "citation", text: "", citation: { sourceId: "s2" } },
      ],
    },
    {
      id: "b6",
      type: "columns",
      text: "",
      columns: [
        [{ id: "b7", type: "citation", text: "", citation: { sourceId: "s9" } }],
        [{ id: "b8", type: "citation", text: "", citation: { sourceId: "s1" } }],
      ],
    },
    { id: "b9", type: "citation", text: "" },
  ];
  assert.deepEqual(collectCitedSourceIds(blocks), ["s2", "s1", "s9"]);
});

test("buildBibliography orders deterministically and reports missing ids", () => {
  const { entries, missingIds } = buildBibliography(
    [web, article, book],
    ["s3", "s1", "s2", "s1", "ghost"],
  );
  // Douglas (book) < Smith (article) < title fallback "ICT..." has no
  // author, so its sort key is the title: Douglas < ICT < Smith.
  assert.deepEqual(entries.map((e) => e.id), ["s1", "s3", "s2"]);
  assert.deepEqual(missingIds, ["ghost"]);
});

test("buildBibliography tie-breaks by year then title then id", () => {
  const a = { ...book, id: "a", year: 2010, title: "Beta" };
  const b = { ...book, id: "b", year: 1999, title: "Alpha" };
  const c = { ...book, id: "c", year: null, title: "Gamma" };
  const { entries } = buildBibliography([a, b, c], ["a", "b", "c"]);
  assert.deepEqual(entries.map((e) => e.id), ["b", "a", "c"]);
});

test("suggestBibtexKey is deterministic and collision-safe", () => {
  assert.equal(
    suggestBibtexKey({ authors: "Douglas, Mark", year: 2000, title: "Trading in the Zone" }, new Set()),
    "douglas2000trading",
  );
  assert.equal(
    suggestBibtexKey({ authors: "Lévesque, René", year: 2021, title: "Le trading moderne" }, new Set()),
    "levesque2021trading",
  );
  assert.equal(
    suggestBibtexKey({ authors: "", year: null, title: "The ICT Guide" }, new Set()),
    "anonndict",
  );
  const taken = new Set(["douglas2000trading", "douglas2000tradinga"]);
  assert.equal(
    suggestBibtexKey({ authors: "Douglas, Mark", year: 2000, title: "Trading in the Zone" }, taken),
    "douglas2000tradingb",
  );
});

test("isValidBibtexKey accepts BibTeX-safe keys only", () => {
  assert.equal(isValidBibtexKey("smith2020market"), true);
  assert.equal(isValidBibtexKey("smith:2020-market_v2"), true);
  assert.equal(isValidBibtexKey("smith 2020"), false);
  assert.equal(isValidBibtexKey(""), false);
  assert.equal(isValidBibtexKey("k".repeat(101)), false);
});

test("sourceToBibtex emits typed entries with escaped values", () => {
  assert.equal(
    sourceToBibtex(book),
    [
      "@book{douglas2000trading,",
      "  author = {Douglas, Mark},",
      "  title = {Trading in the Zone},",
      "  publisher = {Prentice Hall},",
      "  year = {2000}",
      "}",
    ].join("\n"),
  );
  assert.equal(
    sourceToBibtex(article),
    [
      "@article{smith2020market,",
      "  author = {Smith, John A. and Jones, Mary},",
      "  title = {Market Microstructure},",
      "  journal = {Journal of Finance},",
      "  volume = {12},",
      "  number = {3},",
      "  pages = {45-67},",
      "  year = {2020},",
      "  doi = {10.1000/xyz123}",
      "}",
    ].join("\n"),
  );
  assert.equal(
    sourceToBibtex(web),
    [
      "@misc{anonndict,",
      "  title = {ICT Concepts Explained},",
      "  howpublished = {\\url{https://example.com/ict}},",
      "  note = {Example Blog}",
      "}",
    ].join("\n"),
  );
  assert.equal(escapeBibtex("A & B_100%"), "A \\& B\\_100\\%");
  assert.equal(sourcesToBibtex([book, web]).split("\n\n").length, 2);
});

test("validateSourceDraft rejects unusable drafts with stable codes", () => {
  assert.equal(validateSourceDraft(book), null);
  assert.equal(validateSourceDraft({ ...book, type: "podcast" }), "SOURCE_TYPE_INVALID");
  assert.equal(validateSourceDraft({ ...book, title: " " }), "SOURCE_TITLE_EMPTY");
  assert.equal(validateSourceDraft({ ...book, year: 999 }), "SOURCE_YEAR_INVALID");
  assert.equal(validateSourceDraft({ ...book, url: "ftp://x" }), "SOURCE_URL_INVALID");
  assert.equal(validateSourceDraft({ ...book, bibtexKey: "bad key" }), "SOURCE_KEY_INVALID");
  assert.equal(
    validateSourceDraft({ ...book, authors: "x".repeat(1001) }),
    "SOURCE_FIELD_TOO_LONG",
  );
});

test("citation blocks survive normalize + parse round-trip", () => {
  const input = [
    {
      id: "c1",
      type: "citation",
      text: "",
      citation: {
        sourceId: "s1",
        locator: " p. 12 ",
        label: "(Douglas, 2000, p. 12)",
        key: "douglas2000trading",
      },
    },
    { id: "p1", type: "paragraph", text: "hello" },
  ];
  const normalized = normalizeBlocks(input);
  assert.deepEqual(normalized[0].citation, {
    sourceId: "s1",
    locator: "p. 12",
    label: "(Douglas, 2000, p. 12)",
    key: "douglas2000trading",
  });
  const parsed = parseStoredBlocks(JSON.parse(JSON.stringify(normalized)));
  assert.deepEqual(parsed[0].citation, normalized[0].citation);
  assert.equal(parsed[1].text, "hello");
});

test("parseStoredBlocks drops a citation without sourceId but keeps the block", () => {
  const parsed = parseStoredBlocks([
    { id: "c1", type: "citation", text: "", citation: { locator: "p. 1" } },
    { id: "c2", type: "citation", text: "", citation: { sourceId: "s1", locator: "  " } },
  ]);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].citation, undefined);
  assert.deepEqual(parsed[1].citation, { sourceId: "s1" });
});
