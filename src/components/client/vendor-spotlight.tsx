"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { plural } from "@/lib/text";

export type SpotlightVendor = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  productCount: number;
  products: { id: string; slug: string; title: string; imageUrl: string | null }[];
};

export function VendorSpotlight({ vendors }: { vendors: SpotlightVendor[] }) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (vendors.length < 2 || reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % vendors.length), 6500);
    return () => clearInterval(t);
  }, [vendors.length, reduce]);
  if (vendors.length === 0) return null;
  const v = vendors[i]!;

  return (
    <section className="border-y border-line/80 bg-white" aria-roledescription="carousel" aria-label="Featured shops">
      <div className="container-page py-14 sm:py-16">
        <div className="mb-8 flex items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl tracking-tight sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
              Independent shops
            </h2>
            <p className="mt-2 text-sm text-muted sm:text-base">Makers behind the gear, nutrition and recovery tools.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Previous shop"
              className="inline-flex h-10 w-10 items-center justify-center border border-line bg-white text-ink transition hover:border-ink"
              onClick={() => setI((n) => (n - 1 + vendors.length) % vendors.length)}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next shop"
              className="inline-flex h-10 w-10 items-center justify-center border border-line bg-white text-ink transition hover:border-ink"
              onClick={() => setI((n) => (n + 1) % vendors.length)}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={v.id}
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -10 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:gap-10">
              <Link href={`/vendors/${v.slug}`} className="group relative block min-h-72 overflow-hidden bg-[#163028] sm:min-h-96">
                {v.bannerUrl ? (
                  <img src={v.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]" />
                ) : null}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0c1c17]/85 via-[#0c1c17]/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#b8e0cb]/80">{plural(v.productCount, "product")}</p>
                  <h3 className="mt-2 text-3xl tracking-tight text-white sm:text-4xl" style={{ fontFamily: "var(--font-display)" }}>
                    {v.name}
                  </h3>
                  {v.tagline && <p className="mt-2 max-w-md text-sm text-white/75">{v.tagline}</p>}
                  <span className="mt-5 inline-flex text-sm font-semibold text-[#b8e0cb] underline-offset-4 group-hover:underline">Visit shop</span>
                </div>
              </Link>

              {v.products.length > 0 && (
                <div className="grid grid-cols-2 gap-3 content-start">
                  {v.products.map((p) => (
                    <Link key={p.id} href={`/products/${p.slug}`} className="group block">
                      <div className="aspect-square overflow-hidden bg-[#eef3f0]">
                        {p.imageUrl && (
                          <img src={p.imageUrl} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" />
                        )}
                      </div>
                      <div className="mt-2 truncate text-sm font-medium text-ink">{p.title}</div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="mt-6 flex justify-center gap-2" role="tablist" aria-label="Shop slides">
          {vendors.map((shop, idx) => (
            <button
              key={shop.id}
              type="button"
              role="tab"
              aria-selected={idx === i}
              aria-label={`Show ${shop.name}`}
              onClick={() => setI(idx)}
              className={`h-1.5 transition ${idx === i ? "w-8 bg-[#1b5c45]" : "w-4 bg-line hover:bg-muted"}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
