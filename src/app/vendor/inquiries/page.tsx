import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { dateFmt } from "@/lib/page-data";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Customer inquiries" };

export default async function VendorInquiries() {
  const actor = await requireOperatingVendorPage("/vendor/inquiries");
  const tickets = await db.supportTicket.findMany({ where: { vendorId: actor.vendorId }, orderBy: { updatedAt: "desc" }, take: 100, include: { _count: { select: { messages: true } } } });
  return (
    <div>
      <PageHeader title="Customer inquiries" description="Messages customers sent about your shop or orders. Marketplace support can see these too." />
      {tickets.length === 0 ? <EmptyState title="No inquiries" /> : (
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.id}><Link href={`/vendor/inquiries/${t.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 hover:border-brand-200"><div><div className="font-medium">{t.subject}</div><div className="text-sm text-muted">{t.name} · {dateFmt(t.updatedAt, true)} · {plural(t._count.messages, "message")}</div></div><StatusBadge status={t.status} /></Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}
