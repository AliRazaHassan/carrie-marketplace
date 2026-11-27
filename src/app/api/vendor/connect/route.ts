import { z } from "zod";
import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { appUrl } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { requireOperatingVendor } from "@/lib/auth/actor";
import { enforceRateLimit } from "@/lib/rate-limit";
import { vendorConnectAction } from "@/features/payouts/connect-service";

export const POST = api(async ({ req, actor }) => {
  const v = requireOperatingVendor(actor);
  if (req.headers.get("origin") !== new URL(appUrl()).origin) throw new AppError("FORBIDDEN", "Same-origin request required");
  await enforceRateLimit(`connect:${v.userId}`, 10, 600);
  const { action } = await parseJson(req, z.object({ action: z.enum(["onboard", "refresh", "dashboard"]) }).strict());
  try {
    const result = await vendorConnectAction(v, action);
    if ("url" in result && result.url) {
      const url = new URL(result.url);
      if (url.protocol !== "https:" || !["connect.stripe.com", "dashboard.stripe.com"].includes(url.hostname))
        throw new AppError("INTEGRATION_UNAVAILABLE", "Unexpected Stripe redirect");
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("INTEGRATION_UNAVAILABLE", "Stripe Connect setup is unavailable. Contact marketplace support.");
  }
});
