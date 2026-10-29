"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Menu, Search, User, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApi } from "./use-api";
import { useToast } from "./toast";

export function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q.trim() ? `/products?q=${encodeURIComponent(q.trim())}` : "/products");
      }}
      className="relative"
    >
      <label htmlFor="site-search" className="sr-only">Search products</label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
      <input id="site-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products, shops, categories" className="input h-10 rounded-full pl-9" />
    </form>
  );
}

type MenuActor = { name: string; role: "CUSTOMER" | "VENDOR" | "ADMIN"; vendorStatus: string | null } | null;

export function AccountMenu({ actor }: { actor: MenuActor }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const { call, pending } = useApi();
  const { push } = useToast();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  if (!actor) {
    return (
      <Link href={`/login?next=${encodeURIComponent(pathname)}`} aria-label="Sign in" className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-sand">
        <User className="h-5 w-5" aria-hidden />
        <span className="hidden sm:inline">Sign in</span>
      </Link>
    );
  }

  async function logout() {
    const res = await call("POST", "/api/auth/logout");
    if (!res.ok) return push("error", res.error.message);
    router.push("/");
    router.refresh();
  }

  const items = [
    ...(actor.role === "ADMIN" ? [{ href: "/admin", label: "Admin command center" }] : []),
    ...(actor.role === "VENDOR" ? [{ href: "/vendor", label: "Vendor dashboard" }] : []),
    { href: "/account", label: "My account" },
    { href: "/account/orders", label: "Orders" },
    { href: "/account/support", label: "Support" },
  ];

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label={`Account menu for ${actor.name}`} className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-sand" data-testid="account-menu">
        <User className="h-5 w-5" aria-hidden />
        <span className="hidden max-w-32 truncate sm:inline">{actor.name.split(" ")[0]}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-lg">
          {items.map((i) => (
            <Link role="menuitem" key={i.href} href={i.href} className="block px-4 py-2 text-sm hover:bg-sand">
              {i.label}
            </Link>
          ))}
          <button role="menuitem" type="button" onClick={logout} disabled={pending} className="block w-full border-t border-line px-4 py-2 text-left text-sm text-danger-600 hover:bg-sand">
            {pending ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}

export function MobileMenu({ links }: { links: { href: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);
  return (
    <>
      <button type="button" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-sand lg:hidden" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
        <Menu className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(85vw,20rem)] flex-col bg-paper shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <span className="font-semibold">Menu</span>
              <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-sand" aria-label="Close menu" onClick={() => setOpen(false)}>
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-2">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-lg px-3 py-2.5 text-sm hover:bg-sand">
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
