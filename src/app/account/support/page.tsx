import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { dateFmt } from "@/lib/page-data";
import { ButtonLink, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { plural } from "@/lib/text";

export const metadata: Metadata = { title: "Support" };

export default async function AccountSupportPage() {
  const actor = await requirePageActor("/account/support");
  const tickets = await db.supportTicket.findMany({ where: { userId: actor.userId }, orderBy: { updatedAt: "desc" }, take: 50, include: { _count: { select: { messages: true } } } });
  return (
    <div>
      <PageHeader title="Support requests" actions={<ButtonLink href="/support">New request</ButtonLink>} />
      {tickets.length === 0 ? (
        <EmptyState title="No support requests" description="Need help with an order? Send us a message." />
      ) : (
        <ul className="space-y-3">
          {tickets.map((t) => (
            <li key={t.id}>
              <Link href={`/account/support/${t.id}`} className="card flex flex-wrap items-center justify-between gap-2 p-4 hover:border-brand-200">
                <div><div className="font-medium">{t.subject}</div><div className="text-sm text-muted">Updated {dateFmt(t.updatedAt, true)} · {plural(t._count.messages, "message")}</div></div>
                <StatusBadge status={t.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
