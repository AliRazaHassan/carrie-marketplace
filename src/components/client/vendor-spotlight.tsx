"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { plural } from "@/lib/text";

export type SpotlightVendor = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  productCount: number;
  products: {
    id: string;
    slug: string;
    title: string;
    imageUrl: string | null;
  }[];
};

export function VendorSpotlight({
  vendors,
  title = "Featured shops",
  description = "Independent shops with live listings.",
}: {
  vendors: SpotlightVendor[];
  title?: string;
  description?: string;
}) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (vendors.length < 2 || reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % vendors.length), 6000);
    return () => clearInterval(t);
  }, [vendors.length, reduce]);
  if (vendors.length === 0) return null;
  const v = vendors[i]!;
  return (
    <section
      className="container-page py-10"
      aria-roledescription="carousel"
      aria-label="Featured shops"
    >
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted">{description}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Previous shop"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white"
            onClick={() =>
              setI((n) => (n - 1 + vendors.length) % vendors.length)
            }
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next shop"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white"
            onClick={() => setI((n) => (n + 1) % vendors.length)}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={v.id}
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -8 }}
          className="overflow-hidden rounded-[2rem] border border-white/70 bg-white/70 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-xl"
        >
          <div className="relative h-56 sm:h-72">
            {v.bannerUrl ? (
              <img
                src={v.bannerUrl}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full bg-slate-200" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex items-end gap-4 p-5 sm:p-8">
              {v.logoUrl && (
                <img
                  src={v.logoUrl}
                  alt=""
                  className="h-16 w-16 rounded-2xl border-2 border-white object-cover shadow-lg"
                />
              )}
              <div className="min-w-0 text-white">
                <div className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium backdrop-blur">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Approved
                  shop
                </div>
                <h3 className="mt-2 text-2xl font-semibold sm:text-3xl">
                  {v.name}
                </h3>
                {v.tagline && (
                  <p className="mt-1 max-w-xl text-sm text-white/85">
                    {v.tagline}
                  </p>
                )}
                <p className="mt-1 text-xs text-white/70">
                  {plural(v.productCount, "product")}
                </p>
              </div>
              <Link
                href={`/vendors/${v.slug}`}
                className={buttonClass("secondary", "md", "ml-auto shrink-0")}
              >
                Visit shop
              </Link>
            </div>
          </div>
          {v.products.length > 0 && (
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-6">
              {v.products.map((p) => (
                <Link
                  key={p.id}
                  href={`/products/${p.slug}`}
                  className="overflow-hidden rounded-2xl border border-line bg-white"
                >
                  <div className="aspect-square bg-sand">
                    {p.imageUrl && (
                      <img
                        src={p.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="truncate px-3 py-2 text-sm font-medium">
                    {p.title}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <div
        className="mt-4 flex justify-center gap-2"
        role="tablist"
        aria-label="Shop slides"
      >
        {vendors.map((shop, idx) => (
          <button
            key={shop.id}
            type="button"
            role="tab"
            aria-selected={idx === i}
            aria-label={`Show ${shop.name}`}
            onClick={() => setI(idx)}
            className={`h-2.5 rounded-full transition ${idx === i ? "w-8 bg-slate-900" : "w-2.5 bg-slate-300"}`}
          />
        ))}
      </div>
    </section>
  );
}
