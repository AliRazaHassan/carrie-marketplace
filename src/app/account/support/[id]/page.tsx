import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageActor } from "@/lib/auth/server";
import { AppError } from "@/lib/errors";
import { loadTicketFor } from "@/features/support/service";
import { PageHeader } from "@/components/ui";
import { TicketThread } from "@/components/ticket-thread";

export default async function AccountTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePageActor(`/account/support/${id}`);
  let ticket;
  try {
    ticket = await loadTicketFor(actor, id);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  if (ticket.userId !== actor.userId) notFound();
  return (
    <div>
      <PageHeader eyebrow={<Link href="/account/support" className="hover:underline">← Support</Link>} title={ticket.subject} />
      <TicketThread ticket={ticket} canSetStatus={false} viewerRole={actor.role} />
    </div>
  );
}
