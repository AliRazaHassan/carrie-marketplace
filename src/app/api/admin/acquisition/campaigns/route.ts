import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { createCampaign, ensureFoundingCampaign, listCampaigns } from "@/features/vendor-acquisition/campaigns";
import { requireAdmin } from "@/lib/auth/actor";

export const GET = api(async ({ actor }) => {
  const admin = requireAdmin(actor);
  await ensureFoundingCampaign(admin);
  return { campaigns: await listCampaigns(actor) };
});

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, z.object({ name: z.string().trim().min(2).max(120) }));
  return { campaign: await createCampaign(actor, body.name) };
});
