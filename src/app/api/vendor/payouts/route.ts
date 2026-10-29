import { api, parseJson } from "@/lib/http";
import { payoutRequestSchema, requestPayout } from "@/features/payouts/service";

export const POST = api(async ({ req, actor }) => ({ payout: await requestPayout(actor, await parseJson(req, payoutRequestSchema)) }));
