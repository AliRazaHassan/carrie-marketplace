import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Notice } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { GlassShell } from "@/components/dashboard/glass-shell";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageActor("/vendor", "VENDOR");
  const operating = actor.emailVerified !== false && (actor.vendorStatus === "APPROVED" || actor.vendorStatus === "ACTIVE");
  const [toFulfill, openTickets, openRefunds, shopUnread] = operating && actor.vendorId
    ? await Promise.all([
        db.vendorOrder.count({ where: { vendorId: actor.vendorId, status: { in: ["AWAITING_FULFILLMENT", "PROCESSING"] } } }),
        db.supportTicket.count({ where: { vendorId: actor.vendorId, status: { in: ["OPEN"] } } }),
        db.refund.count({ where: { vendorOrder: { vendorId: actor.vendorId }, status: "REQUESTED" } }),
        db.shopConversation.aggregate({ where: { vendorId: actor.vendorId }, _sum: { vendorUnreadCount: true } }).then((r) => r._sum.vendorUnreadCount ?? 0),
      ])
    : [0, 0, 0, 0];
  const nav = operating
    ? [
        { href: "/vendor", label: "Overview" },
        { href: "/vendor/products", label: "Products" },
        { href: "/vendor/orders", label: "Orders", badge: toFulfill + openRefunds },
        { href: "/vendor/messages", label: "Messages", badge: shopUnread },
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
      {actor.emailVerified === false && <Notice title="Verify your vendor email"><p className="mb-3">Check your inbox to confirm your email before selling. Your application remains saved.</p><ActionButton url="/api/auth/resend-verification" success="A new verification link has been queued.">Resend verification link</ActionButton></Notice>}
      {children}
    </GlassShell>
  );
}
