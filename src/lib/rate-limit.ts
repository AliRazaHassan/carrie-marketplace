import { db } from "@/lib/db";

export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const now = new Date();
  const existing = await db.rateLimitBucket.findUnique({ where: { key } });
  if (!existing || existing.resetAt <= now) {
    const resetAt = new Date(now.getTime() + windowSeconds * 1000);
    await db.rateLimitBucket.upsert({
      where: { key },
      create: { key, count: 1, resetAt },
      update: { count: 1, resetAt },
    });
    return { allowed: true, remaining: limit - 1, resetAt };
  }
  if (existing.count >= limit) return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  const updated = await db.rateLimitBucket.update({ where: { key }, data: { count: { increment: 1 } } });
  // Judge the incremented count, so parallel requests cannot all pass on the same stale read.
  return { allowed: updated.count <= limit, remaining: Math.max(0, limit - updated.count), resetAt: updated.resetAt };
}
