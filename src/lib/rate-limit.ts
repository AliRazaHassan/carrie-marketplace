import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * Fixed-window rate limiter persisted in MySQL so limits hold across
 * server instances and restarts. The upsert and read share a row lock so each request sees its own count.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number; resetAt: Date }> {
  const rows = await db.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO RateLimitBucket (\`key\`, count, resetAt)
      VALUES (${key}, 1, DATE_ADD(NOW(3), INTERVAL ${windowSeconds} SECOND))
      ON DUPLICATE KEY UPDATE
        count = IF(resetAt < NOW(3), 1, count + 1),
        resetAt = IF(resetAt < NOW(3), DATE_ADD(NOW(3), INTERVAL ${windowSeconds} SECOND), resetAt)`;
    return tx.$queryRaw<{ count: number; resetAt: Date }[]>`
      SELECT count, resetAt FROM RateLimitBucket WHERE \`key\` = ${key}`;
  });
  const row = rows[0];
  if (!row) throw new AppError("INTERNAL", "Rate limit bucket missing after upsert");
  return { allowed: row.count <= limit, remaining: Math.max(0, limit - row.count), resetAt: row.resetAt };
}

export async function enforceRateLimit(key: string, limit: number, windowSeconds: number, message = "Too many requests. Please wait and try again.") {
  if (process.env.DISABLE_RATE_LIMIT === "true" && process.env.NODE_ENV !== "production") return;
  const r = await rateLimit(key, limit, windowSeconds);
  if (!r.allowed) throw new AppError("RATE_LIMITED", message, { resetAt: r.resetAt.toISOString() });
}
