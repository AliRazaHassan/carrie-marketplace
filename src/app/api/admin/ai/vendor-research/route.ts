import { api, parseJson } from "@/lib/http";
import { researchSchema, researchWebsites } from "@/features/vendor-recruitment/service";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/lib/auth/actor";

export const POST = api(async ({ actor, req, ip }) => {
  requireAdmin(actor);
  const rl = await rateLimit(`research:${ip}`, 30, 3600);
  if (!rl.allowed) throw new AppError("RATE_LIMITED", "Research rate limit exceeded");
  const body = await parseJson(req, researchSchema);
  return { results: await researchWebsites(actor, body) };
});
