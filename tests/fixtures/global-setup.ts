import { execSync } from "node:child_process";
import { config } from "dotenv";

export default function setup() {
  config({ path: ".env.test", override: true });
  const url = process.env.DATABASE_URL ?? "";
  if (!/_test$/.test(new URL(url).pathname)) throw new Error("Test DATABASE_URL must target a *_test database");
  // Non-destructive: applies pending migrations. Each integration suite truncates its own data.
  execSync("npx prisma migrate deploy", { stdio: "pipe", env: { ...process.env, DATABASE_URL: url } });
}
