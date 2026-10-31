import { api, parseJson } from "@/lib/http";
import { publicApplicationSchema, submitPublicApplication } from "@/features/vendor-acquisition/campaigns";
import { rateLimit } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";

export const POST = api(async ({ req, ip }) => {
  const rl = await rateLimit(`founding-apply:${ip}`, 8, 3600);
  if (!rl.allowed) throw new AppError("RATE_LIMITED", "Too many applications from this network. Try again later.");
  const body = await parseJson(req, publicApplicationSchema);
  const result = await submitPublicApplication({ ...body, campaignSlug: body.campaignSlug ?? "founding-50-vendors" }, { ip });
  return {
    ok: true,
    applicationId: result.application.id,
    message: "Thanks — we received your application. Our team will follow up using the contact details you provided.",
  };
}, { allowCrossOrigin: false });
