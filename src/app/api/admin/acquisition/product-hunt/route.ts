import { api, parseJson } from "@/lib/http";
import { findSuppliersForProduct, productHuntSchema } from "@/features/vendor-acquisition/product-hunt";

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, productHuntSchema);
  return findSuppliersForProduct(actor, body);
});
