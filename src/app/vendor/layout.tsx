import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { GlassShell } from "@/components/dashboard/glass-shell";

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor("/vendor", "VENDOR");
  const operating = actor.vendorStatus === "APPROVED" || actor.vendorStatus === "ACTIVE";
  const [toFulfill, openTickets, openRefunds] = operating && actor.vendorId
    ? await Promise.all([
        db.vendorOrder.count({ where: { vendorId: actor.vendorId, status: { in: ["AWAITING_FULFILLMENT", "PROCESSING"] } } }),
        db.supportTicket.count({ where: { vendorId: actor.vendorId, status: { in: ["OPEN"] } } }),
        db.refund.count({ where: { vendorOrder: { vendorId: actor.vendorId }, status: "REQUESTED" } }),
      ])
    : [0, 0, 0];
  const nav = operating
    ? [
        { href: "/vendor", label: "Overview" },
        { href: "/vendor/products", label: "Products" },
        { href: "/vendor/orders", label: "Orders", badge: toFulfill + openRefunds },
        { href: "/vendor/earnings", label: "Earnings" },
        { href: "/vendor/inquiries", label: "Inquiries", badge: openTickets },
        { href: "/vendor/settings", label: "Store settings" },
      ]
    : [
        { href: "/vendor", label: "Application" },
        ...(actor.vendorStatus !== "SUSPENDED" ? [{ href: "/vendor/settings", label: "Store settings" }] : []),
      ];
  return (
    <GlassShell title="Vendor" root="/vendor" nav={nav}>
      {children}
    </GlassShell>
  );
}
