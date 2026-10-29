import { api, parseJson } from "@/lib/http";
import { updateVendorProfile, vendorProfileSchema } from "@/features/vendors/service";

export const PATCH = api(async ({ req, actor }) => {
  const v = await updateVendorProfile(actor, await parseJson(req, vendorProfileSchema));
  return { vendor: { id: v.id, slug: v.slug, name: v.name } };
});
