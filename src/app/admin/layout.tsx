import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { GlassShell } from "@/components/dashboard/glass-shell";

export const metadata: Metadata = { robots: { index: false, follow: false } };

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
    <GlassShell
      title="Admin"
      root="/admin"
      nav={[
        { href: "/admin", label: "Overview" },
        { href: "/admin/vendors", label: "Vendors", badge: vendors },
        { href: "/admin/products", label: "Products", badge: products },
        { href: "/admin/orders", label: "Orders", badge: flagged },
        { href: "/admin/refunds", label: "Refunds", badge: refunds },
        { href: "/admin/payouts", label: "Payouts", badge: payouts },
        { href: "/admin/commissions", label: "Commissions" },
        { href: "/admin/categories", label: "Categories" },
        { href: "/admin/reviews", label: "Reviews" },
        { href: "/admin/support", label: "Support", badge: tickets },
        { href: "/admin/acquisition", label: "Acquisition" },
        { href: "/admin/acquisition/pipeline", label: "Pipeline" },
        { href: "/admin/acquisition/discover", label: "Discover" },
        { href: "/admin/acquisition/campaigns", label: "Campaigns" },
        { href: "/admin/recruitment", label: "Recruitment" },
        { href: "/admin/acquisition/outreach", label: "Outreach" },
        { href: "/admin/acquisition/catalog", label: "Catalog imports" },
        { href: "/admin/acquisition/onboarding", label: "Onboarding" },
        { href: "/admin/acquisition/suppliers", label: "Suppliers" },
        { href: "/admin/acquisition/referrals", label: "Referrals" },
        { href: "/admin/acquisition/agents", label: "Agents" },
        { href: "/admin/acquisition/analytics", label: "Acq. analytics" },
        { href: "/admin/acquisition/settings", label: "Acq. settings" },
        { href: "/admin/content", label: "Content" },
        { href: "/admin/homepage", label: "Homepage" },
        { href: "/admin/chat", label: "Chat" },
        { href: "/admin/integrations", label: "Integrations" },
        { href: "/admin/settings", label: "Settings" },
        { href: "/admin/reports", label: "Reports" },
        { href: "/admin/system", label: "Jobs & mail" },
        { href: "/admin/audit", label: "Audit log" },
      ]}
    >
      {children}
    </GlassShell>
  );
}
