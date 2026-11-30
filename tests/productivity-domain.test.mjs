import test from "node:test";
import assert from "node:assert/strict";

import {
  completionRate,
  habitStreaks,
  nextRecurrenceDue,
} from "../src/modules/productivity/domain/productivity.ts";

test("nextRecurrenceDue advances daily/weekly/monthly (P07)", () => {
  const due = new Date("2026-11-30T09:00:00.000Z");
  assert.equal(nextRecurrenceDue("daily", due).toISOString(), "2026-12-01T09:00:00.000Z");
  assert.equal(nextRecurrenceDue("weekly", due).toISOString(), "2026-12-07T09:00:00.000Z");
  assert.equal(nextRecurrenceDue("monthly", due).toISOString(), "2026-12-30T09:00:00.000Z");
  assert.equal(nextRecurrenceDue("none", due), null);
});

test("habitStreaks counts current and best runs (P08)", () => {
  const dates = ["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"];
  assert.deepEqual(habitStreaks(dates, "2026-11-30"), { current: 4, best: 4 });
  // Pas encore coché aujourd'hui : la série d'hier reste courante.
  assert.deepEqual(habitStreaks(dates, "2026-12-01"), { current: 4, best: 4 });
  const broken = ["2026-11-20", "2026-11-21", "2026-11-25", "2026-11-26", "2026-11-27"];
  assert.deepEqual(habitStreaks(broken, "2026-11-30"), { current: 0, best: 3 });
  assert.deepEqual(habitStreaks([], "2026-11-30"), { current: 0, best: 0 });
});

test("completionRate handles empty totals (P15)", () => {
  assert.equal(completionRate(0, 0), 0);
  assert.equal(completionRate(3, 4), 0.75);
});
