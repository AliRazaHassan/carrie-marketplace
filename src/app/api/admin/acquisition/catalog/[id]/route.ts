import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { reviewCatalogImport } from "@/features/vendor-acquisition/catalog";

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, z.object({ action: z.enum(["approve", "reject"]), note: z.string().max(500).optional() }));
  return { import: await reviewCatalogImport(actor, params.id, body.action, body.note) };
});
