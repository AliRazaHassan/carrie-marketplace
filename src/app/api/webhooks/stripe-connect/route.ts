import { api } from "@/lib/http";
import { db, isUniqueViolation } from "@/lib/db";
import { getConnectProvider } from "@/lib/payments/connect";
import { AppError } from "@/lib/errors";

export const POST = api(async ({ req }) => {
  const raw = await req.text();
  if (raw.length > 262144) throw new AppError("BAD_REQUEST", "Webhook too large");
  const provider = getConnectProvider();
  const e = provider.verifyEvent(raw, req.headers.get("stripe-signature") ?? "");
  if (e.livemode !== provider.live) throw new AppError("BAD_REQUEST", "Webhook mode mismatch");
  const supported = ["account.updated", "payout.created", "payout.updated", "payout.paid", "payout.failed", "payout.canceled"];
  if (!e.account || !supported.includes(e.type)) return { received: true, ignored: true };
  const vendor = await db.vendor.findUnique({ where: { stripeAccountId: e.account } });
  if (!vendor || vendor.stripeConnectLive !== e.livemode) return { received: true, ignored: true };
  try {
    await db.$transaction(async tx => {
      await tx.paymentEvent.create({ data: { provider: "stripe_connect", eventId: e.id, type: e.type,
        payload: { account: e.account! }, outcome: "refresh_queued", processedAt: new Date() } });
      // Poll authoritative Stripe state, never trust event arrival order or client parameters.
      await tx.vendor.update({ where: { id: vendor.id }, data: { stripeConnectCheckedAt: new Date(0) } });
    });
  } catch (err) { if (!isUniqueViolation(err)) throw err; }
  return { received: true };
}, { allowCrossOrigin: true });
