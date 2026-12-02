"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { LayoutDashboard, Search, UsersRound, Mail, UserRoundCheck, BarChart3, Settings2, ChevronDown, Bot, Layers3, Gift, PackageSearch, Handshake, Link2, UserPlus, MessageSquare } from "lucide-react";

type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean };

const primary: NavItem[] = [
  { href: "/admin/acquisition", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/acquisition/discover", label: "Find vendors", icon: Search },
  { href: "/admin/acquisition/pipeline", label: "Qualified leads", icon: UsersRound },
  { href: "/admin/acquisition/outreach", label: "Manual & auto outreach", icon: Mail },
  { href: "/admin/acquisition/whatsapp", label: "WhatsApp inbox", icon: MessageSquare },
  { href: "/admin/acquisition/onboarding", label: "Seller onboarding", icon: UserRoundCheck },
];

const secondaryGroups: { label: string; items: NavItem[] }[] = [
  {
    label: "Lead management",
    items: [
      { href: "/admin/leads", label: "Research & add leads", icon: UserPlus },
      { href: "/admin/acquisition/campaigns", label: "Campaigns", icon: Gift },
      { href: "/admin/acquisition/referrals", label: "Referrals", icon: Link2 },
    ],
  },
  {
    label: "Seller operations",
    items: [
      { href: "/admin/acquisition/catalog", label: "Product catalogs", icon: Layers3 },
      { href: "/admin/acquisition/suppliers", label: "Supplier partners", icon: Handshake },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/admin/acquisition/product-hunt", label: "Product research", icon: PackageSearch },
      { href: "/admin/acquisition/agents", label: "Agent activity", icon: Bot },
      { href: "/admin/acquisition/analytics", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "Settings",
    items: [{ href: "/admin/acquisition/settings", label: "Integrations", icon: Settings2 }],
  },
];

function NavItems({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <div className="space-y-1">
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = pathname === href || (!exact && pathname.startsWith(href + "/"));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors ${active ? "glass-nav-active border font-semibold" : "glass-nav-inactive border border-transparent"}`}
          >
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
    <nav aria-label="Vendor acquisition" className="flex h-full flex-col gap-6">
      <div>
        <div className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">Find → qualify → contact → onboard</div>
        <NavItems items={primary} />
      </div>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-3 py-2 text-[12px] font-semibold uppercase tracking-wider text-slate-500 hover:bg-white/70 hover:text-slate-800">
          Advanced tools <ChevronDown size={15} className="transition group-open:rotate-180" />
        </summary>
        <div className="mt-3 space-y-4">
          {secondaryGroups.map((group) => (
            <section key={group.label}>
              <h2 className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">{group.label}</h2>
              <NavItems items={group.items} />
            </section>
          ))}
        </div>
      </details>
    </nav>
  );
}
