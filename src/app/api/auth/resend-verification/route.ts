import { requireRole } from "@/lib/auth/actor";
import { db } from "@/lib/db";
import { getConfiguredEmailProvider } from "@/lib/email";
import { AppError } from "@/lib/errors";
import { api } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rate-limit";
import { queueEmailVerification } from "@/features/auth/email-verification";
import { getSettings } from "@/features/settings/service";

export const POST = api(async ({ actor }) => {
  const customer = requireRole(actor, "CUSTOMER");
  if (!(await getConfiguredEmailProvider()).configured) throw new AppError("INTEGRATION_UNAVAILABLE", "Email delivery is currently unavailable.");
  await enforceRateLimit(`resend-verification:${customer.userId}`, 3, 3600);
  const settings = await getSettings();
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({ where: { id: customer.userId } });
    if (user.emailVerifiedAt) return { ok: true, message: "Your email is already verified." };
    await queueEmailVerification(tx, user, settings.marketplaceName);
    return { ok: true, message: "A new verification link has been queued." };
  });
});

