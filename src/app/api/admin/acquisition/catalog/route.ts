import { api, parseJson } from "@/lib/http";
import { catalogUploadSchema, createCatalogImport, listCatalogImports } from "@/features/vendor-acquisition/catalog";

export const GET = api(async ({ actor }) => ({ imports: await listCatalogImports(actor) }));

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, catalogUploadSchema);
  return { import: await createCatalogImport(actor, body) };
});
