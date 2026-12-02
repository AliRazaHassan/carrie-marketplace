import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { first, dateFmt } from "@/lib/page-data";
import { Card, PageHeader } from "@/components/ui";
import { reply } from "./actions";

const path = "/admin/acquisition/whatsapp";
export const metadata = { title: "WhatsApp inbox | Carrie" };

const results: Record<string, string> = {
  accepted: "Meta accepted your reply. Refresh to see delivery status.",
  blocked: "This phone number is on the WhatsApp suppression list.",
  config: "Configure the Meta access token, phone number ID and Graph API version before replying.",
  failed: "Meta rejected the reply. Check the WhatsApp integration settings.",
  unknown: "The send outcome is unknown. Check the recipient before retrying.",
  unrecorded: "Meta accepted the reply, but it could not be saved here. Check the recipient before retrying.",
  window: "The 24-hour reply window is closed.",
};

export default async function WhatsAppPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePageActor(path, "ADMIN");
  const params = await searchParams;
  const threads = await db.whatsAppMessage.groupBy({
    by: ["phone"], _max: { occurredAt: true }, orderBy: { _max: { occurredAt: "desc" } }, take: 100,
  });
  const requested = first(params.phone);
  const phone = requested && /^\d{7,15}$/.test(requested) ? requested : threads[0]?.phone;
  const localPhone = phone?.startsWith("1") && phone.length === 11 ? phone.slice(1) : phone;
  const [messages, leads, inbound] = phone ? await Promise.all([
    db.whatsAppMessage.findMany({ where: { phone }, orderBy: [{ occurredAt: "desc" }, { id: "desc" }], take: 100 }),
    db.$queryRaw<{ id: string; businessName: string }[]>`
      SELECT DISTINCT l.id, l."businessName" FROM "VendorLead" l
      LEFT JOIN "VendorLeadContact" c ON c."leadId" = l.id AND lower(c.kind) IN ('phone', 'whatsapp')
      WHERE regexp_replace(l.phone, '[^0-9]', '', 'g') IN (${phone}, ${localPhone})
         OR regexp_replace(c.value, '[^0-9]', '', 'g') IN (${phone}, ${localPhone})
      LIMIT 5
    `,
    db.whatsAppMessage.findFirst({ where: { phone, outbound: false }, orderBy: { occurredAt: "desc" } }),
  ]) : [[], [], null] as const;
  const statuses = await db.whatsAppDelivery.findMany({
    where: { messageId: { in: messages.filter((message) => message.outbound).map((message) => message.id) } },
    orderBy: { occurredAt: "asc" },
  });
  const delivery = new Map(statuses.map((status) => [status.messageId, status.status]));
  const elapsed = inbound ? Date.now() - inbound.occurredAt.getTime() : Infinity;
  const canReply = elapsed >= 0 && elapsed < 24 * 60 * 60 * 1000;
  const result = first(params.result);
  const feedback = result && Object.hasOwn(results, result) ? results[result] : null;

  return (
    <div className="space-y-6">
      <PageHeader title="WhatsApp inbox" description="Read vendor messages, reply and track delivery." />
      <div className="grid gap-4 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)]">
        <Card title="Conversations">
          {threads.length === 0 && <p className="text-sm text-slate-600">Incoming WhatsApp conversations will appear here.</p>}
          {threads.map((thread) => (
            <Link key={thread.phone} href={`${path}?phone=${thread.phone}`}
              aria-current={phone === thread.phone ? "page" : undefined}
              className={`block rounded-lg px-3 py-2 text-sm ${phone === thread.phone ? "bg-sky-100 font-semibold text-sky-900" : "hover:bg-slate-100"}`}>
              +{thread.phone}
            </Link>
          ))}
        </Card>
        {phone && messages.length > 0 && (
          <Card title={`+${phone}`}>
            {leads.length === 1 && <Link className="text-sm text-sky-800 underline" href={`/admin/leads/${leads[0].id}`}>{leads[0].businessName}</Link>}
            {leads.length > 1 && <p className="text-sm text-slate-600">Multiple vendor records match this number.</p>}
            <Link className="ml-3 text-sm text-sky-800 underline" href={`${path}?phone=${phone}`}>Refresh</Link>
            <ol className="my-4 max-h-[32rem] space-y-3 overflow-y-auto">
              {[...messages].reverse().map((message) => (
                <li key={message.id} className={`rounded-xl p-3 text-sm ${message.outbound ? "ml-6 bg-sky-50" : "mr-6 bg-slate-100"}`}>
                  <p className="whitespace-pre-wrap break-words">{message.body}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    {dateFmt(message.occurredAt, true)} UTC
                    {message.outbound && ` · ${delivery.get(message.id) ?? "accepted"}`}
                  </p>
                </li>
              ))}
            </ol>
            {feedback && <p role="status" className="my-3 text-sm">{feedback}</p>}
            {canReply ? (
              <form action={reply} className="space-y-3">
                <input type="hidden" name="phone" value={phone} />
                <label className="block text-sm font-medium">Reply
                  <textarea name="body" required maxLength={4096} rows={3} className="mt-1 block w-full rounded-lg border border-slate-300 p-2" />
                </label>
                <button className="glass-button rounded-lg px-4 py-2 text-sm font-semibold text-white">Send reply</button>
              </form>
            ) : <p className="text-sm text-slate-600">The 24-hour reply window is closed.</p>}
          </Card>
        )}
      </div>
    </div>
  );
}
