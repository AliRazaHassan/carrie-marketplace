import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { listSupplierPartnerships, supplierSchema, upsertSupplierPartnership } from "@/features/vendor-acquisition/partnerships";

export const GET = api(async ({ actor }) => ({ partnerships: await listSupplierPartnerships(actor) }));

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, z.object({ leadId: z.string() }).merge(supplierSchema));
  const { leadId, ...rest } = body;
  return { partnership: await upsertSupplierPartnership(actor, leadId, rest) };
});
