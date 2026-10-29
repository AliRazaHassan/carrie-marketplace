import { api, parseJson } from "@/lib/http";
import { fulfillmentSchema, updateFulfillment } from "@/features/orders/service";

export const PATCH = api<{ id: string }>(async ({ req, actor, params }) => {
  const vo = await updateFulfillment(actor, params.id, await parseJson(req, fulfillmentSchema));
  return { vendorOrder: { id: vo.id, status: vo.status } };
});
