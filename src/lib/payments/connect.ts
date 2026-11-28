import Stripe from "stripe";
import { AppError } from "@/lib/errors";
import { managedIntegration } from "@/lib/integration-runtime";

export type ConnectAccount = { id: string; vendorId: string; ready: boolean; payoutsEnabled: boolean };
export type TransferInput = { id: string; vendorId: string; destination: string; amountCents: number; currency: string };
export type TransferReceipt = { id: string; destination: string; amountCents: number; currency: string; live: boolean };
export class ConnectTransferRejected extends Error {}
export interface ConnectProvider {
  live: boolean;
  createAccount(vendorId: string, email: string, country: string): Promise<string>;
  account(id: string): Promise<ConnectAccount>;
  onboarding(id: string, returnUrl: string): Promise<string>;
  dashboard(id: string): Promise<string>;
  transfer(input: TransferInput): Promise<TransferReceipt>;
  findTransfer(input: TransferInput): Promise<TransferReceipt | null>;
  reverse(transfer: string, amount: number, recoveryId: string): Promise<string>;
  findReversal(transfer: string, recoveryId: string, amount: number): Promise<string | null>;
  bankPayouts(account: string): Promise<{ id: string; amountCents: number; currency: string; status: string; arrivalAt: Date; failureCode: string | null }[]>;
  verifyEvent(raw: string, signature: string): Stripe.Event;
}

export class StripeConnectProvider implements ConnectProvider {
  readonly live: boolean;
  private stripe: Stripe;
  constructor(key: string, private webhookSecret: string) {
    this.live = /^(sk|rk)_live_/.test(key);
    this.stripe = new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 });
  }
  async createAccount(vendorId: string, email: string, country: string) {
    const a = await this.stripe.accounts.create({ country, email,
      controller: { fees: { payer: "application" }, losses: { payments: "application" }, stripe_dashboard: { type: "express" } },
      capabilities: { transfers: { requested: true } },
      metadata: { aeVendorId: vendorId },
      settings: { payouts: { schedule: { interval: "daily" } } },
    }, { idempotencyKey: `ae-connect-account:${this.live}:${vendorId}` });
    return a.id;
  }
  async account(id: string): Promise<ConnectAccount> {
    const a = await this.stripe.accounts.retrieve(id);
    return { id: a.id, vendorId: a.metadata?.aeVendorId ?? "", ready: a.capabilities?.transfers === "active" && a.payouts_enabled,
      payoutsEnabled: a.payouts_enabled };
  }
  async onboarding(id: string, returnUrl: string) {
    return (await this.stripe.accountLinks.create({ account: id, type: "account_onboarding", return_url: returnUrl, refresh_url: returnUrl })).url;
  }
  async dashboard(id: string) { return (await this.stripe.accounts.createLoginLink(id)).url; }
  private receipt(t: Stripe.Transfer): TransferReceipt {
    return { id: t.id, destination: typeof t.destination === "string" ? t.destination : t.destination?.id ?? "",
      amountCents: t.amount, currency: t.currency.toUpperCase(), live: t.livemode };
  }
  async transfer(i: TransferInput) {
    try {
      return this.receipt(await this.stripe.transfers.create({ amount: i.amountCents, currency: i.currency.toLowerCase(),
        destination: i.destination, transfer_group: `ae_${i.id}`, metadata: { aeTransferId: i.id, aeVendorId: i.vendorId } },
      { idempotencyKey: `ae-transfer:${i.id}` }));
    } catch (err) {
      // A definite validation rejection means no transfer was accepted. Transport/5xx
      // failures are deliberately NOT classified this way.
      if (err instanceof Stripe.errors.StripeInvalidRequestError && err.statusCode === 400)
        throw new ConnectTransferRejected("Stripe rejected the transfer before acceptance");
      throw err;
    }
  }
  async findTransfer(i: TransferInput) {
    const rows = await this.stripe.transfers.list({ transfer_group: `ae_${i.id}`, limit: 2 });
    if (rows.data.length > 1) throw new Error("Duplicate provider transfers require review");
    return rows.data[0] ? this.receipt(rows.data[0]) : null;
  }
  async reverse(transfer: string, amount: number, recoveryId: string) {
    return (await this.stripe.transfers.createReversal(transfer, { amount, metadata: { aeRecoveryId: recoveryId } },
      { idempotencyKey: `ae-reversal:${recoveryId}` })).id;
  }
  async findReversal(transfer: string, recoveryId: string, amount: number) {
    for await (const r of this.stripe.transfers.listReversals(transfer, { limit: 100 })) {
      if (r.metadata?.aeRecoveryId === recoveryId) {
        if (r.amount !== amount) throw new Error("Reversal amount mismatch");
        return r.id;
      }
    }
    return null;
  }
  async bankPayouts(account: string) {
    return (await this.stripe.payouts.list({ limit: 30 }, { stripeAccount: account })).data.map(p => ({ id: p.id,
      amountCents: p.amount, currency: p.currency.toUpperCase(), status: p.status,
      arrivalAt: new Date(p.arrival_date * 1000), failureCode: p.failure_code }));
  }
  verifyEvent(raw: string, signature: string) {
    if (!this.webhookSecret) throw new AppError("INTEGRATION_UNAVAILABLE", "Connect webhook is not configured");
    try { return this.stripe.webhooks.constructEvent(raw, signature, this.webhookSecret); }
    catch { throw new AppError("BAD_REQUEST", "Invalid Stripe Connect signature"); }
  }
}

let testProvider: ConnectProvider | null = null;
export function setConnectProviderForTests(p: ConnectProvider | null) {
  if (process.env.NODE_ENV !== "test") throw new Error("Test provider is test-only");
  testProvider = p;
}
export function connectEnabled() { return process.env.STRIPE_CONNECT_ENABLED === "true"; }
export function getConnectProvider(): ConnectProvider {
  if (!connectEnabled()) throw new AppError("INTEGRATION_UNAVAILABLE", "Stripe vendor payouts are not enabled");
  if (testProvider) return testProvider;
  const key = process.env.STRIPE_SECRET_KEY;
  if (process.env.PAYMENT_PROVIDER !== "stripe" || !key || !/^(sk|rk)_(test|live)_/.test(key))
    throw new AppError("INTEGRATION_UNAVAILABLE", "Stripe Connect is not configured");
  if (/^(sk|rk)_live_/.test(key) && process.env.STRIPE_CONNECT_ALLOW_LIVE !== "true")
    throw new AppError("INTEGRATION_UNAVAILABLE", "Live vendor transfers are disabled");
  return new StripeConnectProvider(key, process.env.STRIPE_CONNECT_WEBHOOK_SECRET ?? "");
}

export async function configuredConnectEnabled() {
  if (testProvider) return connectEnabled();
  const s = await managedIntegration("stripe_connect");
  return s ? s.enabled : connectEnabled();
}
export async function configuredAutoTransfers() {
  const s = await managedIntegration("stripe_connect");
  return s ? s.enabled && s.config.autoTransfers === true : process.env.STRIPE_CONNECT_AUTO_TRANSFERS === "true";
}
export async function getConfiguredConnectProvider(): Promise<ConnectProvider> {
  if (testProvider) return getConnectProvider();
  const [s, payment] = await Promise.all([managedIntegration("stripe_connect"), managedIntegration("stripe")]);
  if (!s && !payment) return getConnectProvider();
  if (!(s ? s.enabled : connectEnabled())) throw new AppError("INTEGRATION_UNAVAILABLE", "Stripe Connect is disabled or awaiting verification");
  const key = payment?.secrets.secretKey || process.env.STRIPE_SECRET_KEY;
  if (!key || !/^(sk|rk)_(test|live)_/.test(key)) throw new AppError("INTEGRATION_UNAVAILABLE", "Stripe credentials are incomplete");
  if (/^(sk|rk)_live_/.test(key) && process.env.STRIPE_CONNECT_ALLOW_LIVE !== "true") throw new AppError("INTEGRATION_UNAVAILABLE", "Live vendor transfers are disabled");
  return new StripeConnectProvider(key, s?.secrets.webhookSecret || process.env.STRIPE_CONNECT_WEBHOOK_SECRET || "");
}
