import { api, parseJson } from "@/lib/http";
import { addManualLead, manualLeadSchema } from "@/features/vendor-recruitment/service";

export const POST = api(async ({ req, actor }) => ({ lead: await addManualLead(actor, await parseJson(req, manualLeadSchema)) }));
