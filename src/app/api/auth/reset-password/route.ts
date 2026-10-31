import { NextResponse } from "next/server";
import { api, parseJson } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { resetPasswordSchema, resetPasswordWithToken } from "@/features/auth/service";

export const POST = api(async ({ req, ip }) => {
  await enforceRateLimit(`reset:${ip}`, 15, 3600, "Too many password reset attempts. Please wait and try again.");
  const input = await parseJson(req, resetPasswordSchema);
  await resetPasswordWithToken(input, { ip });
  return NextResponse.json({ ok: true, message: "Password updated. You can sign in with your new password." });
});
