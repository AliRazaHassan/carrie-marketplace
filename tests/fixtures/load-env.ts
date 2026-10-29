import { config } from "dotenv";

config({ path: ".env.test", override: true });
(process.env as Record<string, string>).NODE_ENV = "test";
process.env.DISABLE_RATE_LIMIT = "false";
if (!/_test\b|_test$/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Refusing to run tests: DATABASE_URL must point at a *_test database");
}
