import { api, parseJson } from "@/lib/http";
import { decideReferral, referralDecisionSchema } from "@/features/vendor-acquisition/referrals";

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, referralDecisionSchema);
  return { referral: await decideReferral(actor, params.id, body) };
});
