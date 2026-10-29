import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { retryPayment } from "@/features/checkout/service";
import { customerCancelPendingOrder } from "@/features/orders/service";
import { refundRequestSchema, requestRefund } from "@/features/refunds/service";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("retry_payment") }),
  z.object({ action: z.literal("cancel_unpaid") }),
  z.object({ action: z.literal("request_refund") }).merge(refundRequestSchema),
]);

export const POST = api<{ number: string }>(async ({ req, actor, params }) => {
  const body = await parseJson(req, schema);
  if (body.action === "retry_payment") return { checkoutUrl: (await retryPayment(actor, params.number)).checkoutUrl };
  if (body.action === "cancel_unpaid") {
    await customerCancelPendingOrder(actor, params.number);
    return { ok: true };
  }
  const refund = await requestRefund(actor, params.number, body);
  return { refund: { id: refund.id, amountCents: refund.amountCents, status: refund.status } };
});
