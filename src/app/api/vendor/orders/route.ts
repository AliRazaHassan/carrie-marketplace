import { db } from "@/lib/db";
import { api } from "@/lib/http";
import { requireOperatingVendor } from "@/lib/auth/actor";

/** A vendor only ever sees its own sub-orders, with customer contact limited to shipping needs. */
export const GET = api(async ({ actor }) => {
  const v = requireOperatingVendor(actor);
  const orders = await db.vendorOrder.findMany({
    where: { vendorId: v.vendorId, status: { not: "AWAITING_PAYMENT" } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { order: { select: { number: true, createdAt: true } }, items: { select: { titleSnapshot: true, variantSnapshot: true, quantity: true, lineTotalCents: true } } },
  });
  return { orders };
});
