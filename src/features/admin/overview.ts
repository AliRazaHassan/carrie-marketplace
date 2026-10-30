import { db } from "@/lib/db";
import { getSettings } from "@/features/settings/service";

export type DateRange = { from: Date; to: Date };

export function parseRange(sp: { range?: string }): DateRange & { key: string } {
  const key = ["7d", "30d", "90d", "365d", "all"].includes(sp.range ?? "") ? sp.range! : "30d";
  const to = new Date();
  const from = key === "all" ? new Date(0) : new Date(to.getTime() - Number(key.replace("d", "")) * 86_400_000);
  return { from, to, key };
}

/** All figures are computed live from the database — no sample data. */
export async function getAdminOverview(range: DateRange) {
  const settings = await getSettings();
  const paidWhere = { paidAt: { gte: range.from, lte: range.to } };
  const [
    sales,
    orderCount,
    commission,
    activeVendors,
    pendingVendors,
    publishedProducts,
    pendingProducts,
    awaitingFulfillment,
    refundRequests,
    pendingPayouts,
    openTickets,
    lowStock,
    aiMessages,
    aiConversations,
    leadsByStatus,
    flaggedOrders,
    queuedNotifications,
    followUpsDue,
  ] = await Promise.all([
    db.order.aggregate({ where: paidWhere, _sum: { totalCents: true, refundedCents: true } }),
    db.order.count({ where: paidWhere }),
    db.vendorLedgerEntry.aggregate({ where: { createdAt: { gte: range.from, lte: range.to } }, _sum: { commissionCents: true } }),
    db.vendor.count({ where: { status: { in: ["APPROVED", "ACTIVE"] } } }),
    db.vendor.count({ where: { status: { in: ["APPLIED", "UNDER_REVIEW"] } } }),
    db.product.count({ where: { status: "PUBLISHED" } }),
    db.product.count({ where: { status: "PENDING_REVIEW" } }),
    db.vendorOrder.count({ where: { status: { in: ["AWAITING_FULFILLMENT", "PROCESSING"] } } }),
    db.refund.count({ where: { status: { in: ["REQUESTED", "FAILED"] } } }),
    db.payout.aggregate({ where: { status: { in: ["PENDING", "APPROVED"] } }, _sum: { amountCents: true }, _count: true }),
    db.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    db.productVariant.count({ where: { isActive: true, stock: { lte: settings.lowStockThreshold }, product: { status: "PUBLISHED" } } }),
    db.aiMessage.count({ where: { role: "user", createdAt: { gte: range.from, lte: range.to } } }),
    db.aiConversation.count({ where: { createdAt: { gte: range.from, lte: range.to } } }),
    db.vendorLead.groupBy({ by: ["status"], _count: true }),
    db.order.count({ where: { needsReview: true } }),
    db.notification.count({ where: { status: "PENDING" } }),
    db.vendorLead.count({ where: { followUpAt: { lte: new Date() }, status: { in: ["CONTACTED", "REPLIED", "QUALIFIED"] } } }),
  ]);

  const daily = await db.$queryRaw<{ day: Date; sales: bigint; orders: bigint }[]>`
    SELECT date_trunc('day', "paidAt") AS day, SUM("totalCents") AS sales, COUNT(*) AS orders
    FROM "Order" WHERE "paidAt" >= ${range.from} AND "paidAt" <= ${range.to}
    GROUP BY 1 ORDER BY 1`;

  const topVendors = await db.$queryRaw<{ id: string; name: string; gross: bigint; commission: bigint }[]>`
    SELECT v."id", v."name", SUM(e."grossCents") AS gross, SUM(e."commissionCents") AS commission
    FROM "VendorLedgerEntry" e JOIN "Vendor" v ON v."id" = e."vendorId"
    WHERE e."type" IN ('SALE','REFUND') AND e."createdAt" >= ${range.from} AND e."createdAt" <= ${range.to}
    GROUP BY v."id", v."name" ORDER BY gross DESC LIMIT 5`;

  const [recentOrders, newCustomers, prevSales] = await Promise.all([
    db.order.findMany({
      where: { paidAt: { not: null } },
      orderBy: { paidAt: "desc" },
      take: 8,
      select: {
        id: true,
        number: true,
        totalCents: true,
        refundedCents: true,
        paidAt: true,
        status: true,
        customer: { select: { name: true, email: true } },
      },
    }),
    db.user.findMany({
      where: { role: "CUSTOMER", createdAt: { gte: range.from, lte: range.to } },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, name: true, email: true, createdAt: true },
    }),
    (() => {
      const span = range.to.getTime() - range.from.getTime();
      const prevFrom = new Date(range.from.getTime() - Math.max(span, 86_400_000));
      const prevTo = range.from;
      return db.order.aggregate({ where: { paidAt: { gte: prevFrom, lt: prevTo } }, _sum: { totalCents: true } });
    })(),
  ]);

  const prevGross = prevSales._sum.totalCents ?? 0;
  const currGross = sales._sum.totalCents ?? 0;
  const salesDeltaPct = prevGross > 0 ? Math.round(((currGross - prevGross) / prevGross) * 1000) / 10 : null;

  return {
    currency: settings.currency,
    grossSalesCents: sales._sum.totalCents ?? 0,
    refundedCents: sales._sum.refundedCents ?? 0,
    orderCount,
    commissionCents: commission._sum.commissionCents ?? 0,
    activeVendors,
    pendingVendors,
    publishedProducts,
    pendingProducts,
    awaitingFulfillment,
    refundRequests,
    pendingPayoutCount: pendingPayouts._count,
    pendingPayoutCents: pendingPayouts._sum.amountCents ?? 0,
    openTickets,
    lowStock,
    aiMessages,
    aiConversations,
    leads: Object.fromEntries(leadsByStatus.map((l) => [l.status, l._count])) as Record<string, number>,
    flaggedOrders,
    queuedNotifications,
    followUpsDue,
    daily: daily.map((d) => ({ day: d.day.toISOString().slice(0, 10), salesCents: Number(d.sales), orders: Number(d.orders) })),
    topVendors: topVendors.map((t) => ({ id: t.id, name: t.name, grossCents: Number(t.gross), commissionCents: Number(t.commission) })),
    recentOrders,
    newCustomers,
    salesDeltaPct,
  };
}

export function toCsv(rows: Record<string, string | number | null>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    // Neutralize spreadsheet formula injection.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}
