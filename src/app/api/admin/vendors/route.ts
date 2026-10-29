import type { VendorStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";

export const GET = api(async ({ req, actor }) => {
  requireAdmin(actor);
  const status = req.nextUrl.searchParams.get("status") as VendorStatus | null;
  const vendors = await db.vendor.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 200, include: { owner: { select: { email: true, name: true } }, _count: { select: { products: true } } } });
  return { vendors };
});
