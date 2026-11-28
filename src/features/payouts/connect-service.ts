import type { ConnectTransfer } from "@prisma/client";

import { db, type Tx } from "@/lib/db";
import { requireOperatingVendor, type Actor } from "@/lib/auth/actor";
import { AppError } from "@/lib/errors";
import { appUrl } from "@/lib/env";
import { audit } from "@/lib/audit";
import { ConnectTransferRejected, configuredAutoTransfers, configuredConnectEnabled, getConfiguredConnectProvider, type TransferInput, type TransferReceipt } from "@/lib/payments/connect";
import { getVendorBalance } from "./service";
import { getSettings } from "@/features/settings/service";
import { reconcileRefunds } from "@/features/refunds/service";

const vendorTransaction = <T>(fn: (tx: Tx) => Promise<T>) => db.$transaction(fn, { isolationLevel: "ReadCommitted", timeout: 20000 });


const OPEN = ["PENDING", "PROCESSING", "REVIEW"];
async function lock(tx: Tx, id: string) { await tx.$queryRaw`SELECT id FROM Vendor WHERE id = ${id} FOR UPDATE`; }
function conflict(message: string): never { throw new AppError("CONFLICT", message); }

/** Account ids, destination and return URLs are exclusively server selected. */
export async function vendorConnectAction(actor: Actor | null, action: "onboard" | "refresh" | "dashboard") {
  const v = requireOperatingVendor(actor);
  const provider = (await getConfiguredConnectProvider());
  let vendor = await db.vendor.findUniqueOrThrow({ where: { id: v.vendorId } });
  if (vendor.ownerId !== v.userId || !["ACTIVE", "APPROVED"].includes(vendor.status))
    throw new AppError("FORBIDDEN", "Store is not eligible for payouts");
  if (vendor.stripeAccountId && vendor.stripeConnectLive !== provider.live) conflict("Stripe account mode mismatch. Contact support.");
  if (!vendor.stripeAccountId) {
    if (action !== "onboard") conflict("Connect your Stripe account first");
    // Idempotent per vendor. No KYC/bank details or accepted service agreements are sent by us.
    const id = await provider.createAccount(vendor.id, v.email, vendor.country || "US");
    await db.vendor.updateMany({ where: { id: vendor.id, stripeAccountId: null }, data: { stripeAccountId: id, stripeConnectLive: provider.live } });
    vendor = await db.vendor.findUniqueOrThrow({ where: { id: vendor.id } });
    await audit(db, v, "connect.account_created", "Vendor", vendor.id, { live: provider.live });
  }
  const account = await provider.account(vendor.stripeAccountId!);
  if (account.id !== vendor.stripeAccountId || account.vendorId !== vendor.id) conflict("Stripe account ownership mismatch");
  await db.vendor.update({ where: { id: vendor.id }, data: { stripePayoutsEnabled: account.payoutsEnabled,
    stripeTransfersEnabled: account.ready, stripeConnectCheckedAt: new Date() } });
  if (action === "refresh") return { connected: true, ready: account.ready, live: provider.live };
  const url = action === "dashboard" ? await provider.dashboard(account.id)
    : await provider.onboarding(account.id, `${appUrl()}/vendor/earnings?connect=return`);
  // The short-lived sensitive link is returned only to the authenticated owner, never logged.
  return { url };
}

function input(t: ConnectTransfer): TransferInput { return { id: t.id, vendorId: t.vendorId, destination: t.destination, amountCents: t.amountCents, currency: t.currency }; }
function verify(t: ConnectTransfer, receipt: TransferReceipt) {
  if (receipt.destination !== t.destination || receipt.amountCents !== t.amountCents || receipt.currency !== t.currency || receipt.live !== t.live)
    conflict("Stripe transfer response mismatch");
}
async function settleTransfer(t: ConnectTransfer, receipt: TransferReceipt) {
  verify(t, receipt);
  return vendorTransaction(async tx => {
    await lock(tx, t.vendorId);
    const fresh = await tx.connectTransfer.findUniqueOrThrow({ where: { id: t.id } });
    if (fresh.status === "TRANSFERRED") return;
    if (!["PROCESSING", "REVIEW"].includes(fresh.status)) conflict("Transfer is not awaiting settlement");
    await tx.vendorLedgerEntry.create({ data: { vendorId: t.vendorId, type: "PAYOUT", connectEligible: true, grossCents: 0, commissionCents: 0,
      netCents: -t.amountCents, availableAt: new Date(), dedupeKey: `connect:${t.id}`, memo: `Transferred to Stripe · ${receipt.id}` } });
    await tx.connectTransfer.update({ where: { id: t.id }, data: { status: "TRANSFERRED", providerRef: receipt.id, lastError: null } });
    await audit(tx, null, "connect.transferred", "ConnectTransfer", t.id, { amountCents: t.amountCents, live: t.live });
  });
}

export async function processConnectTransfer(id: string) {
  const provider = (await getConfiguredConnectProvider());
  // Reservation is durable before provider I/O. Never cancel/release an ambiguous transfer.
  const claimed = await vendorTransaction(async tx => {
    const t = await tx.connectTransfer.findUniqueOrThrow({ where: { id } });
    await lock(tx, t.vendorId);
    const vendor = await tx.vendor.findUniqueOrThrow({ where: { id: t.vendorId } });
    if (t.status !== "PENDING") return null;
    if (t.live !== provider.live || vendor.stripeConnectLive !== provider.live || vendor.stripeAccountId !== t.destination)
      conflict("Stripe destination or mode mismatch");
    if (!["ACTIVE", "APPROVED"].includes(vendor.status)) return null;
    // Includes this reservation; negative means refunds have reduced the balance.
    if ((await getVendorBalance(vendor.id, tx)).availableCents < 0) {
      await tx.connectTransfer.update({ where: { id }, data: { status: "CANCELLED", lastError: "Balance changed before transfer" } });
      return null;
    }
    const changed = await tx.connectTransfer.updateMany({ where: { id, status: "PENDING" }, data: { status: "PROCESSING", attemptedAt: new Date() } });
    return changed.count ? t : null;
  });
  if (!claimed) return;
  try {
    const a = await provider.account(claimed.destination);
    if (a.id !== claimed.destination || a.vendorId !== claimed.vendorId || !a.ready) conflict("Stripe account is not ready for payouts");
    const result = await provider.transfer(input(claimed));
    await settleTransfer(claimed, result);
  } catch (err) {
    // Even a timeout can mean Stripe moved money. Reconcile rather than retrying a new transfer.
    await db.connectTransfer.updateMany({ where: { id, status: "PROCESSING" }, data: {
      status: err instanceof ConnectTransferRejected ? "FAILED" : "REVIEW",
      lastError: err instanceof ConnectTransferRejected ? "Stripe rejected this transfer. No transfer recorded; automatic retry will use a new intent." : "Transfer needs reconciliation. Funds remain reserved." } });
  }
}

async function planRecovery(refundId: string) {
  await vendorTransaction(async tx => {
    const r = await tx.refund.findUniqueOrThrow({ where: { id: refundId }, include: { vendorOrder: true } });
    if (!r.vendorOrder || r.status !== "PROCESSED") return;
    await lock(tx, r.vendorOrder.vendorId);
    const fresh = await tx.refund.findUniqueOrThrow({ where: { id: refundId } });
    if (fresh.connectRecoveryPlanned) return;
    // A transfer with an unknown outcome may already have moved these funds.
    // Reconcile it first, otherwise marking recovery planned would miss it forever.
    if (await tx.connectTransfer.count({ where: { vendorId: r.vendorOrder.vendorId, status: { in: OPEN } } })) return;
    let left = r.vendorDebitCents;
    const transfers = await tx.connectTransfer.findMany({ where: { vendorId: r.vendorOrder.vendorId, status: "TRANSFERRED" }, orderBy: { createdAt: "asc" } });
    for (const t of transfers) {
      if (!left) break;
      const reserved = await tx.connectRecovery.aggregate({ where: { transferId: t.id }, _sum: { amountCents: true } });
      const amount = Math.min(left, t.amountCents - (reserved._sum.amountCents ?? 0));
      if (amount <= 0) continue;
      await tx.connectRecovery.create({ data: { vendorId: t.vendorId, refundId, transferId: t.id, amountCents: amount } });
      left -= amount;
    }
    await tx.refund.update({ where: { id: refundId }, data: { connectRecoveryPlanned: true } });
  });
}

async function settleRecovery(id: string, providerRef: string) {
  await vendorTransaction(async tx => {
    const r = await tx.connectRecovery.findUniqueOrThrow({ where: { id } });
    await lock(tx, r.vendorId);
    const fresh = await tx.connectRecovery.findUniqueOrThrow({ where: { id } });
    if (fresh.status === "SUCCEEDED") return;
    await tx.vendorLedgerEntry.create({ data: { vendorId: r.vendorId, type: "PAYOUT_REVERSAL", connectEligible: true, grossCents: 0, commissionCents: 0,
      netCents: r.amountCents, refundId: r.refundId, dedupeKey: `connect-recovery:${id}`, availableAt: new Date(), memo: `Stripe transfer recovered · ${providerRef}` } });
    await tx.connectRecovery.update({ where: { id }, data: { status: "SUCCEEDED", providerRef } });
    await audit(tx, null, "connect.recovered", "ConnectRecovery", id, { amountCents: r.amountCents });
  });
}

async function processRecovery(id: string) {
  const provider = (await getConfiguredConnectProvider());
  const r = await db.connectRecovery.findUniqueOrThrow({ where: { id } });
  const t = await db.connectTransfer.findUniqueOrThrow({ where: { id: r.transferId } });
  if (t.live !== provider.live || !t.providerRef) return;
  if (r.status === "REVIEW" || (r.status === "PROCESSING" && r.attemptedAt && r.attemptedAt.getTime() < Date.now() - 300000)) {
    const existing = await provider.findReversal(t.providerRef, r.id, r.amountCents);
    if (existing) await settleRecovery(id, existing);
    return;
  }
  if (r.status !== "PENDING") return;
  const claimed = await db.connectRecovery.updateMany({ where: { id, status: "PENDING" }, data: { status: "PROCESSING", attemptedAt: new Date() } });
  if (!claimed.count) return;
  try { await settleRecovery(id, await provider.reverse(t.providerRef, r.amountCents, id)); }
  catch { await db.connectRecovery.updateMany({ where: { id, status: "PROCESSING" }, data: { status: "REVIEW" } }); }
}

/** Runs on startup and every minute. DB journals/locks make overlapping instances safe. */
export async function runConnectJobs() {
  if (!(await configuredConnectEnabled())) return { enabled: false };
  const provider = (await getConfiguredConnectProvider());
  await reconcileRefunds();
  const refunds = await db.refund.findMany({ where: { status: "PROCESSED", vendorOrderId: { not: null }, connectRecoveryPlanned: false }, take: 25 });
  for (const r of refunds) await planRecovery(r.id);
  const recoveries = await db.connectRecovery.findMany({ where: { status: { in: OPEN } }, take: 25 });
  for (const r of recoveries) { try { await processRecovery(r.id); } catch { /* journal retained for next reconciliation */ } }
  const uncertain = await db.connectTransfer.findMany({ where: { live: provider.live, OR: [{ status: "REVIEW" }, { status: "PROCESSING", attemptedAt: { lt: new Date(Date.now() - 300000) } }] }, take: 25 });
  for (const t of uncertain) {
    try { const receipt = await provider.findTransfer(input(t)); if (receipt) await settleTransfer(t, receipt); }
    catch { /* keep funds reserved and require support review */ }
  }
  if (!(await configuredAutoTransfers())) return { enabled: true, automatic: false };
  const vendors = await db.vendor.findMany({ where: { status: { in: ["ACTIVE", "APPROVED"] }, stripeAccountId: { not: null }, stripeConnectLive: provider.live }, take: 25, orderBy: { stripeConnectCheckedAt: "asc" } });
  let transferred = 0;
  for (const v of vendors) {
    try {
      const a = await provider.account(v.stripeAccountId!);
      if (a.id !== v.stripeAccountId || a.vendorId !== v.id) continue;
      await db.vendor.update({ where: { id: v.id }, data: { stripeTransfersEnabled: a.ready, stripePayoutsEnabled: a.payoutsEnabled, stripeConnectCheckedAt: new Date() } });
      // Poll Stripe as well as accepting signed webhook wakeups, so missed events heal.
      for (const p of await provider.bankPayouts(a.id)) {
        const data = { vendorId: v.id, accountId: a.id, live: provider.live, amountCents: p.amountCents, currency: p.currency, status: p.status, arrivalAt: p.arrivalAt, failureCode: p.failureCode };
        await db.connectBankPayout.upsert({ where: { id: p.id }, create: { id: p.id, ...data }, update: data });
      }
      if (!a.ready) continue;
      const t = await vendorTransaction(async tx => {
        await lock(tx, v.id);
        const fresh = await tx.vendor.findUniqueOrThrow({ where: { id: v.id } });
        if (!["ACTIVE", "APPROVED"].includes(fresh.status) || fresh.stripeAccountId !== a.id) return null;
        if (await tx.connectTransfer.count({ where: { vendorId: v.id, status: { in: OPEN } } })) return null;
        if (await tx.connectRecovery.count({ where: { vendorId: v.id, status: { not: "SUCCEEDED" } } })) return null;
        // Refund provider work must settle before any new outbound transfer.
        if (await tx.refund.count({ where: { vendorOrder: { vendorId: v.id }, OR: [{ status: { in: ["REQUESTED", "APPROVED"] } }, { status: "PROCESSED", connectRecoveryPlanned: false }] } })) return null;
        const balance = await getVendorBalance(v.id, tx);
        const settings = await getSettings(tx);
        const eligible = await tx.vendorLedgerEntry.aggregate({ where: { vendorId: v.id, connectEligible: true, availableAt: { lte: new Date() } }, _sum: { netCents: true } });
        const amountCents = Math.min(balance.availableCents, eligible._sum.netCents ?? 0, 99999999);
        if (amountCents < settings.minimumPayoutCents || amountCents <= 0) return null;
        return tx.connectTransfer.create({ data: { vendorId: v.id, destination: a.id, live: provider.live, amountCents, currency: settings.currency } });
      });
      if (t) { await processConnectTransfer(t.id); transferred++; }
    } catch { /* one vendor cannot block other vendors; durable pending work is retained */ }
    finally {
      // Rotate even broken accounts so a batch of failing vendors cannot starve others.
      await db.vendor.updateMany({ where: { id: v.id }, data: { stripeConnectCheckedAt: new Date() } });
    }
  }
  // Resume intents committed before a process restart without creating a new one.
  for (const t of await db.connectTransfer.findMany({ where: { live: provider.live, status: "PENDING" }, take: 25 })) await processConnectTransfer(t.id);
  return { enabled: true, automatic: true, attempted: transferred };
}
