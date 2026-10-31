"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { AccountMenu, CartButton, CurrencySwitch, MobileMenu, SearchBox } from "./header-parts";

type Actor = { name: string; role: "CUSTOMER" | "VENDOR" | "ADMIN"; vendorStatus: string | null } | null;

export function HeaderChrome({
  brand,
  storeLinks,
  categories,
  cartCount,
  actor,
}: {
  brand: string;
  storeLinks: { href: string; label: string }[];
  categories: { name: string; slug: string }[];
  cartCount: number;
  actor: Actor;
}) {
  const pathname = usePathname();
  // Match /vendor dashboard only — not public /vendors/... shop pages (audit L06).
  const onDash = pathname.startsWith("/admin") || pathname === "/vendor" || pathname.startsWith("/vendor/");
  const links = onDash
    ? [
        { href: "/", label: "Storefront" },
        { href: actor?.role === "VENDOR" ? "/vendor" : actor?.role === "ADMIN" ? "/admin" : "/account", label: "Dashboard" },
      ]
    : storeLinks;

  return (
    <header className="sticky top-0 z-40 border-b border-white/70 bg-white/75 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center gap-3">
        <MobileMenu links={[...links, ...(onDash ? [] : categories.map((c) => ({ href: `/products?category=${c.slug}`, label: c.name })))]} />
        <Link href="/" className="min-w-0 shrink truncate text-lg font-semibold text-brand-800 sm:text-xl" style={{ fontFamily: "var(--font-display)" }}>
          {brand}
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-sand">
              {l.label}
            </Link>
          ))}
        </nav>
        {!onDash && (
          <div className="ml-auto hidden max-w-sm flex-1 md:block">
            <Suspense>
              <SearchBox />
            </Suspense>
          </div>
        )}
        <div className="ml-auto flex items-center gap-1 md:ml-2">
          {!onDash && <CurrencySwitch />}
          <AccountMenu actor={actor} />
          {!onDash && <CartButton count={cartCount} />}
        </div>
      </div>
      {!onDash && (
        <div className="container-page pb-3 md:hidden">
          <Suspense>
            <SearchBox />
          </Suspense>
        </div>
      )}
      {!onDash && categories.length > 0 && (
        <nav aria-label="Categories" className="hidden border-t border-line lg:block">
          <div className="container-page flex gap-1 overflow-x-auto py-1.5">
            {categories.map((c) => (
              <Link key={c.slug} href={`/products?category=${c.slug}`} className="shrink-0 rounded-full px-3 py-1 text-sm text-muted hover:bg-sand hover:text-ink">
                {c.name}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
