import Link from "next/link";
import { requirePageActor } from "@/lib/auth/server";

const NAV = [
  { href: "/admin/acquisition", label: "Command Center" },
  { href: "/admin/acquisition/pipeline", label: "Pipeline" },
  { href: "/admin/acquisition/discover", label: "Discover" },
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/acquisition/campaigns", label: "Campaigns" },
  { href: "/admin/acquisition/outreach", label: "Outreach" },
  { href: "/admin/acquisition/catalog", label: "Catalog" },
  { href: "/admin/acquisition/onboarding", label: "Onboarding" },
  { href: "/admin/acquisition/suppliers", label: "Suppliers" },
  { href: "/admin/acquisition/referrals", label: "Referrals" },
  { href: "/admin/acquisition/agents", label: "Agents" },
  { href: "/admin/acquisition/analytics", label: "Analytics" },
  { href: "/admin/acquisition/settings", label: "Settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requirePageActor("/admin/acquisition", "ADMIN");
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white/70 backdrop-blur">
        <div className="container-page flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted">Carrie</div>
            <div className="font-semibold">Vendor Acquisition</div>
          </div>
          <nav className="flex max-w-full flex-wrap gap-1 overflow-x-auto text-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-full px-3 py-1.5 hover:bg-sand">
                {n.label}
              </Link>
            ))}
            <form action="/api/auth/logout" method="post">
              <button type="submit" className="rounded-full px-3 py-1.5 text-muted hover:bg-sand">
                Sign out
              </button>
            </form>
          </nav>
        </div>
      </header>
      <main className="container-page py-8">{children}</main>
    </div>
  );
}
