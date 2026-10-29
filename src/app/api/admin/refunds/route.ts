import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { createAdminRefund, refundRequestSchema } from "@/features/refunds/service";

export const POST = api(async ({ req, actor }) => {
  const body = await parseJson(req, refundRequestSchema.extend({ restock: z.boolean() }));
  return { refund: await createAdminRefund(actor, body) };
});
