import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_VIEW_DEFINITION,
  applyViewQuery,
  collectPropertyCatalog,
  groupNotesForBoard,
  matchViewDefinition,
  normalizeViewDefinition,
  propertyOf,
  resolveVisibleProperties,
  sortViewNotes,
  validateViewDefinition,
  withPropertyValue,
} from "../src/modules/knowledge/domain/note-views.ts";

function note(overrides = {}) {
  return {
    id: "n1",
    title: "Note",
    folderId: null,
    tagIds: [],
    properties: [],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

function prop(key, value, type = "text", options) {
  return options ? { key, value, type, options } : { key, value, type };
}

function def(overrides = {}) {
  return { ...DEFAULT_VIEW_DEFINITION, ...overrides };
}

const STATUS_OPTIONS = ["Todo", "Doing", "Done"];

const notes = [
  note({
    id: "a",
    title: "Alpha",
    folderId: "f1",
    tagIds: ["t1", "t2"],
    properties: [
      prop("Status", "Doing", "select", STATUS_OPTIONS),
      prop("Rating", "4", "number"),
      prop("Due", "2026-02-01", "date"),
      prop("Pinned", "true", "checkbox"),
    ],
    updatedAt: "2026-01-05T00:00:00.000Z",
  }),
  note({
    id: "b",
    title: "Beta",
    folderId: "f2",
    tagIds: ["t1"],
    properties: [
      prop("Status", "Todo", "select", STATUS_OPTIONS),
      prop("Rating", "2", "number"),
      prop("Due", "2026-01-15", "date"),
      prop("Pinned", "false", "checkbox"),
    ],
    updatedAt: "2026-01-04T00:00:00.000Z",
  }),
  note({
    id: "c",
    title: "Gamma",
    folderId: null,
    tagIds: [],
    properties: [prop("Status", "Done", "select", STATUS_OPTIONS)],
    updatedAt: "2026-01-03T00:00:00.000Z",
  }),
  note({ id: "d", title: "Delta", folderId: "f1", tagIds: ["t2"], properties: [] }),
];

// ── normalizeViewDefinition ─────────────────────────────────────────────────

test("normalizeViewDefinition: defaults on empty or broken input", () => {
  assert.deepEqual(normalizeViewDefinition(null), DEFAULT_VIEW_DEFINITION);
  assert.deepEqual(normalizeViewDefinition("not json"), DEFAULT_VIEW_DEFINITION);
  assert.deepEqual(normalizeViewDefinition(42), DEFAULT_VIEW_DEFINITION);
});

test("normalizeViewDefinition: layout override (stored column) wins", () => {
  const parsed = normalizeViewDefinition({ layout: "table" }, "board");
  assert.equal(parsed.layout, "board");
  assert.equal(normalizeViewDefinition({ layout: "nope" }).layout, "table");
});

test("normalizeViewDefinition: drops invalid filters and caps lists", () => {
  const parsed = normalizeViewDefinition({
    filters: [
      { key: "Status", operator: "equals", value: "Done" },
      { key: "", operator: "equals", value: "x" },
      { key: "Rating", operator: "bogus", value: "3" },
      "junk",
    ],
    tagIds: ["t1", "t1", "", 7],
  });
  assert.deepEqual(parsed.filters, [{ key: "Status", operator: "equals", value: "Done" }]);
  assert.deepEqual(parsed.tagIds, ["t1"]);
});

test("validateViewDefinition: catches semantic errors", () => {
  assert.equal(validateViewDefinition(def()), null);
  assert.equal(
    validateViewDefinition(def({ filters: [{ key: "Status", operator: "equals", value: "" }] })),
    "VIEW_FILTER_VALUE_REQUIRED",
  );
  assert.equal(
    validateViewDefinition(def({ filters: [{ key: "Pinned", operator: "isTrue", value: "" }] })),
    null,
  );
});

// ── Catalog ─────────────────────────────────────────────────────────────────

test("collectPropertyCatalog: union of keys, types and select options", () => {
  const catalog = collectPropertyCatalog(notes);
  assert.deepEqual(
    catalog.map((c) => c.key),
    ["Due", "Pinned", "Rating", "Status"],
  );
  const status = catalog.find((c) => c.key === "Status");
  assert.equal(status.type, "select");
  assert.deepEqual(status.options, STATUS_OPTIONS);
  assert.deepEqual(collectPropertyCatalog([]), []);
});

test("resolveVisibleProperties: empty means all, unknown keys dropped", () => {
  const catalog = collectPropertyCatalog(notes);
  assert.deepEqual(resolveVisibleProperties(def(), catalog), [
    "Due",
    "Pinned",
    "Rating",
    "Status",
  ]);
  assert.deepEqual(
    resolveVisibleProperties(def({ visibleProperties: ["status", "Nope"] }), catalog),
    ["Status"],
  );
});

// ── Filtering ───────────────────────────────────────────────────────────────

test("matchViewDefinition: folder scope includes descendants", () => {
  const d = def({ folderId: "f1" });
  assert.equal(matchViewDefinition(notes[0], d, ["f2"]), true);
  assert.equal(matchViewDefinition(notes[1], d, ["f2"]), true);
  assert.equal(matchViewDefinition(notes[1], d, []), false);
  assert.equal(matchViewDefinition(notes[2], d, ["f2"]), false);
});

test("matchViewDefinition: tags must all be present", () => {
  const d = def({ tagIds: ["t1", "t2"] });
  assert.equal(matchViewDefinition(notes[0], d), true);
  assert.equal(matchViewDefinition(notes[1], d), false);
});

test("filters: equals / notEquals are case-insensitive for select", () => {
  const eq = def({ filters: [{ key: "status", operator: "equals", value: "doing" }] });
  assert.equal(matchViewDefinition(notes[0], eq), true);
  assert.equal(matchViewDefinition(notes[1], eq), false);
  const ne = def({ filters: [{ key: "Status", operator: "notEquals", value: "Doing" }] });
  assert.equal(matchViewDefinition(notes[0], ne), false);
  assert.equal(matchViewDefinition(notes[3], ne), true);
});

test("filters: numeric gt/lt compare as numbers, not text", () => {
  const gt = def({ filters: [{ key: "Rating", operator: "gt", value: "3" }] });
  assert.equal(matchViewDefinition(notes[0], gt), true);
  assert.equal(matchViewDefinition(notes[1], gt), false);
  // Missing property never matches gt/lt.
  assert.equal(matchViewDefinition(notes[2], gt), false);
  const lt = def({ filters: [{ key: "Rating", operator: "lt", value: "10" }] });
  assert.equal(matchViewDefinition(notes[0], lt), true);
});

test("filters: date gt/lt are chronological", () => {
  const lt = def({ filters: [{ key: "Due", operator: "lt", value: "2026-01-20" }] });
  assert.equal(matchViewDefinition(notes[0], lt), false);
  assert.equal(matchViewDefinition(notes[1], lt), true);
});

test("filters: contains, isEmpty, isNotEmpty, checkbox states", () => {
  const contains = def({ filters: [{ key: "Status", operator: "contains", value: "oi" }] });
  assert.equal(matchViewDefinition(notes[0], contains), true);
  assert.equal(matchViewDefinition(notes[2], contains), false);

  const empty = def({ filters: [{ key: "Rating", operator: "isEmpty", value: "" }] });
  assert.equal(matchViewDefinition(notes[2], empty), true);
  assert.equal(matchViewDefinition(notes[0], empty), false);

  const notEmpty = def({ filters: [{ key: "Rating", operator: "isNotEmpty", value: "" }] });
  assert.equal(matchViewDefinition(notes[0], notEmpty), true);
  assert.equal(matchViewDefinition(notes[3], notEmpty), false);

  const isTrue = def({ filters: [{ key: "Pinned", operator: "isTrue", value: "" }] });
  assert.equal(matchViewDefinition(notes[0], isTrue), true);
  assert.equal(matchViewDefinition(notes[1], isTrue), false);
  const isFalse = def({ filters: [{ key: "Pinned", operator: "isFalse", value: "" }] });
  assert.equal(matchViewDefinition(notes[1], isFalse), true);
  // A missing checkbox is neither true nor false.
  assert.equal(matchViewDefinition(notes[2], isFalse), false);
});

// ── Sorting ─────────────────────────────────────────────────────────────────

test("sortViewNotes: built-in keys and directions", () => {
  const byTitle = sortViewNotes(notes, def({ sortKey: "title", sortDirection: "asc" }));
  assert.deepEqual(byTitle.map((n) => n.id), ["a", "b", "d", "c"]);
  const byUpdated = sortViewNotes(notes, def({ sortKey: "updatedAt", sortDirection: "desc" }));
  assert.equal(byUpdated[0].id, "a");
});

test("sortViewNotes: numeric property sort, missing values last both ways", () => {
  const asc = sortViewNotes(notes, def({ sortKey: "Rating", sortDirection: "asc" }));
  assert.deepEqual(asc.map((n) => n.id), ["b", "a", "d", "c"]);
  const desc = sortViewNotes(notes, def({ sortKey: "Rating", sortDirection: "desc" }));
  assert.deepEqual(desc.map((n) => n.id), ["a", "b", "d", "c"]);
});

test("sortViewNotes: deterministic tie-break by title then id", () => {
  const tied = [
    note({ id: "z", title: "Same", properties: [prop("Rating", "1", "number")] }),
    note({ id: "y", title: "Same", properties: [prop("Rating", "1", "number")] }),
  ];
  const sorted = sortViewNotes(tied, def({ sortKey: "Rating", sortDirection: "asc" }));
  assert.deepEqual(sorted.map((n) => n.id), ["y", "z"]);
});

test("applyViewQuery: filter + sort combined, empty result is empty", () => {
  const d = def({
    filters: [{ key: "Status", operator: "notEquals", value: "Done" }],
    sortKey: "Rating",
    sortDirection: "desc",
  });
  assert.deepEqual(applyViewQuery(notes, d).map((n) => n.id), ["a", "b", "d"]);
  const none = def({ filters: [{ key: "Status", operator: "equals", value: "Nope" }] });
  assert.deepEqual(applyViewQuery(notes, none), []);
  assert.deepEqual(applyViewQuery([], def()), []);
});

// ── Board grouping ──────────────────────────────────────────────────────────

test("groupNotesForBoard: select options order, empty group last", () => {
  const catalog = collectPropertyCatalog(notes);
  const groups = groupNotesForBoard(notes, "Status", catalog);
  assert.deepEqual(
    groups.map((g) => [g.value, g.notes.map((n) => n.id)]),
    [
      ["Todo", ["b"]],
      ["Doing", ["a"]],
      ["Done", ["c"]],
      [null, ["d"]],
    ],
  );
});

test("groupNotesForBoard: unknown values after options, alphabetical", () => {
  const extra = [
    ...notes,
    note({ id: "e", properties: [prop("Status", "Waiting", "select", STATUS_OPTIONS)] }),
  ];
  const catalog = collectPropertyCatalog(extra);
  const groups = groupNotesForBoard(extra, "Status", catalog);
  assert.deepEqual(
    groups.map((g) => g.value),
    ["Todo", "Doing", "Done", "Waiting", null],
  );
});

test("groupNotesForBoard: no grouping key gives a single group", () => {
  assert.deepEqual(groupNotesForBoard(notes, null), [{ value: null, notes }]);
  assert.deepEqual(groupNotesForBoard([], "Status"), []);
});

// ── Property edit preparation ───────────────────────────────────────────────

test("withPropertyValue: updates in place, keeps type and options", () => {
  const next = withPropertyValue(notes[0].properties, "status", "Done");
  const status = next.find((p) => p.key === "Status");
  assert.equal(status.value, "Done");
  assert.equal(status.type, "select");
  assert.deepEqual(status.options, STATUS_OPTIONS);
  // Original list untouched.
  assert.equal(notes[0].properties[0].value, "Doing");
});

test("withPropertyValue: appends a missing property with catalog fallback", () => {
  const next = withPropertyValue([], "Status", "Todo", {
    type: "select",
    options: STATUS_OPTIONS,
  });
  assert.deepEqual(next, [
    { key: "Status", value: "Todo", type: "select", options: STATUS_OPTIONS },
  ]);
});

test("withPropertyValue: null removes the property (empty column drop)", () => {
  const next = withPropertyValue(notes[0].properties, "Status", null);
  assert.equal(next.some((p) => p.key === "Status"), false);
  assert.equal(next.length, notes[0].properties.length - 1);
});

test("propertyOf: case-insensitive, undefined when absent", () => {
  assert.equal(propertyOf(notes[0], "STATUS")?.value, "Doing");
  assert.equal(propertyOf(notes[3], "Status"), undefined);
});
