import { api } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { processAgentJobs } from "@/features/vendor-acquisition/agents";
import { prepareDueFollowUps } from "@/features/vendor-acquisition/follow-ups";
import { db } from "@/lib/db";

export const POST = api(async ({ req }) => {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) throw new AppError("FORBIDDEN", "Invalid cron secret");
  const agentJobs = await processAgentJobs(10);
  const followUps = await prepareDueFollowUps();
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return { agentJobs, followUps, prunedSessions: sessions.count, ranAt: new Date().toISOString() };
}, { allowCrossOrigin: true });
