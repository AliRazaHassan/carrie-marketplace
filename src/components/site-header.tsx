import Link from "next/link";
import { Suspense } from "react";
import { ShoppingBag } from "lucide-react";
import { getActor } from "@/lib/auth/server";
import { getPageCart, getPageSettings } from "@/lib/page-data";
import { db } from "@/lib/db";
import { AccountMenu, MobileMenu, SearchBox } from "./client/header-parts";
import { plural } from "@/lib/text";

export async function SiteHeader() {
  const [actor, settings, cart] = await Promise.all([getActor(), getPageSettings(), getPageCart()]);
  const categories = await db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true, slug: true }, take: 8 });
  const links = [
    { href: "/products", label: "Shop all" },
    { href: "/vendors", label: "Shops" },
    { href: "/sell", label: "Sell with us" },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-3">
        <MobileMenu links={[...links, ...categories.map((c) => ({ href: `/products?category=${c.slug}`, label: c.name }))]} />
        <Link href="/" className="min-w-0 shrink truncate text-lg font-semibold text-brand-800 sm:text-xl" style={{ fontFamily: "var(--font-display)" }}>
          {settings.marketplaceName}
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2 text-sm text-ink-soft hover:bg-sand">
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
          <AccountMenu actor={actor ? { name: actor.name, role: actor.role, vendorStatus: actor.vendorStatus } : null} />
          <Link href="/cart" className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-sand" aria-label={`Cart, ${plural(cart.itemCount, "item")}`} data-testid="header-cart">
            <ShoppingBag className="h-5 w-5" aria-hidden />
            {cart.itemCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-accent-500 px-1 text-center text-xs font-semibold leading-5 text-ink" data-testid="cart-count">
                {cart.itemCount}
              </span>
            )}
          </Link>
        </div>
      </div>
      <div className="container-page pb-3 md:hidden">
        <Suspense>
          <SearchBox />
        </Suspense>
      </div>
      {categories.length > 0 && (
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
