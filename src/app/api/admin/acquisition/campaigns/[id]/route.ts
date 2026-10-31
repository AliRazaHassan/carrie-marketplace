import { api, parseJson } from "@/lib/http";
import { campaignUpdateSchema, updateCampaign } from "@/features/vendor-acquisition/campaigns";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/actor";
import { notFound } from "@/lib/errors";

export const GET = api<{ id: string }>(async ({ actor, params }) => {
  requireAdmin(actor);
  const campaign = await db.recruitmentCampaign.findUnique({
    where: { id: params.id },
    include: { _count: { select: { leads: true, applications: true } } },
  });
  if (!campaign) throw notFound("Campaign");
  return { campaign };
});

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, campaignUpdateSchema);
  return { campaign: await updateCampaign(actor, params.id, body) };
});
