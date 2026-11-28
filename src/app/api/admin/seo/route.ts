import { api } from "@/lib/http";
import { fillMissingProductSeo } from "@/features/catalog/seo";
export const POST = api(async ({ actor }) => fillMissingProductSeo(actor));
