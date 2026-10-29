import { api, parseJson } from "@/lib/http";
import { decideRefund, refundDecisionSchema } from "@/features/refunds/service";

export const POST = api<{ id: string }>(async ({ req, actor, params }) => {
  const r = await decideRefund(actor, params.id, await parseJson(req, refundDecisionSchema));
  return { refund: { id: r.id, status: r.status } };
});
