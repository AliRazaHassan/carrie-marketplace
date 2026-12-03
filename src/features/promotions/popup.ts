import { z } from "zod";
import { optionalUrl, siteUrl } from "@/features/site-content/schemas";
const utcDate = z.union([z.literal(""), z.iso.datetime()]);
export const popupSchema = z.object({
  enabled: z.boolean(),
  title: z.string().trim().min(2).max(100),
  body: z.string().trim().max(1500),
  imageUrl: optionalUrl,
  imageAlt: z.string().trim().max(160),
  buttonLabel: z.string().trim().max(50),
  buttonUrl: z.union([z.literal(""), siteUrl]),
  couponCode: z.string().trim().max(50),
  startsAt: utcDate,
  endsAt: utcDate,
  delaySeconds: z.number().int().min(0).max(120),
  frequency: z.enum(["session", "daily", "once", "always"]),
  audience: z.enum(["all", "guests", "signed_in"]),
  pages: z.enum(["home", "shop"]),
  showOnMobile: z.boolean(),
  showOnDesktop: z.boolean(),
}).strict().superRefine((p, ctx) => {
  if (!!p.buttonLabel !== !!p.buttonUrl) ctx.addIssue({ code: "custom", path: ["buttonUrl"], message: "Provide both button text and URL, or leave both blank." });
  if (p.imageUrl && !p.imageAlt) ctx.addIssue({ code: "custom", path: ["imageAlt"], message: "Describe the banner image for accessibility." });
  if (p.startsAt && p.endsAt && Date.parse(p.endsAt) <= Date.parse(p.startsAt)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End time must be after start time." });
  if (p.enabled && !p.showOnMobile && !p.showOnDesktop) ctx.addIssue({ code: "custom", path: ["showOnMobile"], message: "Choose at least one device size." });
});
export type PopupConfig = z.infer<typeof popupSchema>;
export const POPUP_DEFAULTS: PopupConfig = {
  enabled: false, title: "A little inspiration for your day", body: "Discover independent brands for your everyday wellness.",
  imageUrl: "", imageAlt: "", buttonLabel: "Explore products", buttonUrl: "/products", couponCode: "",
  startsAt: "", endsAt: "", delaySeconds: 5, frequency: "session", audience: "all", pages: "home", showOnMobile: true, showOnDesktop: true,
};
export function popupEligible(p: PopupConfig, path: string, signedIn: boolean, mobile: boolean, now = Date.now()) {
  if (!p.enabled || (p.startsAt && now < Date.parse(p.startsAt)) || (p.endsAt && now >= Date.parse(p.endsAt))) return false;
  if (mobile ? !p.showOnMobile : !p.showOnDesktop) return false;
  if (p.audience === "guests" && signedIn || p.audience === "signed_in" && !signedIn) return false;
  if (p.pages === "home") return path === "/";
  return path === "/" || /^\/(products|vendors|blog)(\/|$)/.test(path);
}
export function popupSeen(frequency: PopupConfig["frequency"], lastSeen: string | null, now = Date.now()) {
  if (frequency === "always" || !lastSeen) return false;
  const timestamp = Number(lastSeen);
  if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
  return frequency !== "daily" || now - timestamp < 86_400_000;
}
