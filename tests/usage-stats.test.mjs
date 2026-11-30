import test from "node:test";
import assert from "node:assert/strict";
import { computeUsageStats } from "../src/modules/notes/domain/usage-stats.ts";

const NOW = new Date("2026-11-30T12:00:00Z");
const daysAgo = (n) => new Date(NOW.getTime() - n * 86_400_000);

test("computeUsageStats: empty notes → zeros, 182 days", () => {
  const stats = computeUsageStats([], NOW);
  assert.equal(stats.heatmap.length, 182);
  assert.equal(stats.writingStreak, 0);
  assert.equal(stats.activeDays30, 0);
  assert.deepEqual(stats.thisWeek, { created: 0, edited: 0 });
});

test("computeUsageStats: streak counts consecutive active days", () => {
  const notes = [0, 1, 2, 4].map((n) => ({ createdAt: daysAgo(n), updatedAt: daysAgo(n) }));
  const stats = computeUsageStats(notes, NOW);
  assert.equal(stats.writingStreak, 3);
  assert.equal(stats.activeDays30, 4);
});

test("computeUsageStats: streak survives when today is inactive but yesterday is", () => {
  const notes = [{ createdAt: daysAgo(1), updatedAt: daysAgo(1) }];
  assert.equal(computeUsageStats(notes, NOW).writingStreak, 1);
});

test("computeUsageStats: edited counted only when different day than created", () => {
  const notes = [
    { createdAt: daysAgo(10), updatedAt: daysAgo(2) },
    { createdAt: daysAgo(3), updatedAt: daysAgo(3) },
  ];
  const stats = computeUsageStats(notes, NOW);
  assert.equal(stats.thisWeek.created, 1);
  assert.equal(stats.thisWeek.edited, 1);
  assert.equal(stats.lastWeek.created, 1);
});
