import { randomInt } from "node:crypto";
import { z } from "zod";
import { db, isUniqueViolation, type Tx } from "@/lib/db";
import type { Actor } from "@/lib/auth/actor";
import { requireActor } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { getConfiguredPaymentProvider, configuredStripePublishableKey } from "@/lib/payments";
import { resolveCommissionRate } from "@/features/commissions/engine";
import { appUrl } from "@/features/notifications/service";
import { getSettings } from "@/features/settings/service";
import { cancelPendingOrder } from "@/features/orders/service";
import { adjustVariantStock } from "@/lib/mysql-sql";
import { effectivePrice, priceOrder } from "./pricing";

export const addressSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the recipient's name").max(100),
  line1: z.string().trim().min(3, "Enter a street address").max(200),
  line2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().min(2, "Enter a city").max(100),
  region: z.string().trim().min(1, "Enter a state/region").max(100),
  postalCode: z.string().trim().min(2, "Enter a postal code").max(20),
  country: z.string().trim().length(2, "Use a 2-letter country code").toUpperCase(),
  phone: z.string().trim().max(30).optional().nullable(),
});

export const checkoutSchema = z.object({
  idempotencyKey: z.string().min(16).max(100),
  addressId: z.string().optional(),
  address: addressSchema.optional(),
  saveAddress: z.boolean().optional(),
});

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export function generateOrderNumber(): string {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `MP-${s}`;
}

type CheckoutResult = { orderId: string; orderNumber: string; checkoutUrl: string; clientSecret?: string; totalCents: number; reused: boolean };

/**
 * Creates a pending order from the customer's cart and a hosted checkout session.
 * Stock is reserved atomically (conditional decrement) inside the order transaction, so
 * concurrent checkouts can never oversell. Prices and commissions are computed here from
 * the database — never taken from the client.
 */
export async function createCheckout(actor: Actor | null, input: z.infer<typeof checkoutSchema>): Promise<CheckoutResult> {
  const user = requireActor(actor);
  const data = checkoutSchema.parse(input);

  const prior = await db.order.findUnique({ where: { idempotencyKey: data.idempotencyKey }, include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } } });
  if (prior) {
    if (prior.customerId !== user.userId) throw new AppError("CONFLICT", "Duplicate checkout request");
    if (prior.status === "CANCELLED" || prior.paymentStatus === "CANCELLED") {
      throw new AppError("CONFLICT", "This checkout was cancelled. Start checkout again from your cart.", { orderNumber: prior.number });
    }
    if (["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(prior.paymentStatus)) {
      throw new AppError("CONFLICT", "This order is already paid. Open your orders to view it.", { orderNumber: prior.number });
    }
    if (prior.status !== "PENDING_PAYMENT") {
      throw new AppError("CONFLICT", "This checkout can no longer be paid. Check your orders.", { orderNumber: prior.number });
    }
    if (prior.reservationExpiresAt.getTime() <= Date.now()) {
      throw new AppError("CONFLICT", "This checkout reservation expired. Start checkout again from your cart.", { orderNumber: prior.number });
    }
    const pay = prior.payments[0];
    if (!pay?.checkoutUrl || pay.status !== "CREATED") {
      throw new AppError("CONFLICT", "This checkout is no longer available. Open the order to retry payment, or start again from your cart.", { orderNumber: prior.number });
    }
    const embedded = pay.checkoutUrl.startsWith("/checkout/payment/") ? await getEmbeddedPayment(user, prior.number) : null;
    return { orderId: prior.id, orderNumber: prior.number, checkoutUrl: pay.checkoutUrl, clientSecret: embedded?.clientSecret, totalCents: prior.totalCents, reused: true };
  }

  let shippingAddress: z.infer<typeof addressSchema>;
  if (data.addressId) {
    const a = await db.address.findUnique({ where: { id: data.addressId } });
    if (!a || a.userId !== user.userId) throw notFound("Address");
    shippingAddress = { fullName: a.fullName, line1: a.line1, line2: a.line2, city: a.city, region: a.region, postalCode: a.postalCode, country: a.country, phone: a.phone };
  } else if (data.address) {
    shippingAddress = data.address;
  } else {
    throw new AppError("VALIDATION_FAILED", "Enter a shipping address");
  }

  const settings = await getSettings();
  const provider = (await getConfiguredPaymentProvider());

  let order;
  try {
    order = await db.$transaction(
      async (tx) => {
        const cart = await tx.cart.findUnique({
          where: { userId: user.userId },
          include: { items: { include: { variant: { include: { images: { take: 1, orderBy: { sortOrder: "asc" } }, product: { include: { vendor: true, category: true, images: { take: 1, orderBy: { sortOrder: "asc" } } } } } } } } },
        });
        if (!cart || cart.items.length === 0) throw new AppError("BAD_REQUEST", "Your cart is empty");

        const rules = await tx.commissionRule.findMany({ where: { isActive: true } });
        const lines = cart.items.map((it) => {
          const v = it.variant;
          const p = v.product;
          if (!v.isActive || p.status !== "PUBLISHED" || !["APPROVED", "ACTIVE"].includes(p.vendor.status) || !p.category.isActive) {
            throw new AppError("CONFLICT", `"${p.title}" is no longer available. Remove it from your cart to continue.`, { variantId: v.id });
          }
          if (user.vendorId && p.vendorId === user.vendorId) throw new AppError("FORBIDDEN", "You cannot purchase products from your own store");
          const rate = resolveCommissionRate(rules, p.vendorId, p.categoryId);
          return {
            pricing: { variantId: v.id, productId: p.id, vendorId: p.vendorId, categoryId: p.categoryId, unitPriceCents: effectivePrice(v), quantity: it.quantity, commissionRateBps: rate.rateBps },
            snapshot: { title: p.title, variant: v.name, sku: v.sku, image: v.images[0]?.url ?? p.images[0]?.url ?? null },
          };
        });

        const priced = priceOrder(lines.map((l) => l.pricing), {
          shippingFlatPerVendorCents: settings.shippingFlatPerVendorCents,
          freeShippingThresholdCents: settings.freeShippingThresholdCents,
          taxRateBps: settings.taxRateBps,
        });

        // Reserve stock in a stable order to avoid deadlocks between concurrent checkouts.
        const sorted = [...lines].sort((a, b) => a.pricing.variantId.localeCompare(b.pricing.variantId));
        const shortages: { variantId: string; title: string; available: number }[] = [];
        const stockAfter = new Map<string, number>();
        for (const l of sorted) {
          const next = await adjustVariantStock(tx, l.pricing.variantId, -l.pricing.quantity, {
            requireStockAtLeast: l.pricing.quantity,
          });
          if (next == null) {
            const cur = await tx.productVariant.findUnique({ where: { id: l.pricing.variantId }, select: { stock: true } });
            shortages.push({ variantId: l.pricing.variantId, title: `${l.snapshot.title} (${l.snapshot.variant})`, available: cur?.stock ?? 0 });
          } else {
            stockAfter.set(l.pricing.variantId, next);
          }
        }
        if (shortages.length) {
          throw new AppError("OUT_OF_STOCK", `Not enough stock for ${shortages.map((s) => `${s.title} — ${s.available} left`).join("; ")}`, { shortages });
        }

        let number = generateOrderNumber();
        for (let i = 0; i < 5 && (await tx.order.findUnique({ where: { number }, select: { id: true } })); i++) number = generateOrderNumber();

        const created = await tx.order.create({
          data: {
            number,
            customerId: user.userId,
            email: user.email,
            currency: settings.currency,
            subtotalCents: priced.subtotalCents,
            shippingCents: priced.shippingCents,
            taxCents: priced.taxCents,
            totalCents: priced.totalCents,
            taxRateBps: settings.taxRateBps,
            shippingAddress,
            idempotencyKey: data.idempotencyKey,
            reservationExpiresAt: new Date(Date.now() + settings.reservationMinutes * 60_000),
          },
        });

        for (const g of priced.groups) {
          const vo = await tx.vendorOrder.create({
            data: {
              orderId: created.id,
              vendorId: g.vendorId,
              subtotalCents: g.subtotalCents,
              shippingCents: g.shippingCents,
              taxCents: g.taxCents,
              commissionCents: g.commissionCents,
              vendorEarningsCents: g.vendorEarningsCents,
            },
          });
          for (const pl of g.lines) {
            const src = lines.find((l) => l.pricing.variantId === pl.variantId)!;
            await tx.orderItem.create({
              data: {
                orderId: created.id,
                vendorOrderId: vo.id,
                productId: pl.productId,
                variantId: pl.variantId,
                titleSnapshot: src.snapshot.title,
                variantSnapshot: src.snapshot.variant,
                skuSnapshot: src.snapshot.sku,
                imageSnapshot: src.snapshot.image,
                unitPriceCents: pl.unitPriceCents,
                quantity: pl.quantity,
                lineTotalCents: pl.lineTotalCents,
                commissionRateBps: pl.commissionRateBps,
                commissionCents: pl.commissionCents,
                vendorEarningsCents: pl.vendorEarningsCents,
              },
            });
            await tx.inventoryMovement.create({
              data: {
                variantId: pl.variantId,
                delta: -pl.quantity,
                stockAfter: stockAfter.get(pl.variantId) ?? 0,
                reason: "ORDER_RESERVED",
                referenceType: "Order",
                referenceId: created.id,
                actorId: user.userId,
              },
            });
          }
        }

        if (data.saveAddress && data.address) await saveAddressForUser(tx, user.userId, data.address);
        // Keep cart until payment session starts successfully so a provider failure can restore the bag (audit F02).
        await audit(tx, user, "order.create", "Order", created.id, { number, totalCents: priced.totalCents });
        return { ...created, priced, lines, cartId: cart.id };
      },
      { timeout: 20_000 },
    );
  } catch (err) {
    if (isUniqueViolation(err)) {
      const again = await db.order.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
      if (again) throw new AppError("CONFLICT", "This checkout is already being processed. Check your orders.");
    }
    throw err;
  }

  try {
    const session = await startPaymentSession(order.id, 1);
    await db.cartItem.deleteMany({ where: { cartId: order.cartId } });
    return { orderId: order.id, orderNumber: order.number, checkoutUrl: session.checkoutUrl, clientSecret: session.clientSecret, totalCents: order.totalCents, reused: false };
  } catch (err) {
    logger.error("checkout_payment_session_failed", { orderId: order.id, provider: provider.name, message: err instanceof Error ? err.message : String(err) });
    await cancelPendingOrder(order.id, "Payment provider unavailable at checkout", null);
    if (err instanceof AppError) throw err;
    throw new AppError("PAYMENT_ERROR", "We couldn't start payment. Your cart is unchanged and you were not charged. Please try again.");
  }
}

async function saveAddressForUser(tx: Tx, userId: string, a: z.infer<typeof addressSchema>) {
  const count = await tx.address.count({ where: { userId } });
  await tx.address.create({ data: { userId, ...a, line2: a.line2 ?? null, phone: a.phone ?? null, isDefault: count === 0 } });
}

/** Creates a provider checkout session for a pending order and records the Payment. */
export async function startPaymentSession(orderId: string, attempt: number) {
  const provider = (await getConfiguredPaymentProvider());
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  const lines = order.items.map((i) => ({ name: `${i.titleSnapshot} — ${i.variantSnapshot}`, unitAmountCents: i.unitPriceCents, quantity: i.quantity }));
  if (order.shippingCents > 0) lines.push({ name: "Shipping", unitAmountCents: order.shippingCents, quantity: 1 });
  if (order.taxCents > 0) lines.push({ name: "Tax", unitAmountCents: order.taxCents, quantity: 1 });
  const session = await provider.createCheckout({
    orderId: order.id,
    orderNumber: order.number,
    amountCents: order.totalCents,
    currency: order.currency,
    customerEmail: order.email,
    lines,
    successUrl: appUrl(`/account/orders/${order.number}?paid=1`),
    cancelUrl: appUrl(`/account/orders/${order.number}?cancelled=1`),
    expiresAt: order.reservationExpiresAt,
    idempotencyKey: `checkout:${order.id}:${attempt}`,
  });
  try {
    await db.payment.create({
      data: { orderId: order.id, provider: provider.name, providerRef: session.providerRef, checkoutUrl: session.checkoutUrl, amountCents: order.totalCents, currency: order.currency },
    });
  } catch (err) {
    // A hosted session must not remain payable without a matching local payment record.
    try {
      await provider.cancelCheckout(session.providerRef);
    } catch {
      logger.error("checkout_unrecorded_session_expire_failed", { orderId: order.id, provider: provider.name, providerRef: session.providerRef });
    }
    throw err;
  }
  return session;
}

export async function retryPayment(actor: Actor | null, orderNumber: string) {
  const user = requireActor(actor);
  const order = await db.order.findUnique({ where: { number: orderNumber }, include: { payments: true } });
  if (!order || order.customerId !== user.userId) throw notFound("Order");
  if (order.status !== "PENDING_PAYMENT" || !["PENDING", "FAILED"].includes(order.paymentStatus)) throw new AppError("CONFLICT", "This order is not awaiting payment");
  if (order.reservationExpiresAt.getTime() < Date.now() + 60_000) throw new AppError("CONFLICT", "This order's reservation has expired. Please place a new order.");
  const provider = (await getConfiguredPaymentProvider());
  for (const p of order.payments.filter((p) => p.status === "CREATED")) {
    await provider.cancelCheckout(p.providerRef);
    await db.payment.update({ where: { id: p.id }, data: { status: "EXPIRED" } });
  }
  return startPaymentSession(order.id, order.payments.length + 1);
}


/** Only the signed-in order owner may retrieve its ephemeral Stripe form secret. */
export async function getEmbeddedPayment(actor: Actor | null, number: string) {
  const user = requireActor(actor);
  const order = await db.order.findUnique({ where: { number }, include: { payments: { orderBy: { createdAt: "desc" } } } });
  if (!order || order.customerId !== user.userId) throw notFound("Order");
  if (order.status !== "PENDING_PAYMENT" || !["PENDING", "FAILED"].includes(order.paymentStatus) || order.reservationExpiresAt <= new Date()) throw new AppError("CONFLICT", "This order is no longer awaiting payment. Open your order for its current status.");
  const payment = order.payments.find(p => p.provider === "stripe" && p.status === "CREATED" && p.checkoutUrl?.startsWith("/checkout/payment/"));
  const provider = await getConfiguredPaymentProvider();
  const publishableKey = await configuredStripePublishableKey();
  if (!payment || !provider.embeddedSession || !publishableKey) throw new AppError("CONFLICT", "This payment form is unavailable. Open your order to retry payment.");
  const clientSecret = await provider.embeddedSession(payment.providerRef, order.id, order.totalCents, order.currency);
  return { order, clientSecret, publishableKey };
}
