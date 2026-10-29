import { dateFmt } from "@/lib/page-data";
import { StatusBadge } from "@/components/ui";
import { TicketReply } from "@/components/client/ticket-reply";

type Ticket = {
  id: string;
  subject: string;
  status: string;
  name: string;
  email: string;
  createdAt: Date;
  order: { number: string } | null;
  vendor: { name: string; slug: string } | null;
  messages: { id: string; body: string; authorRole: string; createdAt: Date; author: { name: string } | null }[];
};

export function TicketThread({ ticket, canSetStatus, viewerRole }: { ticket: Ticket; canSetStatus: boolean; viewerRole: string }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <StatusBadge status={ticket.status} />
        <span>Opened {dateFmt(ticket.createdAt, true)} by {ticket.name} &lt;{ticket.email}&gt;</span>
        {ticket.order && <span>· Order {ticket.order.number}</span>}
        {ticket.vendor && <span>· Shop {ticket.vendor.name}</span>}
      </div>
      <ol className="space-y-3">
        {ticket.messages.map((m) => {
          const staff = m.authorRole === "ADMIN" || m.authorRole === "VENDOR";
          return (
            <li key={m.id} className={`card p-4 ${staff ? "border-brand-100 bg-brand-50/60" : ""}`}>
              <div className="mb-1 text-xs text-muted">
                <span className="font-semibold text-ink">{m.authorRole === "ADMIN" ? "Marketplace support" : m.authorRole === "VENDOR" ? ticket.vendor?.name ?? "Shop" : m.author?.name ?? ticket.name}</span> · {dateFmt(m.createdAt, true)}
              </div>
              <p className="whitespace-pre-wrap text-sm">{m.body}</p>
            </li>
          );
        })}
      </ol>
      <TicketReply ticketId={ticket.id} canSetStatus={canSetStatus} currentStatus={ticket.status} viewerRole={viewerRole} />
    </div>
  );
}
