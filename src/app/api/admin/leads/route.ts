import { api, parseJson } from "@/lib/http";
import { addManualLead, manualLeadSchema } from "@/features/vendor-recruitment/service";

export const POST = api(async ({ actor, req }) => {
  const body = await parseJson(req, manualLeadSchema);
  const lead = await addManualLead(actor, body);
  return { lead, leadId: lead.id };
});
