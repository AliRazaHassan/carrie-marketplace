import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { createReferralLink, listReferrals } from "@/features/vendor-acquisition/referrals";

export const GET = api(async ({ actor }) => ({ referrals: await listReferrals(actor) }));

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(
    req,
    z.object({
      referrerLeadId: z.string().optional(),
      referrerVendorId: z.string().optional(),
      incentiveNote: z.string().max(500).optional(),
    }),
  );
  return { referral: await createReferralLink(actor, body) };
});
