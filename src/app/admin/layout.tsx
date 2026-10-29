import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { SectionShell } from "@/components/client/section-nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageActor("/admin", "ADMIN");
  const [vendors, products, refunds, payouts, tickets, flagged] = await Promise.all([
    db.vendor.count({ where: { status: { in: ["APPLIED", "UNDER_REVIEW"] } } }),
    db.product.count({ where: { status: "PENDING_REVIEW" } }),
    db.refund.count({ where: { status: { in: ["REQUESTED", "FAILED"] } } }),
    db.payout.count({ where: { status: { in: ["PENDING", "APPROVED"] } } }),
    db.supportTicket.count({ where: { status: "OPEN" } }),
    db.order.count({ where: { needsReview: true } }),
  ]);
  return (
    <SectionShell
      title="Admin"
      root="/admin"
      nav={[
        { href: "/admin", label: "Command center" },
        { href: "/admin/vendors", label: "Vendors", badge: vendors },
        { href: "/admin/products", label: "Products", badge: products },
        { href: "/admin/orders", label: "Orders", badge: flagged },
        { href: "/admin/refunds", label: "Refunds", badge: refunds },
        { href: "/admin/payouts", label: "Payouts", badge: payouts },
        { href: "/admin/commissions", label: "Commissions" },
        { href: "/admin/categories", label: "Categories" },
        { href: "/admin/reviews", label: "Reviews" },
        { href: "/admin/support", label: "Support", badge: tickets },
        { href: "/admin/recruitment", label: "Vendor recruitment" },
        { href: "/admin/content", label: "Homepage content" },
        { href: "/admin/settings", label: "Settings" },
        { href: "/admin/reports", label: "Reports" },
        { href: "/admin/system", label: "Notifications & jobs" },
        { href: "/admin/audit", label: "Audit log" },
      ]}
    >
      {children}
    </SectionShell>
  );
}
