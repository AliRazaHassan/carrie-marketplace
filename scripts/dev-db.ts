/**
 * Local PostgreSQL for development and tests, using real PostgreSQL binaries
 * from the embedded-postgres package (no Docker or system install required).
 * Production must use a managed PostgreSQL instance via DATABASE_URL.
 *
 * Flags:
 *   --recreate-non-utf8   drop and recreate local dev databases that were created with a
 *                         non-UTF8 encoding (deletes their data; local dev only)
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
    // Windows defaults to WIN1252, which cannot store most non-Latin text.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => undefined,
  });
  if (fresh) await pg.initialise();
  await pg.start();
  await ensureUtf8Databases(pg, process.argv.includes("--recreate-non-utf8"));
  console.log(`PostgreSQL ready on postgresql://marketplace:marketplace_dev_only@localhost:${port}/marketplace`);
  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  setInterval(() => undefined, 1 << 30);
}

async function ensureUtf8Databases(pg: EmbeddedPostgres, recreate: boolean) {
  const client = pg.getPgClient("postgres");
  await client.connect();
  try {
    for (const name of databases) {
      const { rows } = await client.query<{ enc: string }>("SELECT pg_encoding_to_char(encoding) AS enc FROM pg_database WHERE datname = $1", [name]);
      if (rows[0] && rows[0].enc !== "UTF8") {
        if (!recreate) {
          console.error(`Database ${name} uses ${rows[0].enc}; non-Latin text will fail. Restart with --recreate-non-utf8 to rebuild it (its data is deleted).`);
          continue;
        }
        await client.query(`DROP DATABASE "${name}" WITH (FORCE)`);
        console.log(`dropped non-UTF8 database ${name}`);
        rows.length = 0;
      }
      if (!rows[0]) {
        await client.query(`CREATE DATABASE "${name}" ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0`);
        console.log(`created database ${name} (UTF8)`);
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
