import { db } from "@/lib/db";
import { deliverPending } from "@/features/notifications/service";
import { releaseExpiredReservations } from "@/features/orders/service";
import { reconcileRefunds } from "@/features/refunds/service";
import { processAgentJobs } from "@/features/vendor-acquisition/agents";

/** Periodic maintenance: expire unpaid reservations, deliver notifications, reconcile refunds, prune expired sessions/buckets, run acquisition agents. */
export async function runJobs() {
  const reservations = await releaseExpiredReservations();
  const notifications = await deliverPending();
  const refunds = await reconcileRefunds();
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const buckets = await db.rateLimitBucket.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 86_400_000) } } });
  const agentJobs = await processAgentJobs(10);
  return {
    reservations,
    notifications,
    refunds,
    prunedSessions: sessions.count,
    prunedRateBuckets: buckets.count,
    agentJobs,
    ranAt: new Date().toISOString(),
  };
}
