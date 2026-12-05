/**
 * Gaia - Module 11 tranche 8 : flux calendrier ICS (sans IA).
 *
 * Pure domain logic only - no DB, no I/O. This file owns:
 *  - the feed token helpers (generation, SHA-256 hash, URL
 *    normalization), following the established codebase pattern of
 *    API keys (shared/auth/api-key-domain.ts) and share links
 *    (sharing/services/access.ts): only the hash is stored, the
 *    clear token is shown once at creation or regeneration;
 *  - the iCalendar (RFC 5545) generation: event mapping from tasks
 *    and goals, UTC timestamps, text escaping, 75-octet line
 *    folding, stable UIDs and DTSTAMP.
 *
 * Scope decision (audit, tranche 8): the feed carries open tasks
 * with a due date and active goals with a deadline - the two
 * commitment-like dated items of the productivity module. Habits
 * are excluded: a Habit has no scheduled date, only past check-ins
 * (HabitCheck dates), so there is nothing to put on a calendar.
 * Note and flashcard review dates (nextReviewAt) are excluded too:
 * they are spaced-repetition dues already surfaced by the Today
 * view, and exporting them would flood the calendar. Done tasks
 * and done goals are excluded: a subscription feed shows what is
 * still ahead. Task recurrence stays a single event: in Gaia a
 * recurring task spawns its next occurrence on completion (P07),
 * it is not a fixed series, so no RRULE is emitted.
 */
import { createHash, randomBytes } from "node:crypto";

// ── Feed token ──────────────────────────────────────────────────────────────

export const CALENDAR_FEED_TOKEN_BYTES = 32;

/** SHA-256 hex digest of a clear feed token (storage + lookup key). */
export function hashCalendarFeedToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/**
 * New feed token: 32 random bytes as hex (64 chars), with its hash
 * and a displayable prefix. The clear token is returned to the
 * caller exactly once (creation / regeneration response) and never
 * stored - same contract as generateApiKey.
 */
export function generateCalendarFeedToken(): {
  token: string;
  tokenHash: string;
  prefix: string;
} {
  const token = randomBytes(CALENDAR_FEED_TOKEN_BYTES).toString("hex");
  return { token, tokenHash: hashCalendarFeedToken(token), prefix: token.slice(0, 8) };
}

const FEED_TOKEN_PATTERN = /^[a-f0-9]{64}$/;

/**
 * Normalize a token presented in the feed URL: trim, drop an
 * optional ".ics" suffix (calendar apps and users often append it),
 * lowercase, then require the exact generated shape. Returns null
 * for anything else so the public route can answer 404 without
 * touching the database.
 */
export function normalizeCalendarFeedToken(raw: string): string | null {
  const token = raw.trim().replace(/\.ics$/i, "").toLowerCase();
  return FEED_TOKEN_PATTERN.test(token) ? token : null;
}

// ── iCalendar primitives ────────────────────────────────────────────────────

const CRLF = "\r\n";
const MAX_LINE_OCTETS = 75;
const encoder = new TextEncoder();

/** RFC 5545 UTC timestamp: YYYYMMDDTHHMMSSZ. Throws on invalid dates. */
export function formatIcsUtc(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("formatIcsUtc: invalid date");
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * RFC 5545 TEXT escaping: backslash first, then semicolon, comma
 * and newlines. CR characters are dropped (CRLF in source text
 * becomes the escaped \n).
 */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n/g, "\\n")
    .replace(/\r/g, "\\n")
    .replace(/\n/g, "\\n");
}

/**
 * RFC 5545 line folding: no physical line longer than 75 octets.
 * Continuation lines start with a single space (counted in the 75).
 * Folding walks code points and counts UTF-8 octets, so a
 * multi-byte character is never split across lines.
 */
export function foldIcsLine(line: string): string {
  if (encoder.encode(line).length <= MAX_LINE_OCTETS) return line;
  const physical: string[] = [];
  let current = "";
  let currentOctets = 0;
  let budget = MAX_LINE_OCTETS;
  for (const char of line) {
    const charOctets = encoder.encode(char).length;
    if (currentOctets + charOctets > budget) {
      physical.push(current);
      current = ` ${char}`;
      currentOctets = 1 + charOctets;
      budget = MAX_LINE_OCTETS;
    } else {
      current += char;
      currentOctets += charOctets;
    }
  }
  physical.push(current);
  return physical.join(CRLF);
}

function icsLine(name: string, value: string): string {
  return foldIcsLine(`${name}:${value}`);
}

// ── Event mapping ───────────────────────────────────────────────────────────

/** Minimal task shape consumed by the feed (subset of GaiaTask). */
export interface CalendarFeedTaskInput {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  dueAt: Date | null;
  recurrence: string;
  updatedAt: Date;
}

/** Minimal goal shape consumed by the feed (subset of Goal). */
export interface CalendarFeedGoalInput {
  id: string;
  title: string;
  description: string;
  deadline: Date | null;
  status: string;
  updatedAt: Date;
}

export interface CalendarFeedEvent {
  uid: string;
  summary: string;
  description: string;
  start: Date;
  end: Date;
  /** RFC 5545 PRIORITY: 1 high, 5 medium, 9 low; null omits the line. */
  priority: number | null;
  categories: string;
  lastModified: Date;
}

const EVENT_DURATION_MS = 60 * 60 * 1000;

function isValidDate(date: Date | null): date is Date {
  return date !== null && !Number.isNaN(date.getTime());
}

function taskPriorityValue(priority: string): number | null {
  if (priority === "high") return 1;
  if (priority === "medium") return 5;
  if (priority === "low") return 9;
  return null;
}

/**
 * Select and map the feed events: open tasks with a due date and
 * active goals with a deadline, sorted by start then UID so the
 * output is deterministic. Each event lasts one hour from its due
 * instant (Gaia due dates are instants, set at 09:00 local by the
 * task UI). UIDs are stable per source row, so calendar apps
 * update events in place instead of duplicating them.
 */
export function selectCalendarFeedEvents(
  tasks: CalendarFeedTaskInput[],
  goals: CalendarFeedGoalInput[],
): CalendarFeedEvent[] {
  const events: CalendarFeedEvent[] = [];
  for (const task of tasks) {
    if (task.status === "done" || !isValidDate(task.dueAt)) continue;
    events.push({
      uid: `gaia-task-${task.id}@gaia`,
      summary: task.title,
      description: task.description,
      start: task.dueAt,
      end: new Date(task.dueAt.getTime() + EVENT_DURATION_MS),
      priority: taskPriorityValue(task.priority),
      categories: "Task",
      lastModified: task.updatedAt,
    });
  }
  for (const goal of goals) {
    if (goal.status === "done" || !isValidDate(goal.deadline)) continue;
    events.push({
      uid: `gaia-goal-${goal.id}@gaia`,
      summary: goal.title,
      description: goal.description,
      start: goal.deadline,
      end: new Date(goal.deadline.getTime() + EVENT_DURATION_MS),
      priority: null,
      categories: "Goal",
      lastModified: goal.updatedAt,
    });
  }
  events.sort(
    (a, b) => a.start.getTime() - b.start.getTime() || a.uid.localeCompare(b.uid),
  );
  return events;
}

export const CALENDAR_FEED_NAME = "Gaia";

/**
 * Build the complete VCALENDAR document. `now` becomes the DTSTAMP
 * of every event (injectable for tests). The output always uses
 * CRLF line endings and ends with a final CRLF, as calendar apps
 * (Google, Apple, Outlook) expect from a subscription feed.
 */
export function buildCalendarFeed(
  events: CalendarFeedEvent[],
  options: { now?: Date; calendarName?: string } = {},
): string {
  const now = options.now ?? new Date();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gaia//Calendar Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    icsLine("X-WR-CALNAME", escapeIcsText(options.calendarName ?? CALENDAR_FEED_NAME)),
  ];
  for (const event of events) {
    lines.push("BEGIN:VEVENT");
    lines.push(icsLine("UID", event.uid));
    lines.push(icsLine("DTSTAMP", formatIcsUtc(now)));
    lines.push(icsLine("DTSTART", formatIcsUtc(event.start)));
    lines.push(icsLine("DTEND", formatIcsUtc(event.end)));
    if (isValidDate(event.lastModified)) {
      lines.push(icsLine("LAST-MODIFIED", formatIcsUtc(event.lastModified)));
    }
    lines.push(icsLine("SUMMARY", escapeIcsText(event.summary)));
    if (event.description.trim() !== "") {
      lines.push(icsLine("DESCRIPTION", escapeIcsText(event.description)));
    }
    if (event.priority !== null) {
      lines.push(icsLine("PRIORITY", String(event.priority)));
    }
    lines.push(icsLine("CATEGORIES", escapeIcsText(event.categories)));
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.join(CRLF)}${CRLF}`;
}
