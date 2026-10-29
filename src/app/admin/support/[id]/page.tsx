import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageActor } from "@/lib/auth/server";
import { AppError } from "@/lib/errors";
import { loadTicketFor } from "@/features/support/service";
import { PageHeader } from "@/components/ui";
import { TicketThread } from "@/components/ticket-thread";

export default async function AdminTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePageActor(`/admin/support/${id}`, "ADMIN");
  let ticket;
  try {
    ticket = await loadTicketFor(actor, id);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  return (
    <div>
      <PageHeader eyebrow={<Link href="/admin/support" className="hover:underline">← Support</Link>} title={ticket.subject} actions={ticket.order ? <Link href={`/admin/orders/${ticket.order.number}`} className="text-sm text-brand-700 hover:underline">Open order {ticket.order.number}</Link> : undefined} />
      <TicketThread ticket={ticket} canSetStatus viewerRole={actor.role} />
    </div>
  );
}
