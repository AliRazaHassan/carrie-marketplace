import { runConnectJobs } from "@/features/payouts/connect-service";
import { db } from "@/lib/db";
import { deliverPending } from "@/features/notifications/service";
import { releaseExpiredReservations } from "@/features/orders/service";
import { reconcileRefunds } from "@/features/refunds/service";

/** Periodic maintenance: expire unpaid reservations, deliver notifications, prune expired sessions/buckets. */
export async function runJobs() {
  const reservations = await releaseExpiredReservations();
  const notifications = await deliverPending();
  const refunds = await reconcileRefunds();
  const connect = await runConnectJobs();
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.emailVerificationToken.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  const buckets = await db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 86_400_000) } } });
  return { connect, reservations, notifications, refunds, prunedSessions: sessions.count, prunedRateBuckets: buckets.count, ranAt: new Date().toISOString() };
}

