import { NextResponse } from "next/server";
import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { integrationUpdateSchema, markIntegrationVerified, upsertIntegration } from "@/features/integrations/service";

export const PATCH = api<{ provider: string }>(async ({ actor, params, req }) => {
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
  ok: z.boolean(),
  error: z.string().max(500).optional(),
});

/** Admin records a verification attempt (live provider checks are provider-specific). */
export const POST = api<{ provider: string }>(async ({ actor, params, req }) => {
  const input = await parseJson(req, verifySchema);
  const row = await markIntegrationVerified(actor, params.provider, input.ok, input.error);
  return NextResponse.json({ status: row.status, lastError: row.lastError, lastVerifiedAt: row.lastVerifiedAt });
});
