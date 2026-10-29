import Link from "next/link";
import { Suspense } from "react";
import { getActor } from "@/lib/auth/server";
import { getPageCart, getPageSettings } from "@/lib/page-data";
import { db } from "@/lib/db";
import { AccountMenu, CartButton, CurrencySwitch, MobileMenu, SearchBox } from "./client/header-parts";

export async function SiteHeader() {
  const [actor, settings, cart] = await Promise.all([getActor(), getPageSettings(), getPageCart()]);
  const categories = await db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true, slug: true }, take: 8 });
  const links = [
    { href: "/products", label: "Shop all" },
    { href: "/vendors", label: "Shops" },
    { href: "/sell", label: "Sell with us" },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-[#f7faf8]/90 backdrop-blur-md">
      <div className="container-page flex h-16 items-center gap-3">
        <MobileMenu links={[...links, ...categories.map((c) => ({ href: `/products?category=${c.slug}`, label: c.name }))]} />
        <Link href="/" className="min-w-0 shrink truncate text-lg font-semibold tracking-tight text-brand-800 sm:text-xl" style={{ fontFamily: "var(--font-display)" }}>
          {settings.marketplaceName}
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="px-3 py-2 text-sm text-ink-soft transition hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden max-w-sm flex-1 md:block">
          <Suspense>
            <SearchBox />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-1 md:ml-2">
          <CurrencySwitch />
          <AccountMenu actor={actor ? { name: actor.name, role: actor.role, vendorStatus: actor.vendorStatus } : null} />
          <CartButton count={cart.itemCount} />
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <Suspense>
          <SearchBox />
        </Suspense>
      </div>
      {categories.length > 0 && (
        <nav aria-label="Categories" className="hidden border-t border-line/80 lg:block">
          <div className="container-page flex gap-5 overflow-x-auto py-2.5">
            {categories.map((c) => (
              <Link key={c.slug} href={`/products?category=${c.slug}`} className="shrink-0 text-sm text-muted transition hover:text-brand-600">
                {c.name}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
