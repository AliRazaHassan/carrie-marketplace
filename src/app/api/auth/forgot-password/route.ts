import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { forgotPasswordSchema, requestPasswordReset } from "@/features/auth/service";

export const POST = api(async ({ req, ip }) => {
  await enforceRateLimit(`forgot:${ip}`, 8, 3600, "Too many reset requests. Please wait and try again.");
  const input = await parseJson(req, forgotPasswordSchema);
  await enforceRateLimit(`forgot-email:${input.email}`, 5, 3600, "Too many reset requests for this email. Please wait and try again.");
  const result = await requestPasswordReset(input, { ip });
  return NextResponse.json(result);
});
