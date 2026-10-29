import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireAdmin } from "@/lib/auth/actor";
import { researchSchema, researchWebsites } from "@/features/vendor-recruitment/service";

export const maxDuration = 120;

export const POST = api(async ({ req, actor }) => {
  const admin = requireAdmin(actor);
  await enforceRateLimit(`research:${admin.userId}`, 30, 3600);
  return { results: await researchWebsites(admin, await parseJson(req, researchSchema)) };
});
