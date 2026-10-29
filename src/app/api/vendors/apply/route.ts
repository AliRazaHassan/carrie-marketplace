import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { setSessionCookie } from "@/lib/cookies";
import { applyAsVendor, vendorApplicationSchema } from "@/features/vendors/service";

export const POST = api(async ({ req, actor, ip }) => {
  await enforceRateLimit(`vendor-apply:${ip}`, 5, 3600, "Too many applications from this network. Try again later.");
  const input = await parseJson(req, vendorApplicationSchema);
  const { vendor, session } = await applyAsVendor(actor, input, { ip, userAgent: req.headers.get("user-agent") });
  const res = NextResponse.json({ vendor: { id: vendor.id, slug: vendor.slug, status: vendor.status } }, { status: 201 });
  setSessionCookie(res, session.token);
  return res;
});
