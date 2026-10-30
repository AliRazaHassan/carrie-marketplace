import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ db: {} as Record<string, unknown>, provider: { name: "sandbox", refund: vi.fn(), retrieveRefund: vi.fn() }, failSettlement: false, row: {} as Record<string, unknown>, ledger: [] as unknown[] }));
vi.mock("@/lib/db", () => ({ db: h.db }));
vi.mock("@/lib/payments", () => ({ getPaymentProvider: () => h.provider }));
vi.mock("@/lib/audit", () => ({ audit: vi.fn() }));
vi.mock("@/features/notifications/service", () => ({ appUrl: (p: string) => p, enqueue: vi.fn(), notifyAdmins: vi.fn() }));
vi.mock("@/features/settings/service", () => ({ getSettings: vi.fn() }));
vi.mock("@/features/orders/service", () => ({ recomputeOrder: vi.fn() }));
import { resumeRefund } from "@/features/refunds/service";

type Row = Record<string, unknown>;
const clone = <T>(x: T): T => structuredClone(x);
const read = () => clone(h.row);
const update = ({ data }: { data: Row }) => { Object.assign(h.row, data); return read(); };
function updateMany({ where, data }: { where: Row; data: Row }) {
  const matched = Object.entries(where).every(([k, v]) => h.row[k] === v);
  if (matched) Object.assign(h.row, data);
  return { count: matched ? 1 : 0 };
}

beforeEach(() => {
  vi.clearAllMocks(); h.failSettlement = false; h.ledger = [];
  h.row = {
    id: "r1", orderId: "o1", vendorOrderId: "v1", status: "APPROVED", processingToken: null, processingExpiresAt: null,
    providerRef: null, providerAttemptedAt: null, decidedById: "admin", restock: false,
    settlementPlan: { lines: [{ orderItemId: "i1", quantity: 1, amountCents: 1000, commissionReversalCents: 100, vendorDebitCents: 900 }], itemsCents: 1000, shippingCents: 0, taxCents: 0, totalCents: 1000, commissionReversalCents: 100, vendorDebitCents: 900 },
    order: { payments: [{ status: "SUCCEEDED", provider: "sandbox", providerRef: "cs1", providerPaymentRef: "pi1" }] },
  };
  const tx = {
    $queryRaw: vi.fn(async () => []),
    refund: { findUniqueOrThrow: vi.fn(async () => read()), update: vi.fn(async (a) => update(a)), updateMany: vi.fn(async (a) => updateMany(a)) },
    vendorOrder: {
      findUnique: vi.fn(async () => ({ id: "v1", orderId: "o1", vendorId: "shop", refundedCents: 0, status: "PROCESSING", items: [{ id: "i1", quantity: 2, refundedQuantity: 0, titleSnapshot: "Item" }], order: { number: "MP-1", totalCents: 2000, refundedCents: 0, customerId: "c1", email: "buyer@example.com", currency: "USD" }, vendor: { ownerId: "seller", owner: { email: "seller@example.com" } } })),
      update: vi.fn(async () => ({})),
    },
    orderItem: { update: vi.fn(async () => ({})) },
    vendorLedgerEntry: { create: vi.fn(async (a: unknown) => { if (h.failSettlement) throw new Error("database disconnected during settlement"); h.ledger.push(a); return {}; }) },
    order: { update: vi.fn(async () => ({})) },
  };
  Object.assign(h.db, tx, { $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => {
    const snapshot = read(); const ledger = clone(h.ledger);
    try { return await fn(tx); } catch (e) { h.row = snapshot; h.ledger = ledger; throw e; }
  } });
  h.provider.refund.mockResolvedValue({ providerRef: "re1", status: "succeeded" });
  h.provider.retrieveRefund.mockResolvedValue({ providerRef: "re1", status: "succeeded" });
});

function expireLease() { h.row.processingExpiresAt = new Date(Date.now() - 1); }

describe("refund recovery across provider/database boundaries", () => {
  it("persists provider success before accounting, then resumes without sending money twice", async () => {
    h.failSettlement = true;
    await expect(resumeRefund("r1")).rejects.toThrow(/database disconnected/);
    expect(h.row.providerRef).toBe("re1");
    expect(h.row.status).toBe("APPROVED");
    expect(h.ledger).toHaveLength(0);
    h.failSettlement = false; expireLease();
    expect((await resumeRefund("r1")).status).toBe("PROCESSED");
    expect(h.provider.refund).toHaveBeenCalledTimes(1);
    expect(h.provider.retrieveRefund).toHaveBeenCalledWith("re1");
    expect(h.ledger).toHaveLength(1);
    await resumeRefund("r1");
    expect(h.ledger).toHaveLength(1);
  });
  it("does not debit a vendor or restock while a provider refund is pending", async () => {
    h.provider.refund.mockResolvedValueOnce({ providerRef: "re1", status: "pending" });
    expect((await resumeRefund("r1")).status).toBe("APPROVED");
    expect(h.ledger).toHaveLength(0);
    expireLease(); await resumeRefund("r1");
    expect(h.row.status).toBe("PROCESSED");
    expect(h.provider.refund).toHaveBeenCalledTimes(1);
  });
  it("retries an unknown result with the identical amount and idempotency key", async () => {
    h.provider.refund.mockRejectedValueOnce(new Error("network response lost"));
    await expect(resumeRefund("r1")).rejects.toMatchObject({ code: "PAYMENT_ERROR" });
    expect(h.row.status).toBe("APPROVED");
    expireLease(); await resumeRefund("r1");
    expect(h.provider.refund.mock.calls[0][0]).toEqual(h.provider.refund.mock.calls[1][0]);
    expect(h.row.status).toBe("PROCESSED");
  });
  it("does not resend an unknown old refund after provider idempotency retention could expire", async () => {
    h.row.providerAttemptedAt = new Date(Date.now() - 24 * 60 * 60_000);
    await expect(resumeRefund("r1")).rejects.toMatchObject({ code: "PAYMENT_ERROR" });
    expect(h.provider.refund).not.toHaveBeenCalled();
    expect(h.row.status).toBe("APPROVED");
    expect(h.ledger).toHaveLength(0);
  });
});
