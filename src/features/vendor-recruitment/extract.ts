/** Extracts public business signals from a fetched web page. Pure — unit tested. */

export type Evidence = { field: string; value: string; sourceUrl: string; snippet?: string };

export type PageSignals = {
  title: string | null;
  description: string | null;
  siteName: string | null;
  emails: string[];
  phones: string[];
  contactPageUrl: string | null;
  socialLinks: string[];
  https: boolean;
  hasViewport: boolean;
  ecommerceMarkers: string[];
  priceMentions: number;
  wordCount: number;
  textSample: string;
  evidence: Evidence[];
};

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();

function meta(html: string, key: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]*content=["']([^"']{1,500})["']|<meta[^>]+content=["']([^"']{1,500})["'][^>]*(?:name|property)=["']${key}["']`, "i");
  const m = re.exec(html);
  return m ? decode(m[1] ?? m[2]) : null;
}

const ECOMMERCE_PATTERNS: [string, RegExp][] = [
  ["Shopify storefront", /cdn\.shopify\.com|Shopify\.theme/i],
  ["WooCommerce storefront", /woocommerce/i],
  ["Squarespace commerce", /squarespace-commerce|static1\.squarespace\.com/i],
  ["Etsy shop link", /etsy\.com\/shop\//i],
  ["Add-to-cart buttons", /add[\s-]to[\s-](cart|bag|basket)/i],
  ["Shop / products navigation", /href=["'][^"']*\/(shop|products|collections|store)\b/i],
];

export function extractSignals(html: string, pageUrl: string): PageSignals {
  const url = new URL(pageUrl);
  const evidence: Evidence[] = [];
  const titleMatch = /<title[^>]*>([^<]{1,300})<\/title>/i.exec(html);
  const title = titleMatch ? decode(titleMatch[1]) : null;
  const description = meta(html, "description") ?? meta(html, "og:description");
  const siteName = meta(html, "og:site_name");
  if (title) evidence.push({ field: "title", value: title, sourceUrl: pageUrl });
  if (description) evidence.push({ field: "description", value: description.slice(0, 300), sourceUrl: pageUrl });

  const mailtos = [...html.matchAll(/mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi)].map((m) => m[1].toLowerCase());
  const text = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
  const inline = [...text.matchAll(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi)].map((m) => m[0].toLowerCase());
  const emails = [...new Set([...mailtos, ...inline])].filter((e) => !/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !/example\.|sentry|wixpress|@2x/.test(e)).slice(0, 5);
  emails.forEach((e) => evidence.push({ field: "email", value: e, sourceUrl: pageUrl }));

  const phones = [...new Set([...html.matchAll(/href=["']tel:([+\d\s().-]{7,20})["']/gi)].map((m) => m[1].trim()))].slice(0, 3);
  phones.forEach((p) => evidence.push({ field: "phone", value: p, sourceUrl: pageUrl }));

  const hrefs = [...html.matchAll(/href=["']([^"'#]{1,400})["']/gi)].map((m) => m[1]);
  let contactPageUrl: string | null = null;
  for (const h of hrefs) {
    if (/contact|get-in-touch|about-us/i.test(h)) {
      try {
        const u = new URL(h, url);
        if (u.hostname === url.hostname) {
          contactPageUrl = u.toString();
          break;
        }
      } catch {
        /* ignore */
      }
    }
  }
  if (contactPageUrl) evidence.push({ field: "contact_page", value: contactPageUrl, sourceUrl: pageUrl });
  const socialLinks = [...new Set(hrefs.filter((h) => /^https:\/\/(www\.)?(instagram|facebook|tiktok|pinterest|etsy)\.com\/[^\s]+/i.test(h)))].slice(0, 6);
  socialLinks.forEach((s) => evidence.push({ field: "social", value: s, sourceUrl: pageUrl }));

  const ecommerceMarkers = ECOMMERCE_PATTERNS.filter(([, re]) => re.test(html)).map(([label]) => label);
  ecommerceMarkers.forEach((m) => evidence.push({ field: "ecommerce_signal", value: m, sourceUrl: pageUrl }));
  const priceMentions = (text.match(/[$£€]\s?\d{1,4}(?:[.,]\d{2})?/g) ?? []).length;

  return {
    title,
    description,
    siteName,
    emails,
    phones,
    contactPageUrl,
    socialLinks,
    https: url.protocol === "https:",
    hasViewport: /<meta[^>]+name=["']viewport["']/i.test(html),
    ecommerceMarkers,
    priceMentions,
    wordCount: text.split(" ").length,
    textSample: text.slice(0, 2000),
    evidence,
  };
}

export function domainOf(rawUrl: string): string {
  return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
}
