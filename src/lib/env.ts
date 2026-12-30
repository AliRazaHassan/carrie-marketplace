import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().min(1),
    APP_URL: z.string().url().default("http://localhost:3000"),
    SESSION_SECRET: z.string().min(32),
    ADMIN_EMAIL: z.string().email().default("admin@example.com"),
    ADMIN_PASSWORD: z.string().min(8).optional(),
    ADMIN_NAME: z.string().default("Acquisition Admin"),
    MARKETPLACE_NAME: z.string().default("Carrie Marketplace"),
    MARKETPLACE_SUPPORT_EMAIL: z.string().email().default("support@example.com"),
    AI_PROVIDER: z.enum(["openai", "gemini", "none"]).default("none"),
    OPENAI_API_KEY: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
    OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
    OPENAI_MODEL: z.string().default("gpt-4o-mini"),
    EMAIL_PROVIDER: z.enum(["log", "resend", "smtp"]).default("log"),
    RESEND_API_KEY: z.string().optional(),
    RESEND_WEBHOOK_SECRET: z.string().optional(),
    RESEND_RECEIVING_API_KEY: z.string().optional(),
    EMAIL_REPLY_TO: z.string().email().optional().or(z.literal("")),
    EMAIL_DAILY_CAP: z.coerce.number().int().min(1).max(100).default(15),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    EMAIL_OUTREACH_ENABLED: z.string().optional(),
    OUTREACH_TEST_EMAIL: z.string().email().optional().or(z.literal("")),
    EMAIL_FROM: z.string().default("Carrie Acquisition <no-reply@example.com>"),
    CRON_SECRET: z.string().min(16).optional(),
    GOOGLE_PLACES_API_KEY: z.string().optional(),
    WHATSAPP_ACCESS_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    CARRIE_API_URL: z.string().optional(),
    CARRIE_API_TOKEN: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.AI_PROVIDER === "openai" && !v.OPENAI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["OPENAI_API_KEY"], message: "required when AI_PROVIDER=openai" });
    }
    if (v.AI_PROVIDER === "gemini" && !v.GEMINI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["GEMINI_API_KEY"], message: "required when AI_PROVIDER=gemini" });
    }
    if (v.EMAIL_PROVIDER === "resend" && !v.RESEND_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "required when EMAIL_PROVIDER=resend" });
    }
  });

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export function appUrl(): string {
  return process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000";
}

export function resetEnvCache() {
  cached = null;
}
