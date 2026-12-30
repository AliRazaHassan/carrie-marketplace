import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { prepareDueFollowUps } from "@/features/vendor-acquisition/follow-ups";
export const POST = api(async ({ actor }) => {
  requireAdmin(actor);
  return prepareDueFollowUps();
});
