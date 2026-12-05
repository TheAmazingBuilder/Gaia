import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildCalendarFeed,
  escapeIcsText,
  foldIcsLine,
  formatIcsUtc,
  generateCalendarFeedToken,
  hashCalendarFeedToken,
  normalizeCalendarFeedToken,
  selectCalendarFeedEvents,
} from "../src/modules/productivity/domain/calendar-feed.ts";

const NOW = new Date("2026-12-05T12:00:00.000Z");

function task(overrides = {}) {
  return {
    id: "task1",
    title: "Write the report",
    description: "",
    status: "todo",
    priority: "medium",
    dueAt: new Date("2026-12-10T14:00:00.000Z"),
    recurrence: "none",
    updatedAt: new Date("2026-12-01T09:00:00.000Z"),
    ...overrides,
  };
}

function goal(overrides = {}) {
  return {
    id: "goal1",
    title: "Ship Gaia",
    description: "",
    deadline: new Date("2027-01-15T14:00:00.000Z"),
    status: "active",
    updatedAt: new Date("2026-12-01T09:00:00.000Z"),
    ...overrides,
  };
}

// ── Token helpers ───────────────────────────────────────────────────────────

test("generated tokens are 64 hex chars with a matching hash and prefix", () => {
  const { token, tokenHash, prefix } = generateCalendarFeedToken();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(tokenHash, hashCalendarFeedToken(token));
  assert.equal(prefix, token.slice(0, 8));
  assert.notEqual(generateCalendarFeedToken().token, token);
});

test("normalizeCalendarFeedToken strips .ics, lowercases and validates shape", () => {
  const { token } = generateCalendarFeedToken();
  assert.equal(normalizeCalendarFeedToken(token), token);
  assert.equal(normalizeCalendarFeedToken(`${token}.ics`), token);
  assert.equal(normalizeCalendarFeedToken(`  ${token.toUpperCase()}.ICS `), token);
  assert.equal(normalizeCalendarFeedToken(""), null);
  assert.equal(normalizeCalendarFeedToken("not-a-token"), null);
  assert.equal(normalizeCalendarFeedToken(token.slice(0, 63)), null);
  assert.equal(normalizeCalendarFeedToken(`${token}0`), null);
  assert.equal(normalizeCalendarFeedToken(`${token}.icsx`), null);
});

// ── ICS primitives ──────────────────────────────────────────────────────────

test("formatIcsUtc renders RFC 5545 UTC timestamps", () => {
  assert.equal(formatIcsUtc(new Date("2026-12-05T01:43:42.000Z")), "20261205T014342Z");
  assert.equal(formatIcsUtc(new Date("2027-01-02T03:04:05.000Z")), "20270102T030405Z");
  assert.throws(() => formatIcsUtc(new Date("not a date")), RangeError);
});

test("escapeIcsText escapes backslash, semicolon, comma and newlines", () => {
  assert.equal(escapeIcsText("a,b;c\\d"), "a\\,b\\;c\\\\d");
  assert.equal(escapeIcsText("line1\nline2"), "line1\\nline2");
  assert.equal(escapeIcsText("line1\r\nline2"), "line1\\nline2");
  assert.equal(escapeIcsText("plain text"), "plain text");
});

test("foldIcsLine leaves short lines untouched", () => {
  assert.equal(foldIcsLine("SUMMARY:Short"), "SUMMARY:Short");
  const exactly75 = "X".repeat(75);
  assert.equal(foldIcsLine(exactly75), exactly75);
});

test("foldIcsLine folds long ASCII lines at 75 octets with a leading space", () => {
  const line = `SUMMARY:${"a".repeat(200)}`;
  const folded = foldIcsLine(line);
  const physical = folded.split("\r\n");
  assert.ok(physical.length > 1);
  for (const part of physical) {
    assert.ok(Buffer.byteLength(part, "utf8") <= 75, `line too long: ${part.length}`);
  }
  for (const part of physical.slice(1)) {
    assert.ok(part.startsWith(" "));
  }
  // Unfolding (remove CRLF + first space) restores the logical line.
  assert.equal(folded.replace(/\r\n /g, ""), line);
});

test("foldIcsLine never splits a multi-byte UTF-8 character", () => {
  const line = `SUMMARY:${"é".repeat(80)}`;
  const folded = foldIcsLine(line);
  for (const part of folded.split("\r\n")) {
    assert.ok(Buffer.byteLength(part, "utf8") <= 75);
  }
  assert.equal(folded.replace(/\r\n /g, ""), line);
});

// ── Event selection ─────────────────────────────────────────────────────────

test("selectCalendarFeedEvents keeps open tasks and active goals only", () => {
  const events = selectCalendarFeedEvents(
    [
      task(),
      task({ id: "done1", status: "done" }),
      task({ id: "nodate", dueAt: null }),
      task({ id: "baddate", dueAt: new Date("nope") }),
    ],
    [goal(), goal({ id: "done2", status: "done" }), goal({ id: "nodate2", deadline: null })],
  );
  assert.deepEqual(
    events.map((e) => e.uid),
    ["gaia-task-task1@gaia", "gaia-goal-goal1@gaia"],
  );
});

test("events last one hour, sort by start and carry stable UIDs", () => {
  const later = task({ id: "later", dueAt: new Date("2026-12-20T14:00:00.000Z") });
  const earlier = task({ id: "earlier", dueAt: new Date("2026-12-06T14:00:00.000Z") });
  const events = selectCalendarFeedEvents([later, earlier], []);
  assert.deepEqual(
    events.map((e) => e.uid),
    ["gaia-task-earlier@gaia", "gaia-task-later@gaia"],
  );
  assert.equal(events[0].end.getTime() - events[0].start.getTime(), 60 * 60 * 1000);
  // Same input, same UIDs (calendar apps update in place).
  const again = selectCalendarFeedEvents([later, earlier], []);
  assert.deepEqual(
    again.map((e) => e.uid),
    events.map((e) => e.uid),
  );
});

test("task priority maps to RFC 5545 PRIORITY values", () => {
  const events = selectCalendarFeedEvents(
    [
      task({ id: "h", priority: "high" }),
      task({ id: "m", priority: "medium" }),
      task({ id: "l", priority: "low" }),
      task({ id: "x", priority: "bogus" }),
    ],
    [],
  );
  const byId = Object.fromEntries(events.map((e) => [e.uid, e.priority]));
  assert.equal(byId["gaia-task-h@gaia"], 1);
  assert.equal(byId["gaia-task-m@gaia"], 5);
  assert.equal(byId["gaia-task-l@gaia"], 9);
  assert.equal(byId["gaia-task-x@gaia"], null);
});

// ── Full document ───────────────────────────────────────────────────────────

test("buildCalendarFeed produces a valid empty VCALENDAR", () => {
  const ics = buildCalendarFeed([], { now: NOW });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("VERSION:2.0\r\n"));
  assert.ok(ics.includes("X-WR-CALNAME:Gaia\r\n"));
  assert.ok(!ics.includes("VEVENT"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  // CRLF only: no bare LF.
  assert.ok(!/(?<!\r)\n/.test(ics));
});

test("buildCalendarFeed renders escaped events with DTSTAMP from now", () => {
  const events = selectCalendarFeedEvents(
    [
      task({
        title: "Review, sign; send \\ final",
        description: "First line\nSecond line",
      }),
    ],
    [goal()],
  );
  const ics = buildCalendarFeed(events, { now: NOW });
  assert.ok(ics.includes("BEGIN:VEVENT\r\n"));
  assert.ok(ics.includes("UID:gaia-task-task1@gaia\r\n"));
  assert.ok(ics.includes("DTSTAMP:20261205T120000Z\r\n"));
  assert.ok(ics.includes("DTSTART:20261210T140000Z\r\n"));
  assert.ok(ics.includes("DTEND:20261210T150000Z\r\n"));
  assert.ok(ics.includes("SUMMARY:Review\\, sign\\; send \\\\ final\r\n"));
  assert.ok(ics.includes("DESCRIPTION:First line\\nSecond line\r\n"));
  assert.ok(ics.includes("PRIORITY:5\r\n"));
  assert.ok(ics.includes("CATEGORIES:Task\r\n"));
  assert.ok(ics.includes("UID:gaia-goal-goal1@gaia\r\n"));
  assert.ok(ics.includes("CATEGORIES:Goal\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
});

test("buildCalendarFeed omits empty descriptions and folds long summaries", () => {
  const events = selectCalendarFeedEvents(
    [task({ title: "Long ".repeat(40).trim(), description: "   " })],
    [],
  );
  const ics = buildCalendarFeed(events, { now: NOW });
  assert.ok(!ics.includes("DESCRIPTION:"));
  for (const part of ics.split("\r\n")) {
    assert.ok(Buffer.byteLength(part, "utf8") <= 75, `physical line too long: ${part}`);
  }
});
