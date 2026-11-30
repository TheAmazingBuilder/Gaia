import test from "node:test";
import assert from "node:assert/strict";

import {
  displayCellValue,
  evaluateFormula,
  sortedDataRows,
} from "../src/modules/editor/domain/table.ts";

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
  assert.equal(evaluateFormula("=SUM(B2:B4)", rows), "40");
  assert.equal(evaluateFormula("=AVG(B2:B4)", rows), "13.33");
  assert.equal(evaluateFormula("=MIN(B2:B4)", rows), "10");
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
