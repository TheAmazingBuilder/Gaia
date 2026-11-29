/**
 * Minimal fixed-window in-memory rate limiter.
 *
 * Copied verbatim (in-memory part only) from Promethe src/lib/rate-limit.ts.
 * Single-process friendly — swap for Upstash or Redis when scaling
 * horizontally. The DB-backed bucket part of Promethe's module is NOT
 * copied: Gaïa has no rate_limit_buckets table and only the auth routes
 * need a guard.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();
const MAX_BUCKETS = 20_000;

export function clientIpFromRequest(request: Pick<Request, "headers">): string | null {
  // Only trust the proxy-provided single IP header. X-Forwarded-For can be
  // client-supplied unless the hosting proxy is explicitly configured to strip it.
  return request.headers.get("x-real-ip")?.trim() || null;
}

/** Returns true when the request is allowed, false when the limit is exceeded. */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (!bucket && buckets.size >= MAX_BUCKETS) {
      sweepRateLimits();
      if (buckets.size >= MAX_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

/** Housekeeping: drop expired buckets (called occasionally). */
export function sweepRateLimits(): void {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}
