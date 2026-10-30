"use client";

import Link from "next/link";
import { ArrowUpRight, PackageCheck, Store, Truck } from "lucide-react";
import { useStorefront } from "./storefront-provider";

export type HeroProduct = {
  slug: string;
  title: string;
  imageUrl: string | null;
  vendorName: string;
  priceCents: number;
};

type Props = {
  brand: string;
  tagline: string;
  headline: string;
  subheadline: string;
  backgroundImage: string;
  products?: HeroProduct[];
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
};

/** One headline, one primary action; actual catalog products support the lifestyle image. */
export function HomeHero({ brand, tagline, headline, subheadline, backgroundImage, products = [], primaryHref = "/products", primaryLabel = "Explore the collection", secondaryHref = "/vendors", secondaryLabel = "Meet the shops" }: Props) {
  const { format, approximate } = useStorefront();
  return (
    <section className="border-b border-line bg-[#f3f4ec]">
      <div className="container-page grid items-center gap-8 py-8 sm:py-12 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:py-16">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#426453]">{brand}</p>
          <h1 className="mt-5 text-[clamp(2.25rem,4.4vw,4.5rem)] font-medium leading-[1.08] tracking-tight text-[#203e32]">{headline}</h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-[#5c6d60]">{subheadline}</p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link href={primaryHref} className="inline-flex min-h-12 items-center gap-3 rounded-full bg-[#264d3c] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#193a2b]">{primaryLabel}<ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
            <Link href={secondaryHref} className="inline-flex min-h-12 items-center text-sm font-semibold text-[#264d3c] underline decoration-[#a8b7a9] underline-offset-4">{secondaryLabel}</Link>
          </div>
          <p className="mt-7 max-w-sm text-xs leading-relaxed text-[#657568]">{tagline}</p>
        </div>
        <div className="min-w-0">
          <div className="relative overflow-hidden rounded-[1.75rem] bg-[#dce5d9]">
            <img src={backgroundImage} alt="A quiet moment for movement and wellbeing" fetchPriority="high" width={1200} height={800} className="aspect-[4/3] w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#172f26]/80 to-transparent px-6 pb-6 pt-16 text-white">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-white/80">Move. Nourish. Restore.</p>
              <p className="mt-1 text-2xl">Make room for feeling good.</p>
            </div>
          </div>
          {products.length > 0 && <div className="mt-4 grid grid-cols-2 gap-3">
            {products.slice(0, 2).map((p) => <Link key={p.slug} href={`/products/${p.slug}`} className="group flex min-w-0 items-center gap-3 rounded-2xl border border-[#dce4d7] bg-white/80 p-2.5 transition hover:border-[#668770]">
              {p.imageUrl && <img src={p.imageUrl} alt="" width={72} height={72} className="h-16 w-16 shrink-0 rounded-xl object-cover max-[390px]:h-12 max-[390px]:w-12" />}
              <div className="min-w-0"><p className="truncate text-[10px] uppercase tracking-wide text-muted">{p.vendorName}</p><p className="line-clamp-2 text-xs font-semibold text-[#203e32]">{p.title}</p><p className="mt-1 text-xs font-medium">{format(p.priceCents)}{approximate ? "*" : ""}</p></div>
            </Link>)}
          </div>}
        </div>
      </div>
      <div className="border-t border-[#dce4d7] bg-white/45">
        <div className="container-page grid gap-5 py-5 text-sm sm:grid-cols-3">
          {[{ Icon: PackageCheck, title: "One shared checkout", text: "Products from several shops, one payment." }, { Icon: Store, title: "Independent shops", text: "Discover the people behind your products." }, { Icon: Truck, title: "Shipping by each shop", text: "Follow every shipment from your account." }].map(({ Icon, title, text }) => <div key={title} className="flex items-start gap-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#426453]" aria-hidden /><div><p className="font-semibold text-[#203e32]">{title}</p><p className="mt-0.5 text-xs leading-relaxed text-muted">{text}</p></div></div>)}
        </div>
      </div>
    </section>
  );
}
