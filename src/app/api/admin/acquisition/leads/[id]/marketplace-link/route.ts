import { api, parseJson } from "@/lib/http";
import { marketplaceLinkSchema, linkMarketplaceVendor } from "@/features/vendor-acquisition/onboarding";
export const POST = api<{ id: string }>(async ({ actor, req, params }) =>
  ({ onboarding: await linkMarketplaceVendor(actor, params.id, await parseJson(req, marketplaceLinkSchema)) }));
