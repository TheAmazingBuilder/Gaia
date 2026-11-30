import test from "node:test";
import assert from "node:assert/strict";

import {
  displayCellValue,
  evaluateFormula,
  sortedDataRows,
} from "../src/modules/editor/domain/table.ts";
import {
  childrenListId,
  columnsListId,
  findBlock,
  moveBlockDeep,
} from "../src/modules/editor/domain/tree.ts";

test("evaluateFormula respects arithmetic precedence and parentheses", () => {
  assert.equal(evaluateFormula("=2+3*4", []), "14");
  assert.equal(evaluateFormula("=(2+3)*4", []), "20");
  assert.equal(evaluateFormula("=-2+5", []), "3");
});

test("evaluateFormula resolves direct references and aggregate ranges", () => {
  const rows = [
    ["Item", "Amount"],
    ["A", "10"],
    ["B", "20"],
    ["C", "=B2/2"],
  ];

  assert.equal(evaluateFormula("=B2+B3", rows), "30");
  assert.equal(evaluateFormula("=SUM(B2:B4)", rows), "35");
  assert.equal(evaluateFormula("=AVG(B2:B4)", rows), "11.67");
  assert.equal(evaluateFormula("=MIN(B2:B4)", rows), "5");
  assert.equal(evaluateFormula("=MAX(B2:B4)", rows), "20");
  assert.equal(evaluateFormula("=COUNT(B2:B4)", rows), "3");
});

test("aggregate ranges resolve formula cells beyond column Z", () => {
  const row = Array.from({ length: 27 }, () => "");
  row[0] = "Header";
  row[25] = "2";
  row[26] = "=Z1+1";

  assert.equal(evaluateFormula("=SUM(Z1:AA1)", [row]), "5");
  assert.equal(displayCellValue("=AA1", [row]), "3");
});

test("evaluateFormula rejects malformed expressions and handles division by zero", () => {
  assert.equal(evaluateFormula("=", []), "");
  assert.equal(evaluateFormula("=2+unknown", []), "#ERR");
  assert.equal(evaluateFormula("=2/0", []), "#ERR");
  assert.equal(evaluateFormula("=2+(3", []), "#ERR");
});

test("sortedDataRows keeps the header fixed and sorts numeric formula values", () => {
  const rows = [
    ["Name", "Score"],
    ["A", "10"],
    ["B", "=5*3"],
    ["C", "7"],
  ];

  assert.deepEqual(
    sortedDataRows(rows, 1, "asc", ["text", "number"]),
    [["C", "7"], ["A", "10"], ["B", "=5*3"]],
  );
});

test("moveBlockDeep refuses to move a block into its own descendants", () => {
  const blocks = [{
    id: "parent",
    type: "toggle",
    text: "",
    children: [{ id: "child", type: "paragraph", text: "" }],
  }];

  assert.strictEqual(moveBlockDeep(blocks, "parent", childrenListId("child"), 0), blocks);
  assert.strictEqual(moveBlockDeep(blocks, "parent", columnsListId("child", 0), 0), blocks);
  assert.strictEqual(moveBlockDeep(blocks, "parent", childrenListId("parent"), 0), blocks);
  assert.equal(findBlock(blocks, "parent")?.children?.[0]?.id, "child");
});

test("moveBlockDeep refuses an invalid destination without losing the source block", () => {
  const blocks = [{ id: "source", type: "paragraph", text: "" }];

  assert.strictEqual(moveBlockDeep(blocks, "source", childrenListId("missing"), 0), blocks);
  assert.equal(findBlock(blocks, "source")?.text, "");
});

test("moveBlockDeep preserves a block when moving it into another valid nested list", () => {
  const blocks = [
    { id: "target", type: "toggle", text: "", children: [] },
    { id: "source", type: "paragraph", text: "Keep me" },
  ];

  const moved = moveBlockDeep(blocks, "source", childrenListId("target"), 0);
  assert.equal(findBlock(moved, "source")?.text, "Keep me");
  assert.equal(findBlock(moved, "target")?.children?.[0]?.id, "source");
  assert.equal(findBlock(blocks, "source")?.text, "Keep me");
});
