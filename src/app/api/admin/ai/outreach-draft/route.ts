import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { generateDraft } from "@/features/vendor-recruitment/service";

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, z.object({ leadId: z.string() }));
  return { draft: await generateDraft(actor, body.leadId) };
});
