import type { OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";

export const GET = api(async ({ req, actor }) => {
  requireAdmin(actor);
  const status = req.nextUrl.searchParams.get("status") as OrderStatus | null;
  const orders = await db.order.findMany({ where: status ? { status } : {}, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, number: true, email: true, status: true, paymentStatus: true, totalCents: true, refundedCents: true, currency: true, createdAt: true, needsReview: true } });
  return { orders };
});
