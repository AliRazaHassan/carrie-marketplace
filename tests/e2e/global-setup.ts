import { execSync } from "node:child_process";
import { E2E_DATABASE_URL } from "../../playwright.config";

/** Migrates and re-seeds the dedicated E2E database so every run starts from the same state. */
export default function globalSetup() {
  const env = { ...process.env, DATABASE_URL: E2E_DATABASE_URL, NODE_ENV: "development" as const };
  execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
  execSync("npx tsx prisma/seed.ts --reset", { env, stdio: "inherit" });
}
