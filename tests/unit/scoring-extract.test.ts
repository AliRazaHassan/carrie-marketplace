import { describe, expect, it } from "vitest";
import { extractSignals } from "@/features/vendor-recruitment/extract";
import { scoreLead } from "@/features/vendor-recruitment/scoring";
import { isPrivateAddress } from "@/lib/net/safe-fetch";

describe("vendor research extraction & scoring", () => {
  const html = `<html><head><title>Willow Clay Studio | Handmade Ceramics</title><meta name="description" content="Small-batch stoneware mugs and planters from Portland."><meta name="viewport" content="width=device-width"></head>
  <body><a href="/collections/all">Shop</a><button>Add to cart</button><span>$28.00</span><span>$45.00</span>
  <a href="mailto:hello@willowclay.test">Email</a><a href="tel:+1 503 555 0100">Call</a><a href="/pages/contact">Contact</a>
  <a href="https://instagram.com/willowclay">IG</a><img src="logo@2x.png"></body></html>`;

  it("extracts only literally present signals with evidence", () => {
    const s = extractSignals(html, "https://willowclay.test/");
    expect(s.title).toBe("Willow Clay Studio | Handmade Ceramics");
    expect(s.emails).toEqual(["hello@willowclay.test"]);
    expect(s.phones).toEqual(["+1 503 555 0100"]);
    expect(s.contactPageUrl).toBe("https://willowclay.test/pages/contact");
    expect(s.ecommerceMarkers).toEqual(expect.arrayContaining(["Add-to-cart buttons", "Shop / products navigation"]));
    expect(s.evidence.every((e) => e.sourceUrl === "https://willowclay.test/")).toBe(true);
  });

  it("returns explained, bounded factor scores", () => {
    const s = extractSignals(html, "https://willowclay.test/");
    const r = scoreLead({
      text: `${s.title} ${s.description} ${s.textSample}`,
      leadCategory: "Ceramics",
      leadLocation: "Portland, OR",
      targetCategories: ["ceramics", "home decor"],
      targetLocation: "Portland",
      marketplaceCategories: [{ name: "Home & Kitchen", productCount: 3 }],
      https: true,
      hasTitle: true,
      hasDescription: true,
      hasViewport: true,
      ecommerceMarkers: s.ecommerceMarkers,
      priceMentions: s.priceMentions,
      hasEmail: true,
      hasContactPage: true,
      hasPhone: true,
      fetched: true,
    });
    expect(r.factors).toHaveLength(6);
    expect(r.factors.every((f) => f.score >= 0 && f.score <= 100 && f.explanation.length > 5)).toBe(true);
    expect(r.total).toBeGreaterThan(40);
  });
});

describe("safe-fetch SSRF guards", () => {
  it("flags private addresses", () => {
    expect(isPrivateAddress("127.0.0.1")).toBe(true);
    expect(isPrivateAddress("10.0.0.1")).toBe(true);
    expect(isPrivateAddress("192.168.1.1")).toBe(true);
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
  });
});
