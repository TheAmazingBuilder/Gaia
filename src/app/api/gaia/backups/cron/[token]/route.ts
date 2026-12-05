import { NextResponse } from "next/server";
import {
  clientIpFromRequest,
  rateLimitDetailed,
} from "@/shared/http/rate-limit";
import { rateLimitedResponse } from "@/shared/http/api";
import { hashBackupToken } from "@/modules/notes/domain/backups";
import { runScheduledBackup } from "@/modules/notes/services/backups";

/**
 * POST /api/gaia/backups/cron/<token> - public scheduled-backup
 * trigger (Module 11 tranche 10, no AI).
 *
 * The app has no server-side scheduler, so an external scheduler
 * (Vercel Cron, GitHub Actions, cron-job.org...) calls this URL
 * with the secret token in the path - the token is the credential,
 * like the calendar feed URL. Only its SHA-256 hash is looked up.
 * Every credential failure (malformed token, unknown hash, tables
 * not created yet) answers the same plain 404 so nothing leaks.
 * A valid token answers { ran } only: whether a backup was due
 * and ran, never any user data. The shared rate limiter caps
 * calls per token and per client IP.
 */

const CRON_LIMIT_PER_TOKEN = 30;
const CRON_LIMIT_PER_IP = 120;
const CRON_WINDOW_MS = 60 * 1000;

function notFound(): NextResponse {
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;

    const tokenLimit = await rateLimitDetailed(
      `backup-cron:token:${hashBackupToken(token)}`,
      CRON_LIMIT_PER_TOKEN,
      CRON_WINDOW_MS,
    );
    if (!tokenLimit.allowed) {
      return rateLimitedResponse(tokenLimit, "Too many backup requests. Try again in a moment.");
    }
    const clientIp = clientIpFromRequest(req);
    if (clientIp) {
      const ipLimit = await rateLimitDetailed(
        `backup-cron:ip:${clientIp}`,
        CRON_LIMIT_PER_IP,
        CRON_WINDOW_MS,
      );
      if (!ipLimit.allowed) {
        return rateLimitedResponse(ipLimit, "Too many backup requests. Try again in a moment.");
      }
    }

    const result = await runScheduledBackup(token);
    if (!result) return notFound();
    return NextResponse.json({ ran: result.ran });
  } catch {
    // Never leak internals on the public trigger surface.
    return notFound();
  }
}
