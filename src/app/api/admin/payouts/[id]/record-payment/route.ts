import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { actOnPayout } from "@/features/payouts/service";

/** Records a payout the admin made outside the platform. Does not transfer money. */
export const POST = api<{ id: string }>(async ({ req, actor, params }) => {
  const body = await parseJson(req, z.object({ method: z.enum(["BANK_TRANSFER", "PAYPAL", "CHECK", "OTHER"]), reference: z.string(), note: z.string().optional() }));
  return { payout: await actOnPayout(actor, params.id, { action: "record_payment", ...body }) };
});
