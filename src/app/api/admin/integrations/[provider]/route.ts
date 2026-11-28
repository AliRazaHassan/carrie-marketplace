import { NextResponse } from "next/server";
import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth/actor";
import { appUrl } from "@/lib/env";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  integrationUpdateSchema,
  markIntegrationVerified,
  upsertIntegration,
  verifyIntegrationConnection,
} from "@/features/integrations/service";

export const PATCH = api<{ provider: string }>(async ({ actor, params, req }) => {
  const admin = requireAdmin(actor);
  if (req.headers.get("origin") !== new URL(appUrl()).origin) throw new AppError("FORBIDDEN", "Same-origin request required");
  await enforceRateLimit(`integrations:${admin.userId}`, 30, 600);
  const input = await parseJson(req, integrationUpdateSchema);
  const row = await upsertIntegration(actor, params.provider, input);
  return NextResponse.json({
    integration: {
      provider: row.provider,
      enabled: row.enabled,
      status: row.status,
      hasSecrets: Boolean(row.secretCiphertext),
      lastVerifiedAt: row.lastVerifiedAt,
      lastError: row.lastError,
    },
  });
});

const verifySchema = z.object({
  /** When omitted, runs the automated provider probe. Manual override remains for staging. */
  ok: z.boolean().optional(),
  error: z.string().max(500).optional(),
  mode: z.enum(["auto", "manual"]).optional(),
});

export const POST = api<{ provider: string }>(async ({ actor, params, req }) => {
  const admin = requireAdmin(actor);
  if (req.headers.get("origin") !== new URL(appUrl()).origin) throw new AppError("FORBIDDEN", "Same-origin request required");
  await enforceRateLimit(`integrations:${admin.userId}`, 30, 600);
  const input = await parseJson(req, verifySchema);
  if (input.mode === "manual" && typeof input.ok === "boolean") {
    if (["stripe", "stripe_connect", "ai", "email"].includes(params.provider)) throw new AppError("VALIDATION_FAILED", "Use Test connection for payment, email and OpenAI providers");
    const row = await markIntegrationVerified(actor, params.provider, input.ok, input.error);
    return NextResponse.json({ status: row.status, lastError: row.lastError, lastVerifiedAt: row.lastVerifiedAt, detail: null });
  }
  const result = await verifyIntegrationConnection(actor, params.provider);
  return NextResponse.json(result);
});

