import { db } from "@/lib/db";
import { api } from "@/lib/http";
import { requireOperatingVendor } from "@/lib/auth/actor";
import { getVendorBalance } from "@/features/payouts/service";
import { getSettings } from "@/features/settings/service";

export const GET = api(async ({ actor }) => {
  const v = requireOperatingVendor(actor);
  const settings = await getSettings();
  const [balance, products, toFulfill, lowStock] = await Promise.all([
    getVendorBalance(v.vendorId),
    db.product.count({ where: { vendorId: v.vendorId, status: "PUBLISHED" } }),
    db.vendorOrder.count({ where: { vendorId: v.vendorId, status: { in: ["AWAITING_FULFILLMENT", "PROCESSING"] } } }),
    db.productVariant.count({ where: { isActive: true, stock: { lte: settings.lowStockThreshold }, product: { vendorId: v.vendorId, status: "PUBLISHED" } } }),
  ]);
  return { balance, publishedProducts: products, ordersToFulfill: toFulfill, lowStockVariants: lowStock };
});
