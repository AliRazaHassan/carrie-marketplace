"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Menu, Search, ShoppingBag, User, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiCall, useApi } from "./use-api";
import { useToast } from "./toast";
import { useStorefront, DISPLAY_CURRENCIES } from "./storefront-provider";
import { plural } from "@/lib/text";

type Hit = { slug: string; title: string; imageUrl: string | null; minPriceCents: number; vendorName: string };

export function SearchBox({ id = "site-search", prominent = false, label = "Search products" }: { id?: string; prominent?: boolean; label?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { format } = useStorefront();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => {
      apiCall<{ items: Hit[] }>("GET", `/api/products?q=${encodeURIComponent(query)}&pageSize=5`).then((res) => {
        if (res.ok) setHits(res.data.items.slice(0, 5));
      });
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  return (
    <div className="relative" ref={box}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setOpen(false);
          router.push(q.trim() ? `/products?q=${encodeURIComponent(q.trim())}` : "/products");
        }}
      >
        <label htmlFor={id} className="sr-only">{label}</label>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          id={id}
          type="search"
          value={q}
          autoComplete="off"
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Search products, shops, categories"
          className={`input rounded-full pl-9 ${prominent ? "h-12 border-white/80 bg-white/80 text-base shadow-lg" : "h-10"}`}
        />
      </form>
      {open && hits.length > 0 && (
        <ul role="listbox" aria-label="Search suggestions" className="glass absolute z-30 mt-2 w-full overflow-hidden rounded-2xl py-1">
          {hits.map((h) => (
            <li key={h.slug}>
              <Link href={`/products/${h.slug}`} onClick={() => setOpen(false)} className="flex items-center gap-3 px-3 py-2 hover:bg-sand">
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-sand">{h.imageUrl && <img src={h.imageUrl} alt="" className="h-full w-full object-cover" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{h.title}</span>
                  <span className="block truncate text-xs text-muted">{h.vendorName}</span>
                </span>
                <span className="text-sm tabular-nums">{format(h.minPriceCents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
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
    { href: "/messages", label: "Messages" },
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

export function CurrencySwitch() {
  const { currency, setCurrency, approximate } = useStorefront();
  return (
    <label className="inline-flex items-center">
      <span className="sr-only">Display currency. Checkout is charged in the store currency.{approximate ? " Other currencies are estimates." : ""}</span>
      <select aria-label="Display currency" value={currency} onChange={(e) => setCurrency(e.target.value as (typeof DISPLAY_CURRENCIES)[number])} className="h-9 rounded-full border border-line bg-white/80 px-2 text-xs font-medium">
        {DISPLAY_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
}

export function CartButton({ count }: { count: number }) {
  const { openCart, cartCount } = useStorefront();
  const n = cartCount ?? count;
  return (
    <button type="button" onClick={openCart} className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-sand" aria-label={`Cart, ${plural(n, "item")}`} data-testid="header-cart">
      <ShoppingBag className="h-5 w-5" aria-hidden />
      {n > 0 && (
        <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-slate-900 px-1 text-center text-xs font-semibold leading-5 text-white" data-testid="cart-count">
          {n}
        </span>
      )}
    </button>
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
      {/* Portal: the header's backdrop-filter would otherwise confine this fixed overlay to the header's height. */}
      {open && createPortal(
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
        </div>,
        document.body,
      )}
    </>
  );
}
