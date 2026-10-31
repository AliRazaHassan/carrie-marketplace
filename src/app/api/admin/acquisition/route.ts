import { api } from "@/lib/http";
import { commandCenterMetrics } from "@/features/vendor-acquisition/metrics";
import { discoverySourceStatuses } from "@/features/vendor-acquisition/discovery";
import { ensureFoundingCampaign } from "@/features/vendor-acquisition/campaigns";
import { requireAdmin } from "@/lib/auth/actor";

export const GET = api(async ({ actor }) => {
  const admin = requireAdmin(actor);
  await ensureFoundingCampaign(admin);
  const metrics = await commandCenterMetrics(actor);
  return { metrics, sources: discoverySourceStatuses() };
});
