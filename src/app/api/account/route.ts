import { z } from "zod";
import { api, parseJson } from "@/lib/http";
import { requireActor } from "@/lib/auth/actor";
import { changePassword, changePasswordSchema } from "@/features/auth/service";
import { markNotificationsRead, updateProfile } from "@/features/account/service";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("profile"), name: z.string(), phone: z.string().nullable().optional() }),
  z.object({ action: z.literal("password") }).merge(changePasswordSchema),
  z.object({ action: z.literal("notifications_read") }),
]);

export const PATCH = api(async ({ req, actor }) => {
  const user = requireActor(actor);
  const body = await parseJson(req, schema);
  if (body.action === "profile") await updateProfile(user, body);
  else if (body.action === "password") await changePassword(user.userId, body, user.sessionId);
  else await markNotificationsRead(user);
  return { ok: true };
});
