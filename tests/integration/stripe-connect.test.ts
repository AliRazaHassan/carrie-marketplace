import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { getVendorBalance } from "@/features/payouts/service";
import { runConnectJobs, vendorConnectAction } from "@/features/payouts/connect-service";
import { setConnectProviderForTests, type ConnectProvider, type TransferInput, type TransferReceipt } from "@/lib/payments/connect";
import { actorOf, makeCategory, makeProduct, makeUser, makeVendor, resetDb } from "../fixtures/factory";
import { addToCart } from "@/features/cart/service";
import { createCheckout } from "@/features/checkout/service";
import { sandboxWebhook } from "../fixtures/payments";
import { requestRefund, decideRefund, reconcileRefunds } from "@/features/refunds/service";
import { setPaymentProviderForTests } from "@/lib/payments";
import { SandboxPaymentProvider } from "@/lib/payments/sandbox";
import { NextRequest } from "next/server";
import { createSession } from "@/lib/auth/sessions";
import { POST as connectRoute } from "@/app/api/vendor/connect/route";
import { POST as webhookRoute } from "@/app/api/webhooks/stripe-connect/route";

const accounts = new Map<string, string>();
const receipts = new Map<string, TransferReceipt>();
const reversals = new Map<string, string>();
let loseResponse = false;
let bankStatus = "pending";
const provider: ConnectProvider = {
  live: false,
  createAccount: vi.fn(async (vendorId) => { const id = `acct_${vendorId}`; accounts.set(id, vendorId); return id; }),
  account: vi.fn(async (id) => ({ id, vendorId: accounts.get(id) ?? "foreign", ready: true, payoutsEnabled: true })),
  onboarding: vi.fn(async () => "https://connect.stripe.com/setup/test"),
  dashboard: vi.fn(async () => "https://connect.stripe.com/express/test"),
  transfer: vi.fn(async (i: TransferInput) => {
    const r = { id: `tr_${i.id}`, destination: i.destination, amountCents: i.amountCents, currency: i.currency, live: false };
    receipts.set(i.id, r);
    if (loseResponse) throw new Error("Connection lost after Stripe accepted transfer");
    return r;
  }),
  findTransfer: vi.fn(async i => receipts.get(i.id) ?? null),
  reverse: vi.fn(async (_transfer, _amount, recoveryId) => { const id = `trr_${recoveryId}`; reversals.set(recoveryId, id); return id; }),
  findReversal: vi.fn(async (_transfer, id) => reversals.get(id) ?? null),
  bankPayouts: vi.fn(async account => [{ id: `po_${account}`, amountCents: 900, currency: "USD", status: bankStatus, arrivalAt: new Date(), failureCode: null }]),
  verifyEvent: vi.fn(),
};

beforeEach(async () => {
  await resetDb();
  // New accounting tables have no FKs so clear them explicitly in isolated test DB.
  await db.connectRecovery.deleteMany(); await db.connectTransfer.deleteMany(); await db.connectBankPayout.deleteMany();
  accounts.clear(); receipts.clear(); reversals.clear(); loseResponse = false; bankStatus = "pending";
  vi.clearAllMocks();
  vi.stubEnv("STRIPE_CONNECT_ENABLED", "true"); vi.stubEnv("STRIPE_CONNECT_AUTO_TRANSFERS", "true");
  setConnectProviderForTests(provider);
});
afterEach(() => { setConnectProviderForTests(null); setPaymentProviderForTests(null); vi.unstubAllEnvs(); });

async function eligibleVendor(eligible = true, future = false) {
  const v = await makeVendor();
  const id = `acct_${v.vendor.id}`; accounts.set(id, v.vendor.id);
  await db.vendor.update({ where: { id: v.vendor.id }, data: { stripeAccountId: id } });
  await db.vendorLedgerEntry.create({ data: { vendorId: v.vendor.id, type: "SALE", connectEligible: eligible,
    grossCents: 1000, commissionCents: 100, netCents: 900, dedupeKey: `qa:${v.vendor.id}`,
    availableAt: new Date(Date.now() + (future ? 86400000 : -1000)) } });
  return v;
}

it("blocks customers, suspended stores, and foreign connected accounts", async () => {
  const c = actorOf(await makeUser());
  await expect(vendorConnectAction(c, "onboard")).rejects.toMatchObject({ code: "FORBIDDEN" });
  const suspended = await makeVendor("SUSPENDED");
  await expect(vendorConnectAction(suspended.actor, "onboard")).rejects.toMatchObject({ code: "FORBIDDEN" });
  const v = await eligibleVendor(); accounts.set(`acct_${v.vendor.id}`, "another-vendor");
  await expect(vendorConnectAction(v.actor, "dashboard")).rejects.toMatchObject({ code: "CONFLICT" });
  await runConnectJobs(); expect(provider.transfer).not.toHaveBeenCalled();
});

it("creates server-owned onboarding and refuses mode mismatches", async () => {
  const v = await makeVendor();
  expect(await vendorConnectAction(v.actor, "onboard")).toEqual({ url: "https://connect.stripe.com/setup/test" });
  expect(provider.createAccount).toHaveBeenCalledWith(v.vendor.id, v.owner.email, "US");
  await db.vendor.update({ where: { id: v.vendor.id }, data: { stripeConnectLive: true } });
  await expect(vendorConnectAction(v.actor, "refresh")).rejects.toMatchObject({ code: "CONFLICT" });
});

it("excludes demo earnings, held earnings and unapproved vendors", async () => {
  await eligibleVendor(false); await eligibleVendor(true, true);
  const suspended = await eligibleVendor(); await db.vendor.update({ where: { id: suspended.vendor.id }, data: { status: "SUSPENDED" } });
  await runConnectJobs(); expect(provider.transfer).not.toHaveBeenCalled();
  expect(await db.connectTransfer.count()).toBe(0);
});

it("transfers each cleared vendor share once and distinguishes bank receipt", async () => {
  const a = await eligibleVendor(); const b = await eligibleVendor();
  await Promise.all([runConnectJobs(), runConnectJobs()]);
  await runConnectJobs();
  expect(provider.transfer).toHaveBeenCalledTimes(2);
  for (const v of [a, b]) {
    expect((await getVendorBalance(v.vendor.id)).availableCents).toBe(0);
    expect((await getVendorBalance(v.vendor.id)).paidOutCents).toBe(900);
    expect(await db.vendorLedgerEntry.count({ where: { vendorId: v.vendor.id, type: "PAYOUT" } })).toBe(1);
    expect((await db.connectBankPayout.findFirstOrThrow({ where: { vendorId: v.vendor.id } })).status).toBe("pending");
  }
  bankStatus = "paid"; await runConnectJobs();
  expect((await db.connectBankPayout.findFirstOrThrow({ where: { vendorId: a.vendor.id } })).status).toBe("paid");
  bankStatus = "failed"; await runConnectJobs();
  expect((await getVendorBalance(a.vendor.id)).paidOutCents).toBe(900);
  expect(provider.transfer).toHaveBeenCalledTimes(2);
});

it("keeps ambiguous funds reserved and reconciles without resending", async () => {
  const v = await eligibleVendor(); loseResponse = true;
  await runConnectJobs();
  expect((await db.connectTransfer.findFirstOrThrow()).status).toBe("REVIEW");
  expect((await getVendorBalance(v.vendor.id)).availableCents).toBe(0);
  expect((await getVendorBalance(v.vendor.id)).paidOutCents).toBe(0);
  await runConnectJobs(); await runConnectJobs();
  expect(provider.transfer).toHaveBeenCalledTimes(1);
  expect((await db.connectTransfer.findFirstOrThrow()).status).toBe("TRANSFERRED");
  expect((await getVendorBalance(v.vendor.id)).paidOutCents).toBe(900);
});

it("does not settle a mismatched provider receipt", async () => {
  await eligibleVendor();
  vi.mocked(provider.transfer).mockImplementationOnce(async i => ({ id: "tr_bad", destination: "acct_foreign", amountCents: i.amountCents, currency: "USD", live: false }));
  await runConnectJobs();
  expect((await db.connectTransfer.findFirstOrThrow()).status).toBe("REVIEW");
  expect(await db.vendorLedgerEntry.count({ where: { type: "PAYOUT" } })).toBe(0);
});

it("does not release or resend an unknown transfer without a matching Stripe record", async () => {
  const v = await eligibleVendor();
  vi.mocked(provider.transfer).mockImplementationOnce(async () => { throw new Error("Unknown provider result"); });
  await runConnectJobs(); await runConnectJobs(); await runConnectJobs();
  expect(provider.transfer).toHaveBeenCalledTimes(1);
  expect((await db.connectTransfer.findFirstOrThrow()).status).toBe("REVIEW");
  expect((await getVendorBalance(v.vendor.id)).reservedForPayoutsCents).toBe(900);
});

it("recovers transferred vendor funds after a processed refund exactly once", async () => {
  const admin = actorOf(await makeUser("ADMIN")); const buyer = actorOf(await makeUser());
  const v = await makeVendor(); const account = `acct_${v.vendor.id}`; accounts.set(account, v.vendor.id);
  await db.vendor.update({ where: { id: v.vendor.id }, data: { stripeAccountId: account } });
  const category = await makeCategory(); const p = await makeProduct(v.vendor.id, category.id);
  await addToCart({ userId: buyer.userId }, { variantId: p.variants[0].id, quantity: 1 });
  const checkout = await createCheckout(buyer, { idempotencyKey: "connect-refund-test", address: { fullName: "QA", line1: "1 Test St", city: "LA", region: "CA", postalCode: "90001", country: "US" } });
  await sandboxWebhook(checkout.orderId, "checkout.session.completed");
  // Explicit simulation of a captured Stripe payment; provider operations stay mocked.
  await db.payment.updateMany({ where: { orderId: checkout.orderId }, data: { provider: "stripe" } });
  await db.vendorLedgerEntry.updateMany({ where: { vendorId: v.vendor.id }, data: { connectEligible: true } });
  loseResponse = true;
  await runConnectJobs();
  loseResponse = false;
  expect((await db.connectTransfer.findFirstOrThrow()).status).toBe("REVIEW");
  const order = await db.order.findUniqueOrThrow({ where: { id: checkout.orderId }, include: { vendorOrders: { include: { items: true } } } });
  const vo = order.vendorOrders[0];
  const refund = await requestRefund(buyer, order.number, { vendorOrderId: vo.id, items: [{ orderItemId: vo.items[0].id, quantity: 1 }], reason: "Connect QA cancellation" });
  await decideRefund(admin, refund.id, { decision: "approve", restock: true });
  await runConnectJobs();
  expect((await db.refund.findUniqueOrThrow({ where: { id: refund.id } })).connectRecoveryPlanned).toBe(false);
  await runConnectJobs();
  expect(provider.reverse).toHaveBeenCalledTimes(1);
  expect((await getVendorBalance(v.vendor.id)).availableCents).toBe(0);
  expect((await getVendorBalance(v.vendor.id)).paidOutCents).toBe(0);
  expect(await db.vendorLedgerEntry.count({ where: { type: "PAYOUT_REVERSAL" } })).toBe(1);
});

it("enforces authentication, exact origin, strict input, link privacy and rate limits at the HTTP boundary", async () => {
  vi.stubEnv("APP_URL", "https://marketplace.test");
  const v = await eligibleVendor(); const session = await createSession(v.owner.id);
  const send = (body: object, origin = "https://marketplace.test", token = session.token) => connectRoute(new NextRequest("https://marketplace.test/api/vendor/connect", {
    method: "POST", headers: { host: "marketplace.test", origin, cookie: `mp_session=${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  }), { params: Promise.resolve({}) });
  expect((await send({ action: "dashboard" }, "https://marketplace.test", "invalid")).status).toBe(401);
  expect((await send({ action: "dashboard" }, "https://evil.test")).status).toBe(403);
  expect((await send({ action: "onboard", destination: "acct_attacker", vendorId: "other" })).status).toBe(422);
  const response = await send({ action: "dashboard" });
  expect(response.status).toBe(200); expect(response.headers.get("Cache-Control")).toBe("no-store");
  for (let i = 0; i < 8; i++) await send({ action: "refresh" });
  expect((await send({ action: "refresh" })).status).toBe(429);
});

it("deduplicates Connect wakeups, ignores unknown tenants and rejects mode mixing", async () => {
  const v = await eligibleVendor();
  const event = { id: "evt_connect_boundary", account: `acct_${v.vendor.id}`, type: "payout.paid", livemode: false };
  const send = () => webhookRoute(new NextRequest("https://marketplace.test/api/webhooks/stripe-connect", { method: "POST", headers: { "stripe-signature": "signed-test-fixture" }, body: "{}" }), { params: Promise.resolve({}) });
  vi.mocked(provider.verifyEvent).mockReturnValue(event as never);
  expect((await send()).status).toBe(200); expect((await send()).status).toBe(200);
  expect(await db.paymentEvent.count({ where: { provider: "stripe_connect" } })).toBe(1);
  vi.mocked(provider.verifyEvent).mockReturnValue({ ...event, id: "evt_unknown", account: "acct_unknown" } as never);
  expect(await (await send()).json()).toMatchObject({ ignored: true });
  vi.mocked(provider.verifyEvent).mockReturnValue({ ...event, livemode: true } as never);
  expect((await send()).status).toBe(400);
});

it("serializes concurrent refund requests and retains an ambiguous provider refund for review", async () => {
  const admin = actorOf(await makeUser("ADMIN")); const buyer = actorOf(await makeUser());
  const v = await makeVendor(); const category = await makeCategory(); const p = await makeProduct(v.vendor.id, category.id);
  await addToCart({ userId: buyer.userId }, { variantId: p.variants[0].id, quantity: 1 });
  const checkout = await createCheckout(buyer, { idempotencyKey: "ambiguous-refund-test", address: { fullName: "QA", line1: "1 Test St", city: "LA", region: "CA", postalCode: "90001", country: "US" } });
  await sandboxWebhook(checkout.orderId, "checkout.session.completed");
  const order = await db.order.findUniqueOrThrow({ where: { id: checkout.orderId }, include: { vendorOrders: { include: { items: true } } } });
  const vo = order.vendorOrders[0];
  const request = { vendorOrderId: vo.id, items: [{ orderItemId: vo.items[0].id, quantity: 1 }], reason: "Concurrent refund QA" };
  const attempts = await Promise.allSettled([requestRefund(buyer, order.number, request), requestRefund(buyer, order.number, request)]);
  expect(attempts.filter(r => r.status === "fulfilled")).toHaveLength(1);
  const refund = await db.refund.findFirstOrThrow();
  setPaymentProviderForTests(Object.assign(new SandboxPaymentProvider(), { refund: async () => { throw new Error("Response lost after provider acceptance"); } }));
  await expect(decideRefund(admin, refund.id, { decision: "approve" })).rejects.toMatchObject({ code: "PAYMENT_ERROR" });
  await db.refund.update({ where: { id: refund.id }, data: { processingExpiresAt: new Date(Date.now() - 1000) } });
  await reconcileRefunds();
  expect((await db.refund.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe("APPROVED");
  await expect(requestRefund(buyer, order.number, request)).rejects.toMatchObject({ code: "CONFLICT" });
  expect(await db.vendorLedgerEntry.count({ where: { type: "REFUND" } })).toBe(0);
});
