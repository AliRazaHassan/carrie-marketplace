import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { runJobs } from "@/features/jobs/run";

export const POST = api(async ({ actor }) => {
  const admin = requireAdmin(actor);
  const result = await runJobs();
  await audit(db, admin, "jobs.run_manual", "Jobs", "all", JSON.parse(JSON.stringify(result)));
  return result;
});
