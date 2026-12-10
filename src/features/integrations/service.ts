import { z } from "zod";
import type { IntegrationStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { AppError, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { encryptSecret, decryptSecret } from "@/lib/secrets";
import { appUrl } from "@/features/notifications/service";
import { matchingPublishableKey } from "@/lib/payments";

export const INTEGRATION_PROVIDERS = [
  {
    id: "google_oauth",
    name: "Google Sign-In",
    description: "Continue with Google for customers",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    description: "Order and support notifications via Meta",
  },
  { id: "stripe", name: "Stripe", description: "Card payments and refunds" },
  {
    id: "stripe_connect",
    name: "Stripe vendor payouts",
    description:
      "Vendor onboarding, automatic cleared-share transfers and bank payout tracking",
  },
  {
    id: "email",
    name: "Transactional email",
    description: "Resend or SMTP delivery",
  },
  {
    id: "ai",
    name: "AI provider",
    description: "Optional LLM for shopping assistant",
  },
  {
    id: "storage",
    name: "File storage",
    description: "Durable database-backed uploads and private attachments",
  },
  { id: "analytics", name: "Analytics", description: "GA4 measurement ID" },
  { id: "meta_pixel", name: "Meta Pixel", description: "Ads conversion pixel" },
] as const;

export type IntegrationProviderId =
  (typeof INTEGRATION_PROVIDERS)[number]["id"];

type SecretMap = Record<string, string>;

export async function listIntegrations(actor: Actor | null) {
  requireAdmin(actor);
  const rows = await db.integrationSetting.findMany();
  const byId = new Map(rows.map((r) => [r.provider, r]));
  return INTEGRATION_PROVIDERS.map((p) => {
    const row = byId.get(p.id);
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      enabled:
        row?.publicConfig &&
        (row.publicConfig as Record<string, unknown>).managed === true
          ? row.enabled
          : environmentEnabled(p.id) || row?.enabled || false,
      status: (row?.status ?? "NOT_CONFIGURED") as IntegrationStatus,
      publicConfig: {
        ...environmentDefaults(p.id),
        ...((row?.publicConfig ?? {}) as Record<string, unknown>),
      },
      hasEnvironmentCredentials: environmentCredentials(p.id),
      hasSecrets: Boolean(row?.secretCiphertext),
      lastVerifiedAt: row?.lastVerifiedAt ?? null,
      lastError: row?.lastError ?? null,
      callbackUrl:
        p.id === "google_oauth"
          ? appUrl("/api/auth/google/callback")
          : p.id === "whatsapp"
            ? appUrl("/api/webhooks/whatsapp")
            : p.id === "stripe"
              ? appUrl("/api/webhooks/payment")
              : p.id === "stripe_connect"
                ? appUrl("/api/webhooks/stripe-connect")
                : null,
    };
  });
}

function environmentEnabled(provider: string) {
  if (provider === "stripe") return process.env.PAYMENT_PROVIDER === "stripe";
  if (provider === "stripe_connect")
    return process.env.STRIPE_CONNECT_ENABLED === "true";
  if (provider === "ai")
    return process.env.AI_PROVIDER === "openai" && !!process.env.OPENAI_API_KEY;
  if (provider === "email")
    return ["smtp", "resend"].includes(process.env.EMAIL_PROVIDER || "");
  return false;
}
function environmentCredentials(provider: string) {
  return provider === "stripe" || provider === "stripe_connect"
    ? !!process.env.STRIPE_SECRET_KEY
    : provider === "ai"
      ? !!process.env.OPENAI_API_KEY
      : provider === "email"
        ? !!(process.env.SMTP_PASS || process.env.RESEND_API_KEY)
        : false;
}
function environmentDefaults(provider: string): Record<string, unknown> {
  if (provider === "stripe_connect")
    return {
      autoTransfers: process.env.STRIPE_CONNECT_AUTO_TRANSFERS === "true",
    };
  if (provider === "ai")
    return {
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      baseUrl: "https://api.openai.com/v1",
    };
  if (provider === "email")
    return {
      provider: process.env.EMAIL_PROVIDER === "smtp" ? "smtp" : "resend",
      fromEmail:
        process.env.EMAIL_FROM?.match(/<([^>]+)>/)?.[1] ||
        process.env.EMAIL_FROM ||
        process.env.SMTP_USER ||
        "",
      fromName: "Abundance Exchange",
      smtpHost: process.env.SMTP_HOST || "",
      smtpPort: process.env.SMTP_PORT || "465",
      smtpSecure: process.env.SMTP_SECURE !== "false",
      smtpUser: process.env.SMTP_USER || "",
      autoSend: true,
    };
  return {};
}

const optionalText = z.string().trim().max(500).optional();
const managedSchemas: Record<string, z.ZodType> = {
  stripe: z.object({ publishableKey: optionalText }).strict(),
  stripe_connect: z.object({ autoTransfers: z.boolean().optional() }).strict(),
  ai: z
    .object({
      model: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/)
        .optional(),
      baseUrl: z.literal("https://api.openai.com/v1").optional(),
    })
    .strict(),
  email: z
    .object({
      provider: z.enum(["smtp", "resend"]).optional(),
      fromEmail: z.union([z.email(), z.literal("")]).optional(),
      fromName: z
        .string()
        .max(80)
        .regex(/^[^\r\n<>]*$/)
        .optional(),
      smtpHost: z
        .string()
        .max(253)
        .regex(/^[a-zA-Z0-9.-]*$/)
        .optional(),
      smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
      smtpSecure: z.boolean().optional(),
      smtpUser: z.union([z.email(), z.literal("")]).optional(),
      autoSend: z.boolean().optional(),
    })
    .strict(),
};
const secretNames: Record<string, string[]> = {
  stripe: ["secretKey", "webhookSecret"],
  stripe_connect: ["webhookSecret"],
  ai: ["apiKey"],
  email: ["apiKey", "smtpPass"],
};

export async function getIntegration(provider: string) {
  return db.integrationSetting.findUnique({ where: { provider } });
}

export async function getIntegrationSecrets(
  provider: string,
): Promise<SecretMap> {
  const row = await getIntegration(provider);
  if (!row?.secretCiphertext || !row.secretNonce) return {};
  try {
    return JSON.parse(
      decryptSecret(row.secretCiphertext, row.secretNonce),
    ) as SecretMap;
  } catch {
    return {};
  }
}

export const integrationUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  publicConfig: z
    .record(
      z.string(),
      z.union([z.string(), z.number(), z.boolean(), z.null()]),
    )
    .optional(),
  secrets: z.record(z.string(), z.string()).optional(),
  clearSecrets: z.boolean().optional(),
});

function deriveStatus(
  hasSecrets: boolean,
  enabled: boolean,
  prior: IntegrationStatus,
): IntegrationStatus {
  if (!hasSecrets) return "NOT_CONFIGURED";
  if (!enabled) return "DISABLED";
  if (
    prior === "CONNECTED" ||
    prior === "VERIFICATION_FAILED" ||
    prior === "DEGRADED"
  )
    return prior;
  return "CONFIGURED";
}

export async function upsertIntegration(
  actor: Actor | null,
  provider: string,
  input: z.infer<typeof integrationUpdateSchema>,
) {
  const admin = requireAdmin(actor);
  if (!INTEGRATION_PROVIDERS.some((p) => p.id === provider))
    throw notFound("Integration");
  const data = integrationUpdateSchema.parse(input);
  const existing = await getIntegration(provider);
  if (managedSchemas[provider]) {
    const prior = {
      ...environmentDefaults(provider),
      ...((existing?.publicConfig ?? {}) as Record<string, unknown>),
    };
    delete prior.managed;
    data.publicConfig = {
      ...(managedSchemas[provider].parse(data.publicConfig ?? prior) as Record<
        string,
        string | number | boolean
      >),
      managed: true,
    };
    if (data.secrets) {
      for (const [key, value] of Object.entries(data.secrets)) {
        if (!secretNames[provider].includes(key) || value.length > 2048)
          throw new AppError(
            "VALIDATION_FAILED",
            "Unexpected integration credential field",
          );
        if (
          provider === "stripe" &&
          key === "secretKey" &&
          /^(sk|rk)_live_/.test(value) &&
          process.env.STRIPE_CONNECT_ALLOW_LIVE !== "true"
        )
          throw new AppError(
            "VALIDATION_FAILED",
            "This deployment is sandbox only. Enter a Stripe test key.",
          );
      }
    }
  }
  let secretCiphertext = existing?.secretCiphertext ?? null;
  let secretNonce = existing?.secretNonce ?? null;
  let secrets: SecretMap = existing
    ? await getIntegrationSecrets(provider)
    : {};

  if (data.clearSecrets) {
    secretCiphertext = null;
    secretNonce = null;
    secrets = {};
  } else if (data.secrets) {
    secrets = { ...secrets };
    for (const [k, v] of Object.entries(data.secrets)) {
      if (v.trim()) secrets[k] = v.trim();
    }
    const enc = encryptSecret(JSON.stringify(secrets));
    secretCiphertext = enc.ciphertext;
    secretNonce = enc.nonce;
  }

  const hasSecrets = Boolean(secretCiphertext);
  const enabled = data.enabled ?? existing?.enabled ?? false;
  const changed =
    Boolean(data.clearSecrets) ||
    Boolean(
      data.secrets && Object.values(data.secrets).some((v) => v.trim()),
    ) ||
    (data.publicConfig !== undefined &&
      JSON.stringify(data.publicConfig) !==
        JSON.stringify(existing?.publicConfig));
  const status = changed
    ? enabled
      ? "CONFIGURED"
      : "DISABLED"
    : deriveStatus(
        hasSecrets || environmentCredentials(provider),
        enabled,
        existing?.status ?? "NOT_CONFIGURED",
      );

  const row = await db.integrationSetting.upsert({
    where: { provider },
    create: {
      provider,
      enabled,
      status,
      publicConfig: (data.publicConfig ?? {}) as Prisma.InputJsonValue,
      secretCiphertext,
      secretNonce,
      updatedById: admin.userId,
    },
    update: {
      enabled,
      status,
      publicConfig:
        data.publicConfig !== undefined
          ? (data.publicConfig as Prisma.InputJsonValue)
          : undefined,
      secretCiphertext,
      secretNonce,
      updatedById: admin.userId,
      lastError: status === "NOT_CONFIGURED" ? null : undefined,
    },
  });
  await audit(db, admin, "integration.upsert", "IntegrationSetting", row.id, {
    provider,
    enabled,
    status,
    secretsUpdated: Boolean(data.secrets),
  });
  return row;
}

/** Marks verification result. Never exposes secrets. */
export async function markIntegrationVerified(
  actor: Actor | null,
  provider: string,
  ok: boolean,
  error?: string,
) {
  const admin = requireAdmin(actor);
  const row = await getIntegration(provider);
  if (!row) throw notFound("Integration");
  const updated = await db.integrationSetting.update({
    where: { provider },
    data: {
      status: ok ? "CONNECTED" : "VERIFICATION_FAILED",
      lastVerifiedAt: ok ? new Date() : row.lastVerifiedAt,
      lastError: ok ? null : (error ?? "Verification failed").slice(0, 500),
      enabled: ok ? row.enabled : false,
      updatedById: admin.userId,
    },
  });
  await audit(
    db,
    admin,
    "integration.verify",
    "IntegrationSetting",
    updated.id,
    { provider, ok },
  );
  return updated;
}

type VerifyResult = { ok: boolean; error?: string; detail?: string };

async function probeGoogle(
  publicConfig: Record<string, unknown>,
  secrets: SecretMap,
): Promise<VerifyResult> {
  const clientId = String(
    publicConfig.clientId ?? secrets.clientId ?? "",
  ).trim();
  const clientSecret = (secrets.clientSecret ?? "").trim();
  if (!clientId || !clientSecret)
    return { ok: false, error: "Client ID and Client Secret are required" };
  if (
    !clientId.includes(".apps.googleusercontent.com") &&
    !/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(clientId)
  ) {
    return {
      ok: false,
      error: "Client ID does not look like a Google OAuth client ID",
    };
  }
  // Exchange with deliberately invalid code — invalid_client means bad credentials; invalid_grant means client is recognized.
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: "carrie-marketplace-connection-test",
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: appUrl("/api/auth/google/callback"),
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      error_description?: string;
    };
    if (body.error === "invalid_client")
      return {
        ok: false,
        error:
          body.error_description || "Google rejected the client credentials",
      };
    if (
      body.error === "invalid_grant" ||
      body.error === "redirect_uri_mismatch" ||
      res.status === 400
    ) {
      return {
        ok: true,
        detail:
          "Google accepted the client credentials (test code rejected as expected)",
      };
    }
    if (!res.ok)
      return {
        ok: false,
        error:
          body.error_description ||
          body.error ||
          `Google token endpoint returned ${res.status}`,
      };
    return { ok: true, detail: "Google OAuth credentials accepted" };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Could not reach Google OAuth",
    };
  }
}

async function probeStripe(
  publicConfig: Record<string, unknown>,
  secrets: SecretMap,
): Promise<VerifyResult> {
  const secretKey = (
    secrets.secretKey ||
    process.env.STRIPE_SECRET_KEY ||
    ""
  ).trim();
  if (!secretKey) return { ok: false, error: "Stripe secret key is required" };
  if (!/^(sk|rk)_(test|live)_/.test(secretKey)) {
    return {
      ok: false,
      error: "Enter a Stripe secret or restricted API key (sk_ or rk_)",
    };
  }
  try {
    const Stripe = (await import("stripe")).default;
    const stripe = new Stripe(secretKey, {
      maxNetworkRetries: 1,
      timeout: 12_000,
    });
    await stripe.balance.retrieve();
    const pub = String(publicConfig.publishableKey ?? "").trim();
    if (pub && !matchingPublishableKey(pub, secretKey))
      return { ok: false, error: "Use a publishable key (pk_live_ or pk_test_) matching the secret key mode." };
    return {
      ok: true,
      detail: /^(sk|rk)_test_/.test(secretKey)
        ? "Stripe test mode balance reachable"
        : "Stripe live mode balance reachable",
    };
  } catch {
    return {
      ok: false,
      error:
        "Stripe verification failed. Check the test key and account access.",
    };
  }
}

async function probeEmail(
  publicConfig: Record<string, unknown>,
  secrets: SecretMap,
): Promise<VerifyResult> {
  if (
    publicConfig.provider === "smtp" ||
    (!publicConfig.provider && process.env.EMAIL_PROVIDER === "smtp")
  ) {
    const { SmtpProvider } = await import("@/lib/email/smtp");
    const smtp = new SmtpProvider({
      SMTP_HOST: String(publicConfig.smtpHost || process.env.SMTP_HOST || ""),
      SMTP_PORT: String(
        publicConfig.smtpPort || process.env.SMTP_PORT || "465",
      ),
      SMTP_SECURE: String(
        publicConfig.smtpSecure ?? process.env.SMTP_SECURE ?? "true",
      ),
      SMTP_USER: String(publicConfig.smtpUser || process.env.SMTP_USER || ""),
      SMTP_PASS: secrets.smtpPass || process.env.SMTP_PASS,
      EMAIL_FROM: String(publicConfig.fromEmail || process.env.SMTP_USER || ""),
    });
    if (!smtp.configured)
      return {
        ok: false,
        error: "SMTP host, port, TLS, username and password are required",
      };
    try {
      await smtp.verify();
      return {
        ok: true,
        detail: "SMTP authentication and TLS verified (no message sent)",
      };
    } catch {
      return {
        ok: false,
        error: "SMTP verification failed. Check credentials and server access.",
      };
    }
  }
  const key = secrets.apiKey || process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Resend API key is required" };
  try {
    const res = await fetch("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(12000),
    });
    return res.ok
      ? { ok: true, detail: "Resend credentials verified" }
      : { ok: false, error: "Resend rejected the credentials" };
  } catch {
    return { ok: false, error: "Email provider verification failed" };
  }
}

async function probeConnect(secrets: SecretMap): Promise<VerifyResult> {
  const stripeSecrets = await getIntegrationSecrets("stripe");
  const key = stripeSecrets.secretKey || process.env.STRIPE_SECRET_KEY;
  if (!key)
    return {
      ok: false,
      error: "Save the Stripe test secret key in the Stripe card first",
    };
  if (
    /^(sk|rk)_live_/.test(key) &&
    process.env.STRIPE_CONNECT_ALLOW_LIVE !== "true"
  )
    return { ok: false, error: "This deployment is sandbox only" };
  try {
    const Stripe = (await import("stripe")).default;
    const sdk = new Stripe(key, { timeout: 12000, maxNetworkRetries: 1 });
    await sdk.accounts.list({ limit: 1 });
    if (!(secrets.webhookSecret || process.env.STRIPE_CONNECT_WEBHOOK_SECRET))
      return {
        ok: false,
        error:
          "Connect API is reachable. Add the connected-account webhook signing secret to complete verification.",
      };
    return {
      ok: true,
      detail:
        "Stripe Connect API reachable; webhook secret present. Verify delivery in the Stripe dashboard.",
    };
  } catch {
    return {
      ok: false,
      error:
        "Stripe Connect is unavailable. Complete Connect setup in the matching Stripe sandbox dashboard.",
    };
  }
}

async function probeWhatsapp(
  publicConfig: Record<string, unknown>,
  secrets: SecretMap,
): Promise<VerifyResult> {
  const phoneNumberId = String(publicConfig.phoneNumberId ?? "").trim();
  const token = (secrets.accessToken ?? "").trim();
  const verifyToken = (secrets.webhookVerifyToken ?? "").trim();
  if (!phoneNumberId || !token || !verifyToken) {
    return {
      ok: false,
      error:
        "Phone Number ID, access token, and webhook verify token are required",
    };
  }
  try {
    const res = await fetch(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (res.status === 401 || res.status === 403)
      return { ok: false, error: "Meta rejected the WhatsApp access token" };
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      return {
        ok: false,
        error: body.error?.message || `Meta Graph returned HTTP ${res.status}`,
      };
    }
    return { ok: true, detail: "WhatsApp phone number ID reachable" };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Could not reach Meta Graph API",
    };
  }
}

async function probeAi(
  publicConfig: Record<string, unknown>,
  secrets: SecretMap,
): Promise<VerifyResult> {
  const apiKey = (secrets.apiKey || process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) return { ok: false, error: "AI API key is required" };
  const baseUrl = "https://api.openai.com/v1";
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: publicConfig.model || process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.3,
        messages: [{ role: "user", content: "Call get_connection_status." }],
        max_completion_tokens: 64,
        tools: [
          {
            type: "function",
            function: {
              name: "get_connection_status",
              description: "Verify the integration",
              parameters: { type: "object", properties: {}, required: [] },
            },
          },
        ],
        tool_choice: "required",
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403)
      return { ok: false, error: "AI provider rejected the API key" };
    if (!res.ok)
      return { ok: false, error: `AI provider returned HTTP ${res.status}` };
    const body = await res.json().catch(() => null);
    if (
      body?.choices?.[0]?.message?.tool_calls?.[0]?.function?.name !==
      "get_connection_status"
    )
      return {
        ok: false,
        error: "The model did not complete the required tool-calling test",
      };
    return { ok: true, detail: "OpenAI model and tool calling verified" };
  } catch {
    return {
      ok: false,
      error:
        "Could not verify OpenAI. Check the API key, model access and billing.",
    };
  }
}

async function probeStorage(): Promise<VerifyResult> {
  try {
    await db.storedFile.count();
    return {
      ok: true,
      detail:
        "Database-backed upload storage is available. New files persist across app deployments; bucket keys are not required.",
    };
  } catch {
    return {
      ok: false,
      error:
        "Durable upload storage is unavailable. Check the database migration and connection.",
    };
  }
}

function probeAnalytics(publicConfig: Record<string, unknown>): VerifyResult {
  const id = String(publicConfig.measurementId ?? "").trim();
  if (!id.startsWith("G-"))
    return { ok: false, error: "GA4 measurement ID must start with G-" };
  return { ok: true, detail: "Measurement ID format valid" };
}

function probeMetaPixel(publicConfig: Record<string, unknown>): VerifyResult {
  const id = String(publicConfig.pixelId ?? "").trim();
  if (!/^\d{5,20}$/.test(id))
    return { ok: false, error: "Meta Pixel ID must be numeric" };
  return { ok: true, detail: "Pixel ID format valid" };
}

/** Runs a provider-specific connection test. Never returns secrets. */
export async function verifyIntegrationConnection(
  actor: Actor | null,
  provider: string,
) {
  requireAdmin(actor);
  if (!INTEGRATION_PROVIDERS.some((p) => p.id === provider))
    throw notFound("Integration");
  const row = await getIntegration(provider);
  if (!row)
    throw new AppError(
      "VALIDATION_FAILED",
      "Save credentials before verifying",
    );
  const secrets = await getIntegrationSecrets(provider);
  const publicConfig = (row.publicConfig ?? {}) as Record<string, unknown>;

  let result: VerifyResult;
  switch (provider) {
    case "google_oauth":
      result = await probeGoogle(publicConfig, secrets);
      break;
    case "stripe":
      result = await probeStripe(publicConfig, secrets);
      break;
    case "stripe_connect":
      result = await probeConnect(secrets);
      break;
    case "email":
      result = await probeEmail(publicConfig, secrets);
      break;
    case "whatsapp":
      result = await probeWhatsapp(publicConfig, secrets);
      break;
    case "ai":
      result = await probeAi(publicConfig, secrets);
      break;
    case "storage":
      result = await probeStorage();
      break;
    case "analytics":
      result = probeAnalytics(publicConfig);
      break;
    case "meta_pixel":
      result = probeMetaPixel(publicConfig);
      break;
    default:
      result = { ok: false, error: "No automated test for this provider yet" };
  }

  const updated = await markIntegrationVerified(
    actor,
    provider,
    result.ok,
    result.error,
  );
  return {
    status: updated.status,
    lastError: updated.lastError,
    lastVerifiedAt: updated.lastVerifiedAt,
    detail: result.detail ?? null,
  };
}

export async function assertGoogleOAuthReady() {
  const row = await getIntegration("google_oauth");
  if (!row?.enabled || row.status !== "CONNECTED") {
    throw new AppError(
      "INTEGRATION_UNAVAILABLE",
      "Google Sign-In is not configured",
    );
  }
  const secrets = await getIntegrationSecrets("google_oauth");
  const clientId = String(
    (row.publicConfig as Record<string, unknown>).clientId ??
      secrets.clientId ??
      "",
  );
  const clientSecret = secrets.clientSecret ?? "";
  if (!clientId || !clientSecret)
    throw new AppError(
      "INTEGRATION_UNAVAILABLE",
      "Google Sign-In is not configured",
    );
  return {
    clientId,
    clientSecret,
    redirectUri: appUrl("/api/auth/google/callback"),
  };
}
