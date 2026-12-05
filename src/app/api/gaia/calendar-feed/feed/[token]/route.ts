import { NextResponse } from "next/server";
import {
  clientIpFromRequest,
  rateLimitDetailed,
} from "@/shared/http/rate-limit";
import { rateLimitedResponse } from "@/shared/http/api";
import { hashCalendarFeedToken } from "@/modules/productivity/domain/calendar-feed";
import {
  buildUserCalendarFeed,
  recordCalendarFeedFetch,
  resolveCalendarFeedToken,
} from "@/modules/productivity/services/calendar-feed";

/**
 * GET /api/gaia/calendar-feed/feed/<token>[.ics] - public ICS
 * subscription feed (Module 11 tranche 8, no AI).
 *
 * No session: the secret token in the path is the credential, like
 * the /s/[token] share page. Only its SHA-256 hash is looked up.
 * Every failure (malformed token, unknown hash, disabled feed,
 * table not created yet) answers the same plain 404 so nothing
 * leaks about other users or about which case it was. The shared
 * rate limiter (same mechanism as login and search) caps fetches
 * per token and per client IP.
 */

const FEED_LIMIT_PER_TOKEN = 60;
const FEED_LIMIT_PER_IP = 120;
const FEED_WINDOW_MS = 60 * 1000;

function notFound(): NextResponse {
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;

    const tokenLimit = await rateLimitDetailed(
      `calendar-feed:token:${hashCalendarFeedToken(token)}`,
      FEED_LIMIT_PER_TOKEN,
      FEED_WINDOW_MS,
    );
    if (!tokenLimit.allowed) {
      return rateLimitedResponse(tokenLimit, "Too many feed requests. Try again in a moment.");
    }
    const clientIp = clientIpFromRequest(req);
    if (clientIp) {
      const ipLimit = await rateLimitDetailed(
        `calendar-feed:ip:${clientIp}`,
        FEED_LIMIT_PER_IP,
        FEED_WINDOW_MS,
      );
      if (!ipLimit.allowed) {
        return rateLimitedResponse(ipLimit, "Too many feed requests. Try again in a moment.");
      }
    }

    const resolved = await resolveCalendarFeedToken(token);
    if (!resolved) return notFound();

    const ics = await buildUserCalendarFeed(resolved.userId);
    void recordCalendarFeedFetch(resolved.feedId);

    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="gaia-calendar.ics"',
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (error) {
    console.error("[api/gaia/calendar-feed/feed] failed:", error);
    return new NextResponse("Internal error", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
