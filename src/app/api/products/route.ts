import { api, parseQuery } from "@/lib/http";
import { searchProducts } from "@/features/catalog/service";
import { productSearchSchema } from "@/features/catalog/schemas";

export const GET = api(async ({ req }) => searchProducts(parseQuery(req, productSearchSchema)));
