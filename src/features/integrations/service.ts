import { z } from "zod";
import type { IntegrationStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireAdmin } from "@/lib/auth/actor";
import { AppError, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { encryptSecret, decryptSecret } from "@/lib/secrets";
import { appUrl } from "@/features/notifications/service";

export const INTEGRATION_PROVIDERS = [
  { id: "google_oauth", name: "Google Sign-In", description: "Continue with Google for customers" },
  { id: "whatsapp", name: "WhatsApp Business", description: "Order and support notifications via Meta" },
  { id: "stripe", name: "Stripe", description: "Card payments and refunds" },
  { id: "email", name: "Transactional email", description: "Resend or SMTP delivery" },
  { id: "ai", name: "AI provider", description: "Optional LLM for shopping assistant" },
  { id: "storage", name: "File storage", description: "Persistent object storage for uploads" },
  { id: "analytics", name: "Analytics", description: "GA4 measurement ID" },
  { id: "meta_pixel", name: "Meta Pixel", description: "Ads conversion pixel" },
] as const;

export type IntegrationProviderId = (typeof INTEGRATION_PROVIDERS)[number]["id"];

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
      enabled: row?.enabled ?? false,
      status: (row?.status ?? "NOT_CONFIGURED") as IntegrationStatus,
      publicConfig: (row?.publicConfig ?? {}) as Record<string, unknown>,
      hasSecrets: Boolean(row?.secretCiphertext),
      lastVerifiedAt: row?.lastVerifiedAt ?? null,
      lastError: row?.lastError ?? null,
      callbackUrl: p.id === "google_oauth" ? appUrl("/api/auth/google/callback") : p.id === "whatsapp" ? appUrl("/api/webhooks/whatsapp") : null,
    };
  });
}

export async function getIntegration(provider: string) {
  return db.integrationSetting.findUnique({ where: { provider } });
}

export async function getIntegrationSecrets(provider: string): Promise<SecretMap> {
  const row = await getIntegration(provider);
  if (!row?.secretCiphertext || !row.secretNonce) return {};
  try {
    return JSON.parse(decryptSecret(row.secretCiphertext, row.secretNonce)) as SecretMap;
  } catch {
    return {};
  }
}

export const integrationUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  publicConfig: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  secrets: z.record(z.string(), z.string()).optional(),
  clearSecrets: z.boolean().optional(),
});

function deriveStatus(hasSecrets: boolean, enabled: boolean, prior: IntegrationStatus): IntegrationStatus {
  if (!hasSecrets) return "NOT_CONFIGURED";
  if (!enabled) return "DISABLED";
  if (prior === "CONNECTED" || prior === "VERIFICATION_FAILED" || prior === "DEGRADED") return prior;
  return "CONFIGURED";
}

export async function upsertIntegration(actor: Actor | null, provider: string, input: z.infer<typeof integrationUpdateSchema>) {
  const admin = requireAdmin(actor);
  if (!INTEGRATION_PROVIDERS.some((p) => p.id === provider)) throw notFound("Integration");
  const data = integrationUpdateSchema.parse(input);
  const existing = await getIntegration(provider);
  let secretCiphertext = existing?.secretCiphertext ?? null;
  let secretNonce = existing?.secretNonce ?? null;
  let secrets: SecretMap = existing ? await getIntegrationSecrets(provider) : {};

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
  const status = deriveStatus(hasSecrets, enabled, existing?.status ?? "NOT_CONFIGURED");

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
      publicConfig: data.publicConfig !== undefined ? (data.publicConfig as Prisma.InputJsonValue) : undefined,
      secretCiphertext,
      secretNonce,
      updatedById: admin.userId,
      lastError: status === "NOT_CONFIGURED" ? null : undefined,
    },
  });
  await audit(db, admin, "integration.upsert", "IntegrationSetting", row.id, { provider, enabled, status, secretsUpdated: Boolean(data.secrets) });
  return row;
}

/** Marks verification result. Never exposes secrets. */
export async function markIntegrationVerified(actor: Actor | null, provider: string, ok: boolean, error?: string) {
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
  await audit(db, admin, "integration.verify", "IntegrationSetting", updated.id, { provider, ok });
  return updated;
}

type VerifyResult = { ok: boolean; error?: string; detail?: string };

async function probeGoogle(publicConfig: Record<string, unknown>, secrets: SecretMap): Promise<VerifyResult> {
  const clientId = String(publicConfig.clientId ?? secrets.clientId ?? "").trim();
  const clientSecret = (secrets.clientSecret ?? "").trim();
  if (!clientId || !clientSecret) return { ok: false, error: "Client ID and Client Secret are required" };
  if (!clientId.includes(".apps.googleusercontent.com") && !/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
    return { ok: false, error: "Client ID does not look like a Google OAuth client ID" };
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
    const body = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
    if (body.error === "invalid_client") return { ok: false, error: body.error_description || "Google rejected the client credentials" };
    if (body.error === "invalid_grant" || body.error === "redirect_uri_mismatch" || res.status === 400) {
      return { ok: true, detail: "Google accepted the client credentials (test code rejected as expected)" };
    }
    if (!res.ok) return { ok: false, error: body.error_description || body.error || `Google token endpoint returned ${res.status}` };
    return { ok: true, detail: "Google OAuth credentials accepted" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not reach Google OAuth" };
  }
}

async function probeStripe(publicConfig: Record<string, unknown>, secrets: SecretMap): Promise<VerifyResult> {
  const secretKey = (secrets.secretKey || process.env.STRIPE_SECRET_KEY || "").trim();
  if (!secretKey) return { ok: false, error: "Stripe secret key is required" };
  if (!secretKey.startsWith("sk_test_") && !secretKey.startsWith("sk_live_")) {
    return { ok: false, error: "Secret key must start with sk_test_ or sk_live_" };
  }
  try {
    const Stripe = (await import("stripe")).default;
    const stripe = new Stripe(secretKey, { maxNetworkRetries: 1, timeout: 12_000 });
    await stripe.balance.retrieve();
    const pub = String(publicConfig.publishableKey ?? "").trim();
    if (pub && !pub.startsWith("pk_")) return { ok: false, error: "Publishable key must start with pk_" };
    return { ok: true, detail: secretKey.startsWith("sk_test_") ? "Stripe test mode balance reachable" : "Stripe live mode balance reachable" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Stripe verification failed" };
  }
}

async function probeEmail(publicConfig: Record<string, unknown>, secrets: SecretMap): Promise<VerifyResult> {
  const apiKey = (secrets.apiKey || process.env.RESEND_API_KEY || "").trim();
  const fromEmail = String(publicConfig.fromEmail ?? "").trim();
  if (!apiKey) return { ok: false, error: "Email API key is required" };
  if (!fromEmail || !fromEmail.includes("@")) return { ok: false, error: "A valid fromEmail is required in public config" };
  try {
    const res = await fetch("https://api.resend.com/domains", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, error: "Resend rejected the API key" };
    if (!res.ok) return { ok: false, error: `Resend returned HTTP ${res.status}` };
    return { ok: true, detail: "Resend API key accepted" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not reach Resend" };
  }
}

async function probeWhatsapp(publicConfig: Record<string, unknown>, secrets: SecretMap): Promise<VerifyResult> {
  const phoneNumberId = String(publicConfig.phoneNumberId ?? "").trim();
  const token = (secrets.accessToken ?? "").trim();
  const verifyToken = (secrets.webhookVerifyToken ?? "").trim();
  if (!phoneNumberId || !token || !verifyToken) {
    return { ok: false, error: "Phone Number ID, access token, and webhook verify token are required" };
  }
  try {
    const res = await fetch(`https://graph.facebook.com/v19.0/${encodeURIComponent(phoneNumberId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, error: "Meta rejected the WhatsApp access token" };
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      return { ok: false, error: body.error?.message || `Meta Graph returned HTTP ${res.status}` };
    }
    return { ok: true, detail: "WhatsApp phone number ID reachable" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not reach Meta Graph API" };
  }
}

async function probeAi(publicConfig: Record<string, unknown>, secrets: SecretMap): Promise<VerifyResult> {
  const apiKey = (secrets.apiKey || process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey) return { ok: false, error: "AI API key is required" };
  const baseUrl = String(publicConfig.baseUrl ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, "");
  try {
    const res = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, error: "AI provider rejected the API key" };
    if (!res.ok) return { ok: false, error: `AI provider returned HTTP ${res.status}` };
    return { ok: true, detail: "AI provider API key accepted" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not reach AI provider" };
  }
}

function probeStorage(publicConfig: Record<string, unknown>, secrets: SecretMap): VerifyResult {
  const bucket = String(publicConfig.bucket ?? "").trim();
  const accessKeyId = (secrets.accessKeyId ?? "").trim();
  const secretAccessKey = (secrets.secretAccessKey ?? "").trim();
  if (!bucket || !accessKeyId || !secretAccessKey) {
    return {
      ok: false,
      error: "Object storage is not fully configured — chat attachments currently use local disk (ephemeral on Render). Set bucket + keys, then re-verify.",
    };
  }
  return { ok: true, detail: "Storage credentials present (live bucket probe requires a deployed S3/R2 driver)" };
}

function probeAnalytics(publicConfig: Record<string, unknown>): VerifyResult {
  const id = String(publicConfig.measurementId ?? "").trim();
  if (!id.startsWith("G-")) return { ok: false, error: "GA4 measurement ID must start with G-" };
  return { ok: true, detail: "Measurement ID format valid" };
}

function probeMetaPixel(publicConfig: Record<string, unknown>): VerifyResult {
  const id = String(publicConfig.pixelId ?? "").trim();
  if (!/^\d{5,20}$/.test(id)) return { ok: false, error: "Meta Pixel ID must be numeric" };
  return { ok: true, detail: "Pixel ID format valid" };
}

/** Runs a provider-specific connection test. Never returns secrets. */
export async function verifyIntegrationConnection(actor: Actor | null, provider: string) {
  requireAdmin(actor);
  if (!INTEGRATION_PROVIDERS.some((p) => p.id === provider)) throw notFound("Integration");
  const row = await getIntegration(provider);
  if (!row) throw new AppError("VALIDATION_FAILED", "Save credentials before verifying");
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
      result = probeStorage(publicConfig, secrets);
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

  const updated = await markIntegrationVerified(actor, provider, result.ok, result.error);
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
    throw new AppError("INTEGRATION_UNAVAILABLE", "Google Sign-In is not configured");
  }
  const secrets = await getIntegrationSecrets("google_oauth");
  const clientId = String((row.publicConfig as Record<string, unknown>).clientId ?? secrets.clientId ?? "");
  const clientSecret = secrets.clientSecret ?? "";
  if (!clientId || !clientSecret) throw new AppError("INTEGRATION_UNAVAILABLE", "Google Sign-In is not configured");
  return { clientId, clientSecret, redirectUri: appUrl("/api/auth/google/callback") };
}
