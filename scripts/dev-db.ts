/**
 * Local MySQL 8 for development and tests.
 * Prefers Docker Compose (`docker-compose.yml`). Falls back to a local mysqld
 * (e.g. winget Oracle.MySQL) with data under `.data/mysql`.
 *
 * Production must use managed MySQL via DATABASE_URL (e.g. Carrie GreenGeeks).
 */
import { spawn, spawnSync, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";

const port = Number(process.env.DEV_DB_PORT ?? 3306);
const user = "marketplace";
const password = "marketplace_dev_only";
const databases = ["marketplace", "marketplace_test", "marketplace_e2e"];
const dataDir = path.resolve(process.cwd(), ".data", "mysql");
const mysqlBinDir = process.env.MYSQL_BIN
  ?? ["C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin", "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin"]
      .find((p) => fs.existsSync(path.join(p, "mysqld.exe")))
  ?? "";

function waitForPort(host: string, p: number, timeoutMs = 60_000): Promise<void> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const socket = net.connect({ host, port: p }, () => {
        socket.end();
        resolve();
      });
      socket.on("error", () => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) reject(new Error(`Timed out waiting for MySQL on ${host}:${p}`));
        else setTimeout(tryOnce, 500);
      });
    };
    tryOnce();
  });
}

function dockerAvailable(): boolean {
  const r = spawnSync("docker", ["compose", "version"], { encoding: "utf8" });
  return r.status === 0;
}

async function startDocker(): Promise<void> {
  console.log("Starting MySQL via Docker Compose…");
  const up = spawnSync("docker", ["compose", "up", "-d"], { cwd: process.cwd(), encoding: "utf8", stdio: "inherit" });
  if (up.status !== 0) throw new Error("docker compose up failed");
  await waitForPort("127.0.0.1", port);
  console.log(`MySQL ready on mysql://${user}:${password}@127.0.0.1:${port}/marketplace`);
}

function mysqlCli(...args: string[]) {
  const mysql = path.join(mysqlBinDir, process.platform === "win32" ? "mysql.exe" : "mysql");
  return execFileSync(mysql, ["-h", "127.0.0.1", "-P", String(port), "-u", "root", ...args], { encoding: "utf8" });
}

async function startLocalMysqld(): Promise<{ stop: () => void }> {
  if (!mysqlBinDir) {
    throw new Error(
      "Docker is not available and MySQL Server binaries were not found. Install Docker Desktop or MySQL 8, then re-run npm run db:start.",
    );
  }
  const mysqld = path.join(mysqlBinDir, process.platform === "win32" ? "mysqld.exe" : "mysqld");
  fs.mkdirSync(dataDir, { recursive: true });
  const initialized = fs.existsSync(path.join(dataDir, "mysql"));
  if (!initialized) {
    console.log("Initializing local MySQL data directory…");
    const init = spawnSync(mysqld, [`--datadir=${dataDir}`, "--initialize-insecure", "--console"], {
      encoding: "utf8",
    });
    // mysqld writes progress to stderr; treat only non-zero exit as failure.
    if (init.status !== 0) {
      console.error(init.stderr || init.stdout);
      throw new Error("mysqld --initialize-insecure failed");
    }
  }

  console.log(`Starting local mysqld on port ${port}…`);
  const child = spawn(
    mysqld,
    [
      `--datadir=${dataDir}`, // spawn passes argv unsplit; spaces in path are fine
      `--port=${port}`,
      "--bind-address=127.0.0.1",
      "--character-set-server=utf8mb4",
      "--collation-server=utf8mb4_unicode_ci",
    ],
    { stdio: ["ignore", "ignore", "pipe"], windowsHide: true },
  );
  child.stderr?.on("data", () => undefined);
  await waitForPort("127.0.0.1", port, 90_000);

  // Ensure app user + databases (idempotent).
  const sql = [
    `CREATE USER IF NOT EXISTS '${user}'@'localhost' IDENTIFIED BY '${password}';`,
    `CREATE USER IF NOT EXISTS '${user}'@'127.0.0.1' IDENTIFIED BY '${password}';`,
    `ALTER USER '${user}'@'localhost' IDENTIFIED BY '${password}';`,
    `ALTER USER '${user}'@'127.0.0.1' IDENTIFIED BY '${password}';`,
    ...databases.flatMap((name) => [
      `CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
      `GRANT ALL PRIVILEGES ON \`${name}\`.* TO '${user}'@'localhost';`,
      `GRANT ALL PRIVILEGES ON \`${name}\`.* TO '${user}'@'127.0.0.1';`,
    ]),
    "FLUSH PRIVILEGES;",
  ].join("\n");
  mysqlCli("-e", sql);

  console.log(`MySQL ready on mysql://${user}:${password}@127.0.0.1:${port}/marketplace`);
  return {
    stop: () => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
    },
  };
}

async function main() {
  if (dockerAvailable()) {
    await startDocker();
    // Keep process alive so `npm run db:start` matches previous embedded-postgres UX.
    process.on("SIGINT", () => process.exit(0));
    process.on("SIGTERM", () => process.exit(0));
    setInterval(() => undefined, 1 << 30);
    return;
  }

  const { stop } = await startLocalMysqld();
  const shutdown = () => {
    stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  setInterval(() => undefined, 1 << 30);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
