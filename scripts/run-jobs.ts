import "dotenv/config";
import { processAgentJobs } from "../src/features/vendor-acquisition/agents";
import { prepareDueFollowUps } from "../src/features/vendor-acquisition/follow-ups";
import { db } from "../src/lib/db";

async function main() {
  const agentJobs = await processAgentJobs(25);
  const followUps = await prepareDueFollowUps();
  const sessions = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  console.log(JSON.stringify({ agentJobs, followUps, prunedSessions: sessions.count, ranAt: new Date().toISOString() }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
