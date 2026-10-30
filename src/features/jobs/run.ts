import { reconcileRefunds } from "@/features/refunds/service";
import { db } from "@/lib/db";
import { deliverPending } from "@/features/notifications/service";
import { releaseExpiredReservations } from "@/features/orders/service";

/** Periodic maintenance: expire unpaid reservations, deliver notifications, prune expired sessions/buckets. */
export async function runJobs() {
  const reservations = await releaseExpiredReservations();
  const refunds = await reconcileRefunds();
  const notifications = await deliverPending();
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const buckets = await db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 86_400_000) } } });
  return { reservations, refunds, notifications, prunedSessions: sessions.count, prunedRateBuckets: buckets.count, ranAt: new Date().toISOString() };
}

