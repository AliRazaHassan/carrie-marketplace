import { api, parseJson } from "@/lib/http";
import { changeVendorStatus, vendorStatusChangeSchema } from "@/features/vendors/service";

export const PATCH = api<{ id: string }>(async ({ req, actor, params, ip }) => changeVendorStatus(actor, params.id, await parseJson(req, vendorStatusChangeSchema), ip));
