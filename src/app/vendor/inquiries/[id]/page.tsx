import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOperatingVendorPage } from "@/lib/auth/server";
import { AppError } from "@/lib/errors";
import { loadTicketFor } from "@/features/support/service";
import { PageHeader } from "@/components/ui";
import { TicketThread } from "@/components/ticket-thread";

export default async function VendorInquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireOperatingVendorPage(`/vendor/inquiries/${id}`);
  let ticket;
  try {
    ticket = await loadTicketFor(actor, id);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  if (ticket.vendorId !== actor.vendorId) notFound();
  return (
    <div>
      <PageHeader eyebrow={<Link href="/vendor/inquiries" className="hover:underline">← Inquiries</Link>} title={ticket.subject} />
      <TicketThread ticket={ticket} canSetStatus viewerRole={actor.role} />
    </div>
  );
}
