"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Search, UsersRound, Mail, UserRoundCheck, BarChart3, Settings2, ChevronDown, Bot, Layers3, Gift, PackageSearch, Handshake, Link2, UserPlus } from "lucide-react";

const primary = [
  { href: "/admin/acquisition", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/acquisition/discover", label: "Find vendors", icon: Search },
  { href: "/admin/acquisition/pipeline", label: "Vendor pipeline", icon: UsersRound },
  { href: "/admin/acquisition/outreach", label: "Messages & drafts", icon: Mail },
  { href: "/admin/acquisition/onboarding", label: "Onboarding", icon: UserRoundCheck },
];
const secondary = [
  { href: "/admin/leads", label: "All leads", icon: UserPlus },
  { href: "/admin/acquisition/campaigns", label: "Campaigns", icon: Gift },
  { href: "/admin/acquisition/catalog", label: "Product catalogs", icon: Layers3 },
  { href: "/admin/acquisition/suppliers", label: "Supplier partners", icon: Handshake },
  { href: "/admin/acquisition/referrals", label: "Referrals", icon: Link2 },
  { href: "/admin/acquisition/product-hunt", label: "Product research", icon: PackageSearch },
  { href: "/admin/acquisition/agents", label: "Agent activity", icon: Bot },
  { href: "/admin/acquisition/analytics", label: "Reports", icon: BarChart3 },
  { href: "/admin/acquisition/settings", label: "Integrations & settings", icon: Settings2 },
];
function NavItems({ items }: { items: typeof primary }) {
  const pathname = usePathname();
  return (
    <div className="space-y-1.5">
      {items.map(({ href, label, icon: Icon, ...extra }) => {
        const active = pathname === href || (!("exact" in extra) && pathname.startsWith(href + "/"));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors ${active ? "border border-indigo-300/25 bg-indigo-400/20 text-white shadow-[inset_3px_0_0_#9abaff,0_10px_30px_rgba(55,85,215,.15)]" : "border border-transparent text-slate-300 hover:border-white/10 hover:bg-white/10 hover:text-white"}`}>
            <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </div>
  );
}
export function AcquisitionNavigation() {
  return (
    <nav aria-label="Vendor acquisition" className="flex h-full flex-col gap-7">
      <div>
        <div className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.17em] text-slate-400">Workspace</div>
        <NavItems items={primary} />
      </div>
      <details className="group" open={false}>
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl px-3 py-2 text-[12px] font-semibold uppercase tracking-wider text-slate-400 hover:bg-white/10 hover:text-white">
          More tools <ChevronDown size={15} className="transition group-open:rotate-180" />
        </summary>
        <div className="mt-2"><NavItems items={secondary} /></div>
      </details>
    </nav>
  );
}
