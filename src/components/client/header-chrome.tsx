"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";
import {
  AccountMenu,
  CartButton,
  CurrencySwitch,
  MobileMenu,
  SearchBox,
} from "./header-parts";

type Actor = {
  name: string;
  role: "CUSTOMER" | "VENDOR" | "ADMIN";
  vendorStatus: string | null;
} | null;

export function HeaderChrome({
  brand,
  logoUrl,
  storeLinks,
  categories,
  cartCount,
  actor,
}: {
  brand: string;
  logoUrl?: string;
  storeLinks: { href: string; label: string }[];
  categories: { name: string; slug: string }[];
  cartCount: number;
  actor: Actor;
}) {
  const pathname = usePathname();
  // Match /vendor dashboard only — not public /vendors/... shop pages (audit L06).
  const onDash =
    pathname.startsWith("/admin") ||
    pathname === "/vendor" ||
    pathname.startsWith("/vendor/");
  const links = onDash
    ? [
        { href: "/", label: "Storefront" },
        {
          href:
            actor?.role === "VENDOR"
              ? "/vendor"
              : actor?.role === "ADMIN"
                ? "/admin"
                : "/account",
          label: "Dashboard",
        },
      ]
    : storeLinks;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white shadow-[0_1px_0_rgba(15,23,42,0.04)]">
      <div className="container-page flex h-[4.25rem] min-w-0 items-center gap-2 overflow-x-clip sm:gap-3">
        <MobileMenu
          links={[
            ...links,
            ...(onDash
              ? []
              : categories.map((c) => ({
                  href: `/products?category=${c.slug}`,
                  label: c.name,
                }))),
          ]}
        />
        <BrandLogo size="nav" src={logoUrl} />
        <span className="sr-only">{brand}</span>
        <nav
          aria-label="Main"
          className="ml-3 hidden min-w-0 items-center gap-0.5 lg:flex"
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              prefetch={false}
              className="rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-sand hover:text-brand-800"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        {!onDash && (
          <div className="ml-auto hidden max-w-md min-w-0 flex-1 md:block">
            <Suspense>
              <SearchBox />
            </Suspense>
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1 md:ml-2">
          {!onDash && (
            <span className="hidden min-[380px]:inline-flex">
              <CurrencySwitch />
            </span>
          )}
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
        <nav
          aria-label="Categories"
          className="hidden border-t border-line bg-sand/50 lg:block"
        >
          <div className="container-page flex gap-1 overflow-x-auto py-2">
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`/products?category=${c.slug}`}
                prefetch={false}
                className="shrink-0 rounded-full border border-transparent px-3.5 py-1.5 text-sm font-semibold text-ink-soft hover:border-line hover:bg-white hover:text-brand-800"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
