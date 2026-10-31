import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DATABASE_URL: z.string().url(),
    APP_URL: z.string().url().default("http://localhost:3000"),
    SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),

    PAYMENT_PROVIDER: z.enum(["sandbox", "stripe"]).default("sandbox"),
    ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION: z.enum(["true", "false"]).default("false"),
    SANDBOX_WEBHOOK_SECRET: z.string().min(16).optional(),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),

    AI_PROVIDER: z.enum(["openai", "none"]).default("none"),
    OPENAI_API_KEY: z.string().optional(),
    OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
    OPENAI_MODEL: z.string().default("gpt-4o-mini"),

    // Optional chat TTS (ElevenLabs) — never used for phone calling in this product surface
    ELEVENLABS_API_KEY: z.string().optional(),
    ELEVENLABS_VOICE_ID: z.string().optional(),
    ELEVENLABS_TTS_MODEL: z.string().optional(),

    EMAIL_PROVIDER: z.enum(["log", "resend"]).default("log"),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default("Marketplace <no-reply@example.com>"),

    STORAGE_DRIVER: z.enum(["local"]).default("local"),
    UPLOAD_DIR: z.string().default(".data/uploads"),

    CRON_SECRET: z.string().min(16).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.PAYMENT_PROVIDER === "stripe") {
      if (!v.STRIPE_SECRET_KEY) ctx.addIssue({ code: "custom", path: ["STRIPE_SECRET_KEY"], message: "required when PAYMENT_PROVIDER=stripe" });
      if (!v.STRIPE_WEBHOOK_SECRET) ctx.addIssue({ code: "custom", path: ["STRIPE_WEBHOOK_SECRET"], message: "required when PAYMENT_PROVIDER=stripe" });
    }
    if (v.PAYMENT_PROVIDER === "sandbox" && !v.SANDBOX_WEBHOOK_SECRET) {
      ctx.addIssue({ code: "custom", path: ["SANDBOX_WEBHOOK_SECRET"], message: "required when PAYMENT_PROVIDER=sandbox" });
    }
    if (v.NODE_ENV === "production" && v.PAYMENT_PROVIDER === "sandbox" && v.ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION !== "true") {
      ctx.addIssue({ code: "custom", path: ["PAYMENT_PROVIDER"], message: "sandbox payments are refused in production unless ALLOW_SANDBOX_PAYMENTS_IN_PRODUCTION=true (staging only)" });
    }
    if (v.AI_PROVIDER === "openai" && !v.OPENAI_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["OPENAI_API_KEY"], message: "required when AI_PROVIDER=openai" });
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

/** Public base URL. Falls back to the URL Render assigns when APP_URL is not set. */
export function appUrl(): string {
  return process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000";
}

export function resetEnvCache() {
  cached = null;
}
