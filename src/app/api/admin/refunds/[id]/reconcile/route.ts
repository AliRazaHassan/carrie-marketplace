import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { resumeRefund } from "@/features/refunds/service";

export const POST = api(async ({ actor, params }) => {
  requireAdmin(actor);
  return resumeRefund(params.id);
});
