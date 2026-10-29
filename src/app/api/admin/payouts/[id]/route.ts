import { api, parseJson } from "@/lib/http";
import { actOnPayout, payoutActionSchema } from "@/features/payouts/service";

export const POST = api<{ id: string }>(async ({ req, actor, params }) => ({ payout: await actOnPayout(actor, params.id, await parseJson(req, payoutActionSchema)) }));
