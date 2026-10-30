// Unit tests never migrate or connect to a database. Integrations have a separate project.
(process.env as Record<string, string>).NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://unit:unit@localhost:1/marketplace_test";
process.env.SESSION_SECRET = "unit-only-session-secret-at-least-32-characters";
process.env.SANDBOX_WEBHOOK_SECRET = "unit-only-sandbox-secret";
process.env.PAYMENT_PROVIDER = "sandbox";
process.env.AI_PROVIDER = "none";
process.env.EMAIL_PROVIDER = "log";
