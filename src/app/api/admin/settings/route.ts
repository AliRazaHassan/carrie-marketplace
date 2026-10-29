import { api, parseJson } from "@/lib/http";
import { settingsUpdateSchema, updateSettings } from "@/features/settings/service";

export const PATCH = api(async ({ req, actor }) => ({ settings: await updateSettings(actor, await parseJson(req, settingsUpdateSchema)) }));
