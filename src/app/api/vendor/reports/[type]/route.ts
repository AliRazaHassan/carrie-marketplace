import { NextResponse } from "next/server";
import { api } from "@/lib/http";
import { requireOperatingVendor } from "@/lib/auth/actor";
import { db } from "@/lib/db";
import { parseRange, toCsv } from "@/features/admin/overview";
import { notFound } from "@/lib/errors";
export const GET = api<{ type: string }>(async ({ actor, req, params }) => {
  const v = requireOperatingVendor(actor);
  const range = parseRange({
    range: req.nextUrl.searchParams.get("range") ?? "all",
  });
  const where = {
    vendorId: v.vendorId,
    createdAt: { gte: range.from, lte: range.to },
  };
  let rows: Record<string, string | number | null>[];
  if (params.type === "ledger")
    rows = (
      await db.vendorLedgerEntry.findMany({
        where,
        orderBy: { createdAt: "asc" },
      })
    ).map((e) => ({
      date: e.createdAt.toISOString(),
      type: e.type,
      gross_cents: e.grossCents,
      commission_cents: e.commissionCents,
      net_cents: e.netCents,
      clears: e.availableAt.toISOString(),
      memo: e.memo,
    }));
  else if (params.type === "payouts")
    rows = (
      await db.payout.findMany({ where, orderBy: { createdAt: "asc" } })
    ).map((p) => ({
      date: p.createdAt.toISOString(),
      amount_cents: p.amountCents,
      currency: p.currency,
      status: p.status,
      reference: p.reference,
      paid: p.paidAt?.toISOString() ?? null,
    }));
  else throw notFound("Report");
  return new NextResponse(toCsv(rows) || "no data\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vendor-${params.type}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});
