// Fixed-window rate limiting backed by the RateLimit table, so limits hold
// across restarts and multiple web instances. No server-only import: the
// worker uses pruneRateLimits().
import { prisma } from '@/lib/prisma';

export type Limit = { limit: number; windowMs: number };
export type HitResult = { allowed: boolean; retryAfterMs: number };

// Counts one attempt against `key`. A single upsert both resets an expired
// window and increments, so concurrent requests can't slip past the limit.
// Times are UTC to match how Prisma stores DateTime columns.
export async function hit(
  key: string,
  { limit, windowMs }: Limit
): Promise<HitResult> {
  const [row] = await prisma.$queryRaw<
    { count: number; retryAfterMs: number }[]
  >`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (
      ${key},
      1,
      (now() AT TIME ZONE 'UTC') + ${windowMs}::int * interval '1 millisecond'
    )
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'UTC') THEN 1
        ELSE "RateLimit"."count" + 1
      END,
      "resetAt" = CASE
        WHEN "RateLimit"."resetAt" <= (now() AT TIME ZONE 'UTC') THEN EXCLUDED."resetAt"
        ELSE "RateLimit"."resetAt"
      END
    RETURNING
      "count",
      GREATEST(
        0,
        CEIL(EXTRACT(EPOCH FROM "resetAt" - (now() AT TIME ZONE 'UTC')) * 1000)
      )::int AS "retryAfterMs"`;

  return { allowed: row.count <= limit, retryAfterMs: row.retryAfterMs };
}

// User-facing message for the longest wait among blocked results.
export function tooManyAttempts(blocked: HitResult[], what: string) {
  const minutes = Math.max(
    1,
    Math.ceil(Math.max(...blocked.map((r) => r.retryAfterMs)) / 60_000)
  );
  return `Too many ${what} attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

export async function resetLimit(key: string) {
  await prisma.rateLimit.deleteMany({ where: { key } });
}

export async function pruneRateLimits() {
  const { count } = await prisma.rateLimit.deleteMany({
    where: { resetAt: { lt: new Date() } }
  });
  return count;
}
