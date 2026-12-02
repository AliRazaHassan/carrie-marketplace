import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { api } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { audit } from "@/lib/audit";
import { notFound } from "@/lib/errors";
import { parseRange, toCsv } from "@/features/admin/overview";

const cents = (n: number) => (n / 100).toFixed(2);

export const GET = api<{ type: string }>(async ({ req, actor, params }) => {
  const admin = requireAdmin(actor);
  const range = parseRange({
    range: req.nextUrl.searchParams.get("range") ?? undefined,
  });
  let rows: Record<string, string | number | null>[];
  if (params.type === "orders") {
    const orders = await db.order.findMany({
      where: { createdAt: { gte: range.from, lte: range.to } },
      orderBy: { createdAt: "asc" },
    });
    rows = orders.map((o) => ({
      number: o.number,
      created: o.createdAt.toISOString(),
      email: o.email,
      status: o.status,
      payment: o.paymentStatus,
      subtotal: cents(o.subtotalCents),
      shipping: cents(o.shippingCents),
      tax: cents(o.taxCents),
      total: cents(o.totalCents),
      refunded: cents(o.refundedCents),
      currency: o.currency,
    }));
  } else if (params.type === "commissions") {
    const data = await db.$queryRaw<
      { vendor: string; gross: bigint; commission: bigint; net: bigint }[]
    >`
      SELECT v.name AS vendor, SUM(e.grossCents) AS gross, SUM(e.commissionCents) AS commission, SUM(e.netCents) AS net
      FROM VendorLedgerEntry e JOIN Vendor v ON v.id = e.vendorId
      WHERE e.type IN ('SALE','SHIPPING','REFUND') AND e.createdAt >= ${range.from} AND e.createdAt <= ${range.to}
      GROUP BY v.name ORDER BY v.name`;
    rows = data.map((d) => ({
      vendor: d.vendor,
      gross_sales: cents(Number(d.gross)),
      marketplace_commission: cents(Number(d.commission)),
      vendor_net: cents(Number(d.net)),
    }));
  } else if (params.type === "payouts") {
    const payouts = await db.payout.findMany({
      where: { createdAt: { gte: range.from, lte: range.to } },
      include: { vendor: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
    });
    rows = payouts.map((p) => ({
      vendor: p.vendor.name,
      amount: cents(p.amountCents),
      currency: p.currency,
      status: p.status,
      method: p.method,
      reference: p.reference,
      created: p.createdAt.toISOString(),
      paid: p.paidAt?.toISOString() ?? null,
    }));
  } else if (params.type === "connect-transfers") {
    const transfers = await db.connectTransfer.findMany({
      where: { createdAt: { gte: range.from, lte: range.to } },
      orderBy: { createdAt: "asc" },
    });
    rows = transfers.map((t) => ({
      vendor_id: t.vendorId,
      amount: cents(t.amountCents),
      currency: t.currency,
      status: t.status,
      mode: t.live ? "live" : "test",
      reference: t.providerRef,
      error: t.lastError,
      created: t.createdAt.toISOString(),
    }));
  } else if (params.type === "bank-payouts") {
    const payouts = await db.connectBankPayout.findMany({
      where: { updatedAt: { gte: range.from, lte: range.to } },
      orderBy: { updatedAt: "asc" },
    });
    rows = payouts.map((p) => ({
      vendor_id: p.vendorId,
      amount: cents(p.amountCents),
      currency: p.currency,
      status: p.status,
      reference: p.id,
      mode: p.live ? "live" : "test",
      updated: p.updatedAt.toISOString(),
    }));
  } else if (params.type === "reconciliation") {
    const payments = await db.payment.findMany({
      where: { createdAt: { gte: range.from, lte: range.to } },
      include: {
        order: {
          select: {
            number: true,
            totalCents: true,
            refundedCents: true,
            paymentStatus: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    rows = payments.map((p) => ({
      order: p.order.number,
      provider: p.provider,
      provider_ref: p.providerRef,
      payment_ref: p.providerPaymentRef,
      status: p.status,
      amount: cents(p.amountCents),
      order_total: cents(p.order.totalCents),
      refunded: cents(p.order.refundedCents),
      order_payment_status: p.order.paymentStatus,
      matches:
        p.status === "SUCCEEDED"
          ? p.amountCents === p.order.totalCents
            ? "yes"
            : "NO"
          : "-",
    }));
  } else {
    throw notFound("Report");
  }
  await audit(db, admin, "report.export", "Report", params.type, {
    range: range.key,
    rows: rows.length,
  });
  return new NextResponse(toCsv(rows) || "no data\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${params.type}-${range.key}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});
