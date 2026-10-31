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
