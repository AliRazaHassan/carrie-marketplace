/**
 * Local PostgreSQL for development and tests, using real PostgreSQL binaries
 * from the embedded-postgres package (no Docker or system install required).
 * Production must use a managed PostgreSQL instance via DATABASE_URL.
 */
import EmbeddedPostgres from "embedded-postgres";
import path from "node:path";
import fs from "node:fs";

const port = Number(process.env.DEV_DB_PORT ?? 54329);
const dataDir = path.resolve(process.cwd(), ".data", "pg");
const databases = ["marketplace", "marketplace_test", "marketplace_e2e"];

async function main() {
  const fresh = !fs.existsSync(path.join(dataDir, "PG_VERSION"));
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "marketplace",
    password: "marketplace_dev_only",
    port,
    persistent: true,
    onLog: () => undefined,
  });
  if (fresh) await pg.initialise();
  await pg.start();
  for (const name of databases) {
    try {
      await pg.createDatabase(name);
      console.log(`created database ${name}`);
    } catch {
      /* already exists */
    }
  }
  console.log(`PostgreSQL ready on postgresql://marketplace:marketplace_dev_only@localhost:${port}/marketplace`);
  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  setInterval(() => undefined, 1 << 30);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
