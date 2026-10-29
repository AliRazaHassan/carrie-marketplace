import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { SectionShell } from "@/components/client/section-nav";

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
        { href: "/vendor", label: "Dashboard" },
        { href: "/vendor/products", label: "Products" },
        { href: "/vendor/orders", label: "Orders", badge: toFulfill + openRefunds },
        { href: "/vendor/earnings", label: "Earnings & payouts" },
        { href: "/vendor/inquiries", label: "Customer inquiries", badge: openTickets },
        { href: "/vendor/settings", label: "Store settings" },
      ]
    : [
        { href: "/vendor", label: "Application status" },
        ...(actor.vendorStatus !== "SUSPENDED" ? [{ href: "/vendor/settings", label: "Store settings" }] : []),
      ];
  return <SectionShell title="Vendor" root="/vendor" nav={nav}>{children}</SectionShell>;
}
