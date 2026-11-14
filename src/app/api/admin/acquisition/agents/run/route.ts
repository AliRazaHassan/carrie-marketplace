import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";
import { processAgentJobs } from "@/features/vendor-acquisition/agents";

/** Bounded admin-triggered agent execution for testing when cron is unavailable. */
export const POST = api(async ({ actor, ip }) => {
  const admin = requireAdmin(actor);
  const rl = await rateLimit(`acquisition-run-jobs:${admin.userId}:${ip}`, 6, 3600);
  if (!rl.allowed) throw new AppError("RATE_LIMITED", "Too many manual runs this hour");
  const results = await processAgentJobs(5);
  return {
    ok: true,
    processed: results.length,
    succeeded: results.filter((r) => r.status === "SUCCEEDED").length,
    failed: results.filter((r) => r.status === "FAILED").length,
    queued: results.filter((r) => r.status === "QUEUED").length,
    results,
  };
});
