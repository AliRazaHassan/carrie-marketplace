import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { changeVendorStatus, setVendorCommissionOverride, vendorStatusChangeSchema } from "@/features/vendors/service";
import { adminCreatePayout } from "@/features/payouts/service";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }).merge(vendorStatusChangeSchema),
  z.object({ action: z.literal("commission"), rateBps: z.number().int().min(0).max(10_000).nullable(), note: z.string().trim().max(200).optional() }),
  z.object({ action: z.literal("create_payout"), amountCents: z.number().int().positive(), note: z.string().trim().max(500).optional() }),
]);

export const PATCH = api<{ id: string }>(async ({ req, actor, params, ip }) => {
  const body = await parseJson(req, schema);
  if (body.action === "status") return changeVendorStatus(actor, params.id, body, ip);
  if (body.action === "commission") {
    await setVendorCommissionOverride(actor, params.id, body.rateBps, body.note);
    return { ok: true };
  }
  return { payout: await adminCreatePayout(actor, params.id, body) };
});
