import { z } from "zod";

export function safeSiteUrl(value: string): boolean {
  if (!value || /[\\\s\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.startsWith("/")) {
    try {
      const decoded = decodeURIComponent(value);
      return (
        !decoded.startsWith("//") && !/[\\\u0000-\u001f\u007f]/.test(decoded)
      );
    } catch {
      return false;
    }
  }
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
export const siteUrl = z
  .string()
  .trim()
  .max(500)
  .refine(safeSiteUrl, "Use a site path or an HTTPS URL without credentials");
export const optionalUrl = z
  .union([siteUrl, z.literal("")])
  .nullable()
  .optional();
export const appearanceSchema = z
  .object({
    background: z.string().regex(/^#[0-9a-f]{6}$/i),
    band: z.string().regex(/^#[0-9a-f]{6}$/i),
    border: z.string().regex(/^#[0-9a-f]{6}$/i),
    logoUrl: optionalUrl,
    showTestimonials: z.boolean(),
  })
  .strict();
export const APPEARANCE = {
  background: "#edf3fb",
  band: "#e3edf8",
  border: "#ceddec",
  logoUrl: "/brand/abundance-exchange-logo.jpg",
  showTestimonials: false,
};
export const policySchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    summary: z.string().trim().max(500),
    body: z.string().trim().min(40).max(30000),
    approved: z.boolean(),
  })
  .strict();
const navShape: Record<string, z.ZodType> = {};
for (let i = 1; i <= 10; i++) {
  navShape[`label${i}`] = z.string().trim().max(50).default("");
  navShape[`href${i}`] = z.union([siteUrl, z.literal("")]).default("");
}
export const navigationSchema = z
  .object(navShape)
  .strict()
  .refine(
    (d) =>
      Array.from({ length: 10 }, (_, i) => i + 1).every(
        (i) => !!d[`label${i}`] === !!d[`href${i}`],
      ),
    "Every link needs both a label and destination",
  );
export function navigationLinks(d: Record<string, unknown>) {
  return Array.from({ length: 10 }, (_, i) => ({
    label: String(d[`label${i + 1}`] || ""),
    href: String(d[`href${i + 1}`] || ""),
  })).filter((l) => l.label && l.href);
}
export const HEADER_LINKS = [
  { label: "Shop all", href: "/products" },
  { label: "Shops", href: "/vendors" },
  { label: "Journal", href: "/blog" },
  { label: "Chat", href: "/chat" },
  { label: "Sell with us", href: "/sell" },
];
export const FOOTER_LINKS = [
  ...HEADER_LINKS,
  { label: "Contact support", href: "/support" },
  { label: "Privacy policy", href: "/policies/privacy" },
  { label: "Terms of service", href: "/policies/terms" },
  { label: "Shipping policy", href: "/policies/shipping" },
  { label: "Returns & refunds", href: "/policies/returns" },
];
export function linkFields(links: typeof HEADER_LINKS) {
  return Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [
      [`label${i + 1}`, links[i]?.label || ""],
      [`href${i + 1}`, links[i]?.href || ""],
    ]).flat(),
  );
}

export const pageSchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    summary: z.string().trim().max(500).default(""),
    body: z.string().trim().min(20).max(30000),
    imageUrl: optionalUrl,
  })
  .strict();
const redirectFields: Record<string, z.ZodType> = {};
for (let i = 1; i <= 10; i++) {
  redirectFields[`from${i}`] = z
    .string()
    .trim()
    .max(300)
    .regex(/^(?:|\/[a-zA-Z0-9/_-]+)$/)
    .default("");
  redirectFields[`to${i}`] = z
    .union([
      siteUrl.refine(
        (v) => v.startsWith("/"),
        "Redirect to a page on this site",
      ),
      z.literal(""),
    ])
    .default("");
}
export function redirectPairs(data: Record<string, unknown>) {
  return Array.from({ length: 10 }, (_, i) => ({
    from: String(data[`from${i + 1}`] || ""),
    to: String(data[`to${i + 1}`] || ""),
  })).filter((p) => p.from && p.to);
}
export const redirectsSchema = z
  .object(redirectFields)
  .strict()
  .superRefine((d, ctx) => {
    for (let i = 1; i <= 10; i++)
      if (!!d[`from${i}`] !== !!d[`to${i}`])
        ctx.addIssue({
          code: "custom",
          message: "Every redirect needs both paths",
        });
    const pairs = redirectPairs(d);
    if (new Set(pairs.map((p) => p.from)).size !== pairs.length)
      ctx.addIssue({ code: "custom", message: "Use each old URL only once" });
    const map = new Map(pairs.map((p) => [p.from, p.to]));
    for (const pair of pairs) {
      let path = pair.from;
      const seen = new Set<string>();
      while (map.has(path)) {
        if (seen.has(path)) {
          ctx.addIssue({
            code: "custom",
            message: "Redirect loops are not allowed",
          });
          break;
        }
        seen.add(path);
        path = new URL(map.get(path)!, "https://example.invalid").pathname;
      }
    }
  });
