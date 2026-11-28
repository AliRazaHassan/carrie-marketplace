import { api, parseJson } from "@/lib/http";
import { productSeoSchema, updateProductSeo } from "@/features/catalog/seo";
export const PATCH = api<{ id: string }>(async ({ actor, params, req }) => updateProductSeo(actor, params.id, await parseJson(req, productSeoSchema)));
