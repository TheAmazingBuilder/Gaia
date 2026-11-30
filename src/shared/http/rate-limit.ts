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
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1) {
    return false;
  }

  try {
    const bucketKey = digestRateLimitKey(key);
    const rows = await db.$queryRaw<Array<{ count: number }>>`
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
      RETURNING "count"
    `;

    cleanupCounter += 1;
    if (cleanupCounter >= 128) {
      cleanupCounter = 0;
      void sweepRateLimits().catch(() => undefined);
    }

    return rows.length === 1 && rows[0].count <= limit;
  } catch (error) {
    // Authentication must not silently fall back to per-instance memory limits.
    console.error("[rate-limit] shared limiter unavailable; rejecting request", error);
    return false;
  }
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
