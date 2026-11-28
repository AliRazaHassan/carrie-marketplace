import { expect, it } from "vitest";
import { plainExcerpt, productMeta, productStructuredData, safeJsonLd } from "@/lib/product-seo";

it("provides unique automatic metadata while preserving custom overrides", () => {
  expect(productMeta({ title: "Foam Roller", description: "<p>Soft foam for daily recovery.</p>" }, "Abundance Exchange")).toEqual({ title: "Foam Roller | Abundance Exchange", description: "Soft foam for daily recovery." });
  expect(productMeta({ title: "Roller", description: "Default", seoTitle: "Custom title", seoDescription: "Custom description" }, "Brand")).toEqual({ title: "Custom title", description: "Custom description" });
  expect(plainExcerpt("word ".repeat(100)).length).toBeLessThanOrEqual(160);
});
it("uses real variants, stock, seller and reviews without inventing ratings or identifiers", () => {
  const p = { slug: "roller", title: "Foam Roller", description: "Product facts", images: [{ url: "/demo/roller.jpg" }], vendor: { name: "Restore Lab", slug: "restore" }, category: { name: "Recovery", slug: "recovery" },
    variants: [{ sku: "A-1", name: "Blue", priceCents: 2000, salePriceCents: 1499, stock: 2 }, { sku: "A-2", name: "Black", priceCents: 2500, salePriceCents: null, stock: 0 }], reviews: [] };
  const data = productStructuredData(p, "https://shop.example", "USD");
  const product = data["@graph"][0];
  expect(product).toMatchObject({ "@type": "Product", offers: { lowPrice: "14.99", highPrice: "25.00", offerCount: 2 } });
  expect(product).not.toHaveProperty("aggregateRating"); expect(product).not.toHaveProperty("gtin");
  expect(JSON.stringify(data)).toContain("OutOfStock");
  expect(JSON.stringify(data)).toContain("https://shop.example/demo/roller.jpg");
});
it("escapes script-closing payloads in structured data", () => {
  const raw = safeJsonLd({ name: '</script><script>alert("x")</script>' });
  expect(raw).not.toContain("<"); expect(JSON.parse(raw).name).toContain("</script>");
});
