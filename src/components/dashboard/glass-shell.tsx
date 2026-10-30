"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import {
  LayoutDashboard,
  Store,
  Package,
  ShoppingBag,
  RefreshCw,
  Wallet,
  Percent,
  Tags,
  Star,
  LifeBuoy,
  UserPlus,
  PanelsTopLeft,
  Settings,
  BarChart3,
  Bell,
  ScrollText,
  LogOut,
  MessageSquare,
  ExternalLink,
  type LucideIcon,
} from "lucide-react";
import { useApi } from "@/components/client/use-api";
import { useToast } from "@/components/client/toast";

export type DashNavItem = { href: string; label: string; badge?: number; icon?: string };

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  vendors: Store,
  products: Package,
  orders: ShoppingBag,
  refunds: RefreshCw,
  payouts: Wallet,
  commissions: Percent,
  categories: Tags,
  reviews: Star,
  support: LifeBuoy,
  recruitment: UserPlus,
  content: PanelsTopLeft,
  settings: Settings,
  reports: BarChart3,
  system: Bell,
  audit: ScrollText,
  earnings: Wallet,
  inquiries: LifeBuoy,
  messages: MessageSquare,
  chat: MessageSquare,
};

function iconFor(href: string, root: string): LucideIcon {
  if (href === root) return LayoutDashboard;
  const key = href.replace(root + "/", "").split("/")[0] ?? "";
  return ICONS[key] ?? Package;
}

export function GlassShell({
  title,
  root,
  nav,
  children,
}: {
  title: string;
  root: string;
  nav: DashNavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { call, pending } = useApi();
  const { push } = useToast();
  const current = nav
    .map((i) => i.href)
    .filter((h) => (h === root ? pathname === root : pathname === h || pathname.startsWith(h + "/")))
    .sort((a, b) => b.length - a.length)[0];

  async function logout() {
    const res = await call("POST", "/api/auth/logout");
    if (!res.ok) return push("error", res.error.message);
    router.push("/");
    router.refresh();
  }

  return (
    <div className="dash-glass relative flex min-h-[calc(100dvh-4rem)] flex-col overflow-x-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_500px_at_10%_-10%,rgba(99,102,241,0.22),transparent_55%),radial-gradient(700px_420px_at_90%_0%,rgba(16,185,129,0.16),transparent_50%),linear-gradient(160deg,#0b1220_0%,#111827_45%,#0f172a_100%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:48px_48px]" />

      <div className="relative mx-auto flex w-full max-w-[1440px] flex-1 gap-4 px-3 py-4 sm:px-5 lg:gap-6 lg:px-6 lg:py-6">
        <aside className="glass-panel sticky top-20 hidden h-[calc(100dvh-6.5rem)] w-60 shrink-0 flex-col overflow-y-auto p-3 lg:flex">
          <div className="mb-4 px-2 pt-1">
            <div className="text-lg font-semibold tracking-tight text-white" style={{ fontFamily: "var(--font-display)" }}>
              {title}
            </div>
            <p className="mt-0.5 text-[11px] uppercase tracking-[0.18em] text-white/45">Control center</p>
          </div>
          <nav aria-label={title} className="flex flex-1 flex-col gap-0.5">
            {nav.map((it) => {
              const Icon = iconFor(it.href, root);
              const active = current === it.href;
              return (
                <Link
                  key={it.href}
                  href={it.href}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm transition",
                    active ? "bg-white/15 font-semibold text-white shadow-sm ring-1 ring-white/20" : "text-white/65 hover:bg-white/8 hover:text-white",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{it.label}</span>
                  {!!it.badge && it.badge > 0 && (
                    <span className="rounded-full bg-emerald-400/90 px-1.5 text-[10px] font-bold text-slate-900">{it.badge}</span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="mt-3 space-y-1 border-t border-white/10 pt-3">
            <Link href="/" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-white/65 transition hover:bg-white/8 hover:text-white">
              <ExternalLink className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
              View storefront
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              disabled={pending}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-rose-300 transition hover:bg-rose-400/10 hover:text-rose-200 disabled:opacity-60"
              data-testid="dash-sign-out"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden />
              {pending ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mb-3 flex items-center gap-2 lg:hidden">
            <div className="flex flex-1 gap-1 overflow-x-auto pb-1">
              {nav.map((it) => {
                const active = current === it.href;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    className={clsx(
                      "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium",
                      active ? "bg-white/20 text-white" : "bg-white/5 text-white/70",
                    )}
                  >
                    {it.label}
                    {!!it.badge && it.badge > 0 ? ` (${it.badge})` : ""}
                  </Link>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              disabled={pending}
              className="shrink-0 rounded-full bg-rose-400/15 px-3 py-1.5 text-xs font-semibold text-rose-200"
              aria-label="Sign out"
            >
              {pending ? "…" : "Sign out"}
            </button>
          </div>

          {pathname === root ? (
            children
          ) : (
            <div className="rounded-2xl border border-white/20 bg-[#f4f6fa]/95 p-4 text-ink shadow-[0_12px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:p-6">
              {children}
            </div>
          )}
        </div>
      </div>

      <footer className="relative mt-auto border-t border-white/10 bg-black/25 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-3 py-5 text-xs text-white/55 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:px-6">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/" className="hover:text-white">
              Storefront
            </Link>
            <Link href="/products" className="hover:text-white">
              Products
            </Link>
            <Link href="/vendors" className="hover:text-white">
              Shops
            </Link>
            <Link href="/support" className="hover:text-white">
              Support
            </Link>
            <Link href="/policies/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/policies/terms" className="hover:text-white">
              Terms
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span>© {new Date().getFullYear()} Abundance Exchange</span>
            <button type="button" onClick={() => void logout()} disabled={pending} className="font-medium text-rose-300 hover:text-rose-200 disabled:opacity-60">
              Sign out
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function GlassCard({
  title,
  action,
  children,
  className,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx("glass-panel p-4 sm:p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-white">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function GlassStat({
  label,
  value,
  hint,
  href,
  delta,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  href?: string;
  delta?: string;
  tone?: "default" | "warn" | "ok" | "danger";
}) {
  const inner = (
    <div
      className={clsx(
        "glass-panel h-full p-4 transition",
        href && "hover:bg-white/12 hover:ring-white/25",
        tone === "warn" && "ring-amber-300/30",
        tone === "ok" && "ring-emerald-300/30",
        tone === "danger" && "ring-rose-300/30",
      )}
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{label}</div>
      <div className="mt-1.5 flex items-end justify-between gap-2">
        <div className="text-2xl font-semibold tabular-nums text-white">{value}</div>
        {delta && <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">{delta}</span>}
      </div>
      {hint && <div className="mt-1 text-xs text-white/45">{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}
