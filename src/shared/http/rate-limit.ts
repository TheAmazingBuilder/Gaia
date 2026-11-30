import "server-only";

import { createHash } from "node:crypto";
import { db } from "@/shared/database/client";

let cleanupCounter = 0;

export function clientIpFromRequest(request: Pick<Request, "headers">): string | null {
  // x-real-ip is supplied by the hosting proxy. Do not trust arbitrary
  // X-Forwarded-For values, which clients can spoof outside a trusted proxy.
  return request.headers.get("x-real-ip")?.trim() || null;
}

function digestRateLimitKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/**
 * Atomic PostgreSQL fixed-window limiter shared by every application instance.
 * The UPSERT serializes concurrent requests on the bucket's primary key.
 * Fail closed when the limiter database operation fails.
 */
export interface RateLimitInfo {
  allowed: boolean;
  /** Requests left in the current window (0 when blocked). */
  remaining: number;
  /** Seconds until the current window resets (for the Retry-After header). */
  retryAfterSeconds: number;
}

export async function rateLimitDetailed(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitInfo> {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1) {
    return { allowed: false, remaining: 0, retryAfterSeconds: Math.ceil(windowMs / 1000) || 60 };
  }

  try {
    const bucketKey = digestRateLimitKey(key);
    const rows = await db.$queryRaw<Array<{ count: number; expires_at: Date }>>`
      INSERT INTO "rate_limit_buckets" ("key", "count", "expires_at", "updated_at")
      VALUES (${bucketKey}, 1, NOW() + (${windowMs}::double precision * INTERVAL '1 millisecond'), NOW())
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "rate_limit_buckets"."expires_at" <= NOW() THEN 1
          ELSE "rate_limit_buckets"."count" + 1
        END,
        "expires_at" = CASE
          WHEN "rate_limit_buckets"."expires_at" <= NOW() THEN EXCLUDED."expires_at"
          ELSE "rate_limit_buckets"."expires_at"
        END,
        "updated_at" = NOW()
      RETURNING "count", "expires_at"
    `;

    cleanupCounter += 1;
    if (cleanupCounter >= 128) {
      cleanupCounter = 0;
      void sweepRateLimits().catch(() => undefined);
    }

    if (rows.length !== 1) return { allowed: false, remaining: 0, retryAfterSeconds: 60 };
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((new Date(rows[0].expires_at).getTime() - Date.now()) / 1000),
    );
    return {
      allowed: rows[0].count <= limit,
      remaining: Math.max(0, limit - rows[0].count),
      retryAfterSeconds,
    };
  } catch (error) {
    // Authentication must not silently fall back to per-instance memory limits.
    console.error("[rate-limit] shared limiter unavailable; rejecting request", error);
    return { allowed: false, remaining: 0, retryAfterSeconds: 60 };
  }
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  return (await rateLimitDetailed(key, limit, windowMs)).allowed;
}

/** Remove a bounded batch of expired shared buckets. */
export async function sweepRateLimits(): Promise<void> {
  await db.$executeRaw`
    WITH expired AS (
      SELECT "key"
      FROM "rate_limit_buckets"
      WHERE "expires_at" <= NOW()
      ORDER BY "expires_at" ASC
      LIMIT 500
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM "rate_limit_buckets" AS bucket
    USING expired
    WHERE bucket."key" = expired."key"
      AND bucket."expires_at" <= NOW()
  `;
}
