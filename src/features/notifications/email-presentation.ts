import { db } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { getSettings } from "@/features/settings/service";
import { APPEARANCE, appearanceSchema } from "@/features/site-content/schemas";
import { emailBrandingSchema } from "./email-branding";
import { EMAIL_BRANDING, renderEmailDesign } from "./email-design";
import type { TemplateName } from "./templates";

export async function presentEmail(message: { subject: string; text: string; template?: TemplateName; data?: Record<string, string | number | null | undefined> }) {
  const [settings, appearance, branding] = await Promise.all([
    getSettings(),
    db.siteDocument.findUnique({ where: { key: "appearance" } }),
    db.siteDocument.findUnique({ where: { key: "email-branding" } }),
  ]);
  const a = appearanceSchema.safeParse(appearance?.publishedJson);
  const b = emailBrandingSchema.safeParse(branding?.publishedJson);
  return renderEmailDesign(message, {
    marketplace: settings.marketplaceName, supportEmail: settings.supportEmail,
    website: appUrl(), logoUrl: a.success ? a.data.logoUrl : APPEARANCE.logoUrl,
    branding: b.success ? b.data : EMAIL_BRANDING,
  });
}
