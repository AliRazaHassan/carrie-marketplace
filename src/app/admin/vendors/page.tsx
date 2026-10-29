import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma, VendorStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first } from "@/lib/page-data";
import { VENDOR_STATUS_LABEL } from "@/features/vendors/lifecycle";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Vendors" };

const TABS: { key: string; label: string; statuses?: VendorStatus[] }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Applications", statuses: ["APPLIED", "UNDER_REVIEW"] },
  { key: "operating", label: "Approved / active", statuses: ["APPROVED", "ACTIVE"] },
  { key: "suspended", label: "Suspended", statuses: ["SUSPENDED"] },
  { key: "rejected", label: "Rejected", statuses: ["REJECTED"] },
];

export default async function AdminVendors({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === first(sp.status)) ?? TABS[0];
  const q = first(sp.q)?.trim();
  const where: Prisma.VendorWhereInput = {
    ...(tab.statuses ? { status: { in: tab.statuses } } : {}),
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { owner: { email: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const vendors = await db.vendor.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { owner: { select: { email: true, name: true } }, _count: { select: { products: { where: { status: "PUBLISHED" } } } } } });
  return (
    <div>
      <PageHeader title="Vendors" />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <nav className="flex gap-1 overflow-x-auto" aria-label="Filter vendors">
          {TABS.map((t) => <Link key={t.key} href={`/admin/vendors?status=${t.key}`} aria-current={t.key === tab.key ? "page" : undefined} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${t.key === tab.key ? "bg-brand-700 text-white" : "bg-white text-ink-soft hover:bg-sand"}`}>{t.label}</Link>)}
        </nav>
        <form className="ml-auto" action="/admin/vendors">
          <input type="hidden" name="status" value={tab.key} />
          <label htmlFor="vq" className="sr-only">Search vendors</label>
          <input id="vq" name="q" defaultValue={q} placeholder="Search name or email" className="input h-9 w-56" />
        </form>
      </div>
      {vendors.length === 0 ? <EmptyState title="No vendors in this view" /> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>Store</th><th>Owner</th><th>Status</th><th>Published</th><th>Applied</th></tr></thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td><Link href={`/admin/vendors/${v.id}`} className="font-medium hover:underline">{v.name}</Link><div className="text-xs text-muted">/{v.slug}</div></td>
                  <td>{v.owner.name}<div className="text-xs text-muted">{v.owner.email}</div></td>
                  <td><StatusBadge status={v.status} label={VENDOR_STATUS_LABEL[v.status]} /></td>
                  <td>{v._count.products}</td>
                  <td className="text-muted">{dateFmt(v.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
