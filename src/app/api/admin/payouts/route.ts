import { db } from "@/lib/db";
import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";

export const GET = api(async ({ actor }) => {
  requireAdmin(actor);
  const payouts = await db.payout.findMany({ orderBy: { createdAt: "desc" }, take: 200, include: { vendor: { select: { name: true, slug: true } } } });
  return { payouts };
});
