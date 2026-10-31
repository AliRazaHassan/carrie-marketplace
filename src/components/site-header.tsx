import Link from "next/link";
import { Suspense } from "react";
import { getActor } from "@/lib/auth/server";
import { getPageCart, getPageSettings } from "@/lib/page-data";
import { db } from "@/lib/db";
import { AccountMenu, CartButton, CurrencySwitch, MobileMenu, SearchBox } from "./client/header-parts";
import { HeaderChrome } from "./client/header-chrome";

export async function SiteHeader() {
  const [actor, settings, cart] = await Promise.all([getActor(), getPageSettings(), getPageCart()]);
  const categories = await db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true, slug: true }, take: 8 });
  const storeLinks = [
    { href: "/products", label: "Shop all" },
    { href: "/vendors", label: "Shops" },
    { href: "/blog", label: "Journal" },
    { href: "/?carrie=1", label: "Ask Carrie" },
    { href: "/sell", label: "Sell with us" },
  ];
  return (
    <HeaderChrome
      brand={settings.marketplaceName}
      storeLinks={storeLinks}
      categories={categories}
      cartCount={cart.itemCount}
      actor={actor ? { name: actor.name, role: actor.role, vendorStatus: actor.vendorStatus } : null}
    />
  );
}
