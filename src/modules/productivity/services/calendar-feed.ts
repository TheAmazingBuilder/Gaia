import "server-only";

import { recordAudit } from "@/shared/auth/audit";
import {
  buildCalendarFeed,
  generateCalendarFeedToken,
  hashCalendarFeedToken,
  normalizeCalendarFeedToken,
  selectCalendarFeedEvents,
} from "@/modules/productivity/domain/calendar-feed";
import {
  deleteCalendarFeedRecord,
  findCalendarFeedByTokenHash,
  findCalendarFeedByUserId,
  isCalendarFeedTableMissingError,
  setCalendarFeedEnabledRecord,
  touchCalendarFeedFetched,
  upsertCalendarFeedToken,
  type CalendarFeedRecord,
} from "@/modules/productivity/repositories/calendar-feed";
import {
  listUserGoals,
  listUserTasks,
} from "@/modules/productivity/repositories/productivity";
import type {
  GaiaCalendarFeedCreateResponse,
  GaiaCalendarFeedInfo,
  GaiaCalendarFeedStatusResponse,
} from "@/modules/productivity/types";

/**
 * Module 11 tranche 8 - Calendar ICS feed with secret token (no AI).
 *
 * Export only: the codebase has no calendar import path (the import
 * routes accept Markdown / HTML / text notes only), so this tranche
 * ships the subscription feed and its token management, nothing
 * more. Every management entry point degrades to
 * { activated: false } while the gaia_calendar_feeds table is
 * missing (operator db push pending), and the public resolution
 * returns null (the route answers 404), so the app keeps working
 * before activation. Same pattern as the automations service.
 *
 * Token contract, identical to API keys and share links: only the
 * SHA-256 hash is stored, lookup is by hash, and the clear token is
 * returned exactly once - in the create / regenerate response. The
 * status response never contains the token or its hash. Feed data
 * is strictly scoped to the token owner's userId.
 */

function toInfo(record: CalendarFeedRecord): GaiaCalendarFeedInfo {
  return {
    enabled: record.enabled,
    prefix: record.prefix,
    lastFetchedAt: record.lastFetchedAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

const NOT_ACTIVATED_STATUS: GaiaCalendarFeedStatusResponse = {
  activated: false,
  feed: null,
};

/** Current feed state of the user (never the token, never the hash). */
export async function getCalendarFeedStatus(
  userId: string,
): Promise<GaiaCalendarFeedStatusResponse> {
  try {
    const record = await findCalendarFeedByUserId(userId);
    return { activated: true, feed: record ? toInfo(record) : null };
  } catch (error) {
    if (isCalendarFeedTableMissingError(error)) return NOT_ACTIVATED_STATUS;
    throw error;
  }
}

/**
 * Create the feed token, or regenerate it when one already exists
 * (the previous token stops working immediately). The clear token
 * is part of this response only - the caller must show the feed
 * URL once and warn that it cannot be displayed again.
 */
export async function createOrRegenerateCalendarFeed(
  userId: string,
): Promise<GaiaCalendarFeedCreateResponse> {
  try {
    const existing = await findCalendarFeedByUserId(userId);
    const { token, tokenHash, prefix } = generateCalendarFeedToken();
    const record = await upsertCalendarFeedToken(userId, { tokenHash, prefix });
    await recordAudit(
      userId,
      existing ? "calendar_feed.regenerated" : "calendar_feed.created",
      prefix,
    );
    return { activated: true, token, feed: toInfo(record) };
  } catch (error) {
    if (isCalendarFeedTableMissingError(error)) {
      return { activated: false, token: null, feed: null };
    }
    throw error;
  }
}

/** Enable or disable the feed without changing its token. */
export async function setCalendarFeedEnabled(
  userId: string,
  enabled: boolean,
): Promise<GaiaCalendarFeedStatusResponse> {
  try {
    await setCalendarFeedEnabledRecord(userId, enabled);
    const record = await findCalendarFeedByUserId(userId);
    return { activated: true, feed: record ? toInfo(record) : null };
  } catch (error) {
    if (isCalendarFeedTableMissingError(error)) return NOT_ACTIVATED_STATUS;
    throw error;
  }
}

/** Revoke the feed: the token is deleted and the URL dies at once. */
export async function revokeCalendarFeed(
  userId: string,
): Promise<{ activated: boolean; revoked: boolean }> {
  try {
    const revoked = await deleteCalendarFeedRecord(userId);
    if (revoked) await recordAudit(userId, "calendar_feed.revoked");
    return { activated: true, revoked };
  } catch (error) {
    if (isCalendarFeedTableMissingError(error)) {
      return { activated: false, revoked: false };
    }
    throw error;
  }
}

export interface ResolvedCalendarFeed {
  userId: string;
  feedId: string;
}

/**
 * Resolve a presented feed token to its owner, for the public feed
 * route. Returns null for every failure - malformed token, unknown
 * hash, disabled feed, table not created yet - so the route can
 * answer one undifferentiated 404 and never leak which case it was
 * or any other user's data.
 */
export async function resolveCalendarFeedToken(
  rawToken: string,
): Promise<ResolvedCalendarFeed | null> {
  const token = normalizeCalendarFeedToken(rawToken);
  if (!token) return null;
  try {
    const record = await findCalendarFeedByTokenHash(hashCalendarFeedToken(token));
    if (!record || !record.enabled) return null;
    return { userId: record.userId, feedId: record.id };
  } catch (error) {
    if (isCalendarFeedTableMissingError(error)) return null;
    throw error;
  }
}

/** Stamp a successful fetch (best-effort, never throws). */
export async function recordCalendarFeedFetch(feedId: string): Promise<void> {
  await touchCalendarFeedFetched(feedId);
}

/**
 * Build the ICS document of one user: open tasks with a due date
 * and active goals with a deadline, read through the existing
 * productivity repositories (user-scoped, capped) and mapped by
 * the pure domain. Works regardless of the feed table: the caller
 * (public route) has already resolved the token.
 */
export async function buildUserCalendarFeed(
  userId: string,
  now: Date = new Date(),
): Promise<string> {
  const [tasks, goals] = await Promise.all([
    listUserTasks(userId),
    listUserGoals(userId),
  ]);
  const events = selectCalendarFeedEvents(tasks, goals);
  return buildCalendarFeed(events, { now });
}
