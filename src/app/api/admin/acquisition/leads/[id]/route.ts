import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import {
  addLeadTask,
  completeLeadTask,
  leadPatchSchema,
  patchLead,
  setContactPermission,
  suppressContact,
  taskSchema,
} from "@/features/vendor-acquisition/crm";
import { permissionSchema } from "@/features/vendor-acquisition/compliance";
import { startOnboarding } from "@/features/vendor-acquisition/onboarding";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("patch") }).merge(leadPatchSchema),
  z.object({ action: z.literal("task") }).merge(taskSchema),
  z.object({ action: z.literal("complete_task"), taskId: z.string() }),
  z.object({ action: z.literal("permission") }).merge(permissionSchema),
  z.object({
    action: z.literal("suppress"),
    channel: z.enum(["EMAIL", "WHATSAPP", "PHONE", "SMS", "OTHER"]),
    value: z.string(),
    reason: z.string(),
  }),
  z.object({
    action: z.literal("start_onboarding"),
    partnershipModel: z.enum(["MARKETPLACE_SELLER", "SUPPLIER_FULFILLED", "UNDECIDED"]).optional(),
  }),
]);

export const POST = api<{ id: string }>(async ({ actor, req, params }) => {
  const body = await parseJson(req, schema);
  if (body.action === "patch") {
    const { action: _a, ...rest } = body;
    void _a;
    return { lead: await patchLead(actor, params.id, rest) };
  }
  if (body.action === "task") {
    const { action: _a, ...rest } = body;
    void _a;
    return { task: await addLeadTask(actor, params.id, rest) };
  }
  if (body.action === "complete_task") {
    await completeLeadTask(actor, body.taskId);
    return { ok: true };
  }
  if (body.action === "permission") {
    const { action: _a, ...rest } = body;
    void _a;
    return { permission: await setContactPermission(actor, params.id, rest) };
  }
  if (body.action === "suppress") {
    return {
      suppression: await suppressContact(actor, {
        channel: body.channel,
        value: body.value,
        reason: body.reason,
        leadId: params.id,
      }),
    };
  }
  return startOnboarding(actor, params.id, { partnershipModel: body.partnershipModel });
});
