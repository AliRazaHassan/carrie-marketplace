import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { getAdminOverview, parseRange } from "@/features/admin/overview";

export const GET = api(async ({ req, actor }) => {
  requireAdmin(actor);
  return getAdminOverview(parseRange({ range: req.nextUrl.searchParams.get("range") ?? undefined }));
});
