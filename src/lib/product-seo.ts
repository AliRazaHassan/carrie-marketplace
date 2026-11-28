export function plainExcerpt(text: string, limit = 160) {
  const clean = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit - 1);
  const boundary = cut.lastIndexOf(" ");
  return (boundary > limit * 0.7 ? cut.slice(0, boundary) : cut).trimEnd() + "…";
}
export function productMeta(p: { title: string; description: string; seoTitle?: string | null; seoDescription?: string | null }, brand: string) {
  return { title: p.seoTitle?.trim() || `${p.title} | ${brand}`, description: p.seoDescription?.trim() || plainExcerpt(p.description) };
}
export function safeJsonLd(data: unknown) { return JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029"); }

type SeoProduct = { slug: string; title: string; description: string; images: { url: string }[];
  vendor: { name: string; slug: string }; category: { name: string; slug: string };
  variants: { sku: string; name: string; priceCents: number; salePriceCents: number | null; stock: number }[];
  reviews: { rating: number }[] };
export function productStructuredData(p: SeoProduct, base: string, currency: string) {
  const canonical = new URL(`/products/${p.slug}`, base).href;
  const prices = p.variants.map(v => v.salePriceCents && v.salePriceCents < v.priceCents ? v.salePriceCents : v.priceCents);
  const product = { "@type": "Product", "@id": `${canonical}#product`, name: p.title, description: plainExcerpt(p.description, 1000),
    url: canonical, category: p.category.name, image: p.images.map(i => new URL(i.url, base).href),
    ...(prices.length ? { offers: { "@type": "AggregateOffer", priceCurrency: currency, lowPrice: (Math.min(...prices) / 100).toFixed(2),
      highPrice: (Math.max(...prices) / 100).toFixed(2), offerCount: prices.length,
      offers: p.variants.map((v, i) => ({ "@type": "Offer", url: canonical, name: `${p.title} — ${v.name}`, sku: v.sku,
        price: (prices[i] / 100).toFixed(2), priceCurrency: currency, availability: `https://schema.org/${v.stock > 0 ? "InStock" : "OutOfStock"}`,
        seller: { "@type": "Organization", name: p.vendor.name, url: new URL(`/vendors/${p.vendor.slug}`, base).href } })) } } : {}),
    ...(p.reviews.length ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number((p.reviews.reduce((sum, r) => sum + r.rating, 0) / p.reviews.length).toFixed(2)), reviewCount: p.reviews.length } } : {}),
  };
  return { "@context": "https://schema.org", "@graph": [product, { "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Shop", item: new URL("/products", base).href },
    { "@type": "ListItem", position: 2, name: p.category.name, item: new URL(`/products?category=${p.category.slug}`, base).href },
    { "@type": "ListItem", position: 3, name: p.title, item: canonical },
  ] }] };
}
