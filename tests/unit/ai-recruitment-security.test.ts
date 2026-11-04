import { describe, expect, it } from "vitest";
import { extractKeywords, parseIntent, parsePrice } from "@/features/ai-concierge/intent";
import { formatComparePitch, formatSalesPitch, pickWinner } from "@/features/ai-concierge/sales";
import { groundedProducts, stripUngroundedLinks } from "@/features/ai-concierge/service";
import { extractSignals } from "@/features/vendor-recruitment/extract";
import { scoreLead } from "@/features/vendor-recruitment/scoring";
import { isPrivateAddress } from "@/lib/net/safe-fetch";
import { signSandboxPayload, verifySandboxSignature } from "@/lib/payments/sandbox";
import { sniffImage } from "@/lib/storage";
import { toCsv } from "@/features/admin/overview";

describe("AI concierge intent parsing", () => {
  it("extracts budgets", () => {
    expect(parsePrice("Find a gift under $50")).toEqual({ maxPriceCents: 5000 });
    expect(parsePrice("something between 20 and 35.50 dollars")).toEqual({ minPriceCents: 2000, maxPriceCents: 3550 });
    expect(parsePrice("over $100 please")).toEqual({ minPriceCents: 10000 });
    expect(parsePrice("nice mugs")).toEqual({});
  });

  it("classifies intents", () => {
    expect(parseIntent("What is the status of my order?").kind).toBe("order_status");
    expect(parseIntent("where is MP-ABCD2345")).toEqual({ kind: "order_status", orderNumber: "MP-ABCD2345" });
    expect(parseIntent("Which option is cheaper?").kind).toBe("compare");
    expect(parseIntent("Do you have this in another size?").kind).toBe("variants");
    const s = parseIntent("Show me products suitable for a new homeowner under $80");
    expect(s).toMatchObject({ kind: "search", maxPriceCents: 8000 });
    expect(s.kind === "search" && s.keywords).toContain("home");
  });

  it("removes filler words from keywords", () => {
    expect(extractKeywords("Find a gift under $50")).toBe("");
    expect(extractKeywords("I want a ceramic mug for my coffee")).toBe("ceramic mug coffee");
  });

  it("only surfaces tool-returned products and strips invented links", () => {
    const seen = new Map([["real-mug", { id: "1", slug: "real-mug", title: "Real Mug", vendorName: "V", priceCents: 100, inStock: true, imageUrl: null, url: "/products/real-mug" }]]);
    expect(stripUngroundedLinks("See /products/real-mug and /products/fake-thing", seen)).toBe("See /products/real-mug and [link removed]");
    expect(groundedProducts("I recommend the Real Mug", seen).map((p) => p.slug)).toEqual(["real-mug"]);
    expect(groundedProducts("Nothing matched", new Map())).toEqual([]);
  });

  it("classifies salesman recommend intents", () => {
    expect(parseIntent("Recommend a foam roller").kind).toBe("recommend");
    expect(parseIntent("best sellers for recovery").kind).toBe("recommend");
    expect(parseIntent("pros and cons of these").kind).toBe("compare");
    const foam = parseIntent("Pros and cons of foam rollers");
    expect(foam.kind).toBe("recommend");
    expect(foam.kind === "recommend" && foam.keywords).toMatch(/foam/);
  });
});

describe("Carrie salesman pitch formatting", () => {
  const products = [
    { id: "a", slug: "a", title: "Alpha Mat", vendorName: "Peak", priceCents: 7900, inStock: true, imageUrl: null, url: "/products/a", rating: 4.8, onSale: false, fromPrice: "$79.00" },
    { id: "b", slug: "b", title: "Budget Mat", vendorName: "Vital", priceCents: 3900, inStock: true, imageUrl: null, url: "/products/b", rating: 4.1, onSale: true, fromPrice: "$39.00" },
  ];

  it("names a winner with pros, cons, and a purchase nudge", () => {
    const pitch = formatSalesPitch({ products, currency: "USD", queryLabel: "yoga mat", priceNote: " under $100" });
    expect(pitch.winner?.id).toBe(pickWinner(products)?.id);
    expect(pitch.reply).toMatch(/Winner:/);
    expect(pitch.reply).toMatch(/Pros:/);
    expect(pitch.reply).toMatch(/Cons:/);
    expect(pitch.reply).toMatch(/Ready to buy/);
  });

  it("compare pitch calls out the most affordable option", () => {
    expect(formatComparePitch(products, "USD")).toMatch(/most affordable/);
  });
});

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
    expect(r.factors).toHaveLength(7);
    expect(r.factors.every((f) => f.score >= 0 && f.score <= 100 && f.explanation.length > 5)).toBe(true);
    expect(r.total).toBeGreaterThan(60);
  });
});

describe("security primitives", () => {
  it("blocks private and reserved addresses for outbound research fetches", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.10", "172.16.5.4", "169.254.169.254", "::1", "fd00::1", "::ffff:127.0.0.1", "100.64.0.1"]) expect(isPrivateAddress(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "93.184.216.34", "2606:4700::1111"]) expect(isPrivateAddress(ip)).toBe(false);
  });

  it("verifies sandbox webhook signatures and rejects tampering/replay", () => {
    process.env.SANDBOX_WEBHOOK_SECRET = "unit-test-sandbox-secret-123";
    const body = JSON.stringify({ id: "evt_1" });
    const header = signSandboxPayload(body);
    expect(() => verifySandboxSignature(body, header)).not.toThrow();
    expect(() => verifySandboxSignature(body + " ", header)).toThrow(/Invalid/);
    expect(() => verifySandboxSignature(body, null)).toThrow(/Missing/);
    const old = signSandboxPayload(body, Math.floor(Date.now() / 1000) - 3600);
    expect(() => verifySandboxSignature(body, old)).toThrow(/tolerance/);
  });

  it("identifies images by magic bytes and rejects disguised files", () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
    expect(sniffImage(png)?.ext).toBe("png");
    expect(sniffImage(Buffer.from("<svg onload=alert(1)></svg>          "))).toBeNull();
    expect(sniffImage(Buffer.from("<?php echo 1; ?>                     "))).toBeNull();
  });

  it("neutralizes CSV formula injection", () => {
    expect(toCsv([{ a: "=HYPERLINK(1)", b: "ok, fine" }])).toBe(`a,b\n'=HYPERLINK(1),"ok, fine"`);
  });
});
