import { verifyCustomerEmail, verificationSchema } from "@/features/auth/email-verification";
import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";

export const POST = api(async ({ req, ip }) => {
  await enforceRateLimit(`verify-email:${ip}`, 20, 3600);
  const { token } = await parseJson(req, verificationSchema);
  await verifyCustomerEmail(token);
  return { ok: true };
});
