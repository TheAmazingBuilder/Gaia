import { db } from "@/shared/database/client";

/**
 * Module 11 tranche 8 - Calendar feed token persistence.
 *
 * The gaia_calendar_feeds table only exists after the operator runs
 * `npx prisma db push` (see the tranche 8 operator checklist).
 * Until then every query fails with Prisma P2021 ("table does not
 * exist"), and a stale generated client may not even expose the
 * delegate. Both cases are reported as CalendarFeedTableMissingError
 * so services can degrade to an "a activer" state and the public
 * feed route can answer 404 instead of breaking the app. Same
 * pattern as repositories/flashcards.ts (knowledge module).
 *
 * One row per user: userId is unique, tokenHash is unique. Only
 * the SHA-256 hash of the feed token is stored (see
 * domain/calendar-feed.ts); the clear token exists only in the
 * creation / regeneration response.
 */

export class CalendarFeedTableMissingError extends Error {
  constructor() {
    super("gaia_calendar_feeds table is not available yet");
    this.name = "CalendarFeedTableMissingError";
  }
}

export function isCalendarFeedTableMissingError(error: unknown): boolean {
  if (error instanceof CalendarFeedTableMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021" || code === "P2022") return true;
  const message = error instanceof Error ? error.message : "";
  return message.includes("gaia_calendar_feeds") && message.includes("does not exist");
}

export interface CalendarFeedRecord {
  id: string;
  userId: string;
  tokenHash: string;
  prefix: string;
  enabled: boolean;
  lastFetchedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface CalendarFeedDelegate {
  findUnique(args: Record<string, unknown>): Promise<CalendarFeedRecord | null>;
  upsert(args: Record<string, unknown>): Promise<CalendarFeedRecord>;
  updateMany(args: Record<string, unknown>): Promise<{ count: number }>;
  deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
  update(args: Record<string, unknown>): Promise<CalendarFeedRecord>;
}

function calendarFeedDelegate(): CalendarFeedDelegate {
  const delegate = (db as unknown as { gaiaCalendarFeed?: CalendarFeedDelegate })
    .gaiaCalendarFeed;
  if (!delegate) throw new CalendarFeedTableMissingError();
  return delegate;
}

async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isCalendarFeedTableMissingError(error)) {
      throw new CalendarFeedTableMissingError();
    }
    throw error;
  }
}

export function findCalendarFeedByUserId(
  userId: string,
): Promise<CalendarFeedRecord | null> {
  return run(() => calendarFeedDelegate().findUnique({ where: { userId } }));
}

export function findCalendarFeedByTokenHash(
  tokenHash: string,
): Promise<CalendarFeedRecord | null> {
  return run(() => calendarFeedDelegate().findUnique({ where: { tokenHash } }));
}

/**
 * Create the user's feed row or replace its token (regeneration).
 * Regenerating also re-enables the feed: asking for a new token
 * means the feed is wanted again. The previous token stops working
 * immediately because its hash is overwritten.
 */
export function upsertCalendarFeedToken(
  userId: string,
  data: { tokenHash: string; prefix: string },
): Promise<CalendarFeedRecord> {
  return run(() =>
    calendarFeedDelegate().upsert({
      where: { userId },
      create: { userId, tokenHash: data.tokenHash, prefix: data.prefix, enabled: true },
      update: { tokenHash: data.tokenHash, prefix: data.prefix, enabled: true },
    }),
  );
}

/** Toggle the feed on or off. Returns false when no feed row exists. */
export async function setCalendarFeedEnabledRecord(
  userId: string,
  enabled: boolean,
): Promise<boolean> {
  const result = await run(() =>
    calendarFeedDelegate().updateMany({ where: { userId }, data: { enabled } }),
  );
  return result.count > 0;
}

/** Revoke the feed: the row (and with it the token hash) is deleted. */
export async function deleteCalendarFeedRecord(userId: string): Promise<boolean> {
  const result = await run(() =>
    calendarFeedDelegate().deleteMany({ where: { userId } }),
  );
  return result.count > 0;
}

/**
 * Stamp the last successful fetch. Never throws: fetch statistics
 * must neither break nor slow down the public feed route.
 */
export async function touchCalendarFeedFetched(feedId: string): Promise<boolean> {
  try {
    await calendarFeedDelegate().update({
      where: { id: feedId },
      data: { lastFetchedAt: new Date() },
    });
    return true;
  } catch {
    return false;
  }
}
