import "dotenv/config";
import { runJobs } from "../src/features/jobs/run";
import { db } from "../src/lib/db";

runJobs()
  .then((r) => console.log(JSON.stringify(r, null, 2)))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
