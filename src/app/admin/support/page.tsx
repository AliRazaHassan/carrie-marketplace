import type { Metadata } from "next";
import Link from "next/link";
import type { TicketStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { dateFmt, first } from "@/lib/page-data";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Support" };

export default async function AdminSupport({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = first((await searchParams).status);
  const statuses: TicketStatus[] = s === "RESOLVED" ? ["RESOLVED"] : ["OPEN", "IN_PROGRESS"];
  const tickets = await db.supportTicket.findMany({ where: { status: { in: statuses } }, orderBy: { updatedAt: "desc" }, take: 100, include: { vendor: { select: { name: true } }, order: { select: { number: true } }, _count: { select: { messages: true } } } });
  return (
    <div>
      <PageHeader title="Support" />
      <nav className="mb-4 flex gap-1">
        <Link href="/admin/support" className={`rounded-full px-3 py-1.5 text-sm ${s !== "RESOLVED" ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>Open</Link>
        <Link href="/admin/support?status=RESOLVED" className={`rounded-full px-3 py-1.5 text-sm ${s === "RESOLVED" ? "bg-brand-700 text-white" : "bg-white hover:bg-sand"}`}>Resolved</Link>
      </nav>
      {tickets.length === 0 ? <EmptyState title="No tickets" /> : (
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.id}><Link href={`/admin/support/${t.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 hover:border-brand-200">
              <div><div className="font-medium">{t.subject}</div><div className="text-sm text-muted">{t.name} &lt;{t.email}&gt;{t.order ? ` · ${t.order.number}` : ""}{t.vendor ? ` · ${t.vendor.name}` : ""} · {dateFmt(t.updatedAt, true)} · {plural(t._count.messages, "message")}</div></div>
              <StatusBadge status={t.status} />
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  );
}
