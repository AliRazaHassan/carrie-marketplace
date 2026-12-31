import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Badge, Card, EmptyState, Notice, PageHeader, StatusBadge, Pagination } from "@/components/ui";
import { dateFmt, first } from "@/lib/page-data";
import { emailOutreachReady } from "@/lib/email";
import { env } from "@/lib/env";
import { ActionButton } from "@/components/client/action-button";
import { JsonForm } from "@/components/client/json-form";
import { workQueueSnapshot, deliveryReport } from "@/features/vendor-acquisition/work-queue";
import { Mail, Clock3, Inbox, AlertCircle, CheckCircle2, ArrowRight } from "lucide-react";

export const metadata: Metadata = { title: "Outreach workspace" };
const base = "/admin/acquisition/outreach";
const tabs = ["review", "approved", "inbox", "issues", "all"] as const;
type View = (typeof tabs)[number];

export default async function OutreachInboxPage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  await requirePageActor(base, "ADMIN");
  const sp = await searchParams;
  const view: View = tabs.find(t => t === first(sp.view)) ?? "review";
  const page = Math.max(1, Math.min(1000, Math.floor(Number(first(sp.page))) || 1));
  const limit = 30;
  const emailReady = emailOutreachReady(), e = env();
  const [queue, report, due, attempts] = await Promise.all([
    workQueueSnapshot(), deliveryReport(7),
    db.vendorLead.findMany({ where: { followUpAt: { lte: new Date() }, status: "CONTACTED" }, orderBy: { followUpAt: "asc" }, take: 8, select: { id:true,businessName:true,followUpAt:true } }),
    db.outreachDraft.count({ where: { sentAt: { gte: new Date(new Date().setUTCHours(0,0,0,0)) }, transport: { in: ["RESEND","SMTP"] } } }),
  ]);
  const open: Prisma.VendorLeadWhereInput = { status: { notIn: ["DO_NOT_CONTACT", "REJECTED"] } };
  const where: Prisma.OutreachDraftWhereInput = view === "review" ? {status:"DRAFT",lead:open}
    : view === "approved" ? {status:"APPROVED",sentAt:null,lead:open}
    : view === "issues" ? {OR:[{status:"APPROVED",sentAt:{not:null}},{deliveryStatus:{in:["BOUNCED","COMPLAINED","DELAYED","FAILED"]}}]}
    : {};
  const [drafts, total, inbox] = view === "inbox"
    ? [[], queue.inbox, await db.inboundMessage.findMany({where:{reviewStatus:"PENDING"},orderBy:{receivedAt:"desc"},skip:(page-1)*limit,take:limit,include:{lead:{select:{id:true,businessName:true}}}})] as const
    : [await db.outreachDraft.findMany({where,orderBy:{updatedAt:"desc"},skip:(page-1)*limit,take:limit,include:{lead:{select:{id:true,businessName:true,contactEmail:true,status:true}}}}),await db.outreachDraft.count({where}),[]] as const;
  const tabItems = [{id:"review",label:"Needs approval",count:queue.awaitingApproval},{id:"approved",label:"Approved",count:queue.approved},{id:"inbox",label:"Reply inbox",count:queue.inbox},{id:"issues",label:"Delivery issues",count:queue.deliveryIssues},{id:"all",label:"All messages",count:null}];
  return <div className="space-y-6">
    <PageHeader title="Outreach workspace" description="Review each invitation, monitor actual delivery, and respond to vendors before moving them into onboarding." actions={<><Link href="/admin/acquisition/whatsapp" className="glass-button px-4 py-2 text-sm font-semibold">WhatsApp CRM</Link><Link href="/admin/acquisition/pipeline" className="glass-button px-4 py-2 text-sm font-semibold">Open pipeline <ArrowRight size={15}/></Link></>}/>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[{label:"Delivered · last 7 days",value:report.delivered,icon:CheckCircle2,tone:"text-emerald-700"},
        {label:"Replies to review",value:queue.inbox,icon:Inbox,tone:"text-[#27456b]"},
        {label:"Follow-ups due",value:queue.due,icon:Clock3,tone:"text-amber-700"},
        {label:"Delivery issues",value:queue.deliveryIssues,icon:AlertCircle,tone:"text-rose-700"}].map(m=><div key={m.label} className="glass-panel p-4"><div className="flex items-center justify-between text-xs font-semibold text-slate-500">{m.label}<m.icon size={18} className={m.tone}/></div><div className="mt-2 text-3xl font-bold tabular-nums">{m.value}</div></div>)}
    </div>
    {!emailReady && <Notice title="Live email sending is paused" tone="neutral">Configure and verify the owner-controlled sender in <Link href="/admin/acquisition/settings" className="underline font-semibold">Settings</Link>. Draft review and reply logging remain available.</Notice>}
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,0.55fr)]">
      <Card title="Due follow-ups" action={<ActionButton url="/api/admin/acquisition/follow-ups/run" success="Due follow-ups reviewed; eligible drafts prepared" variant="primary" disabled={!queue.due} disabledReason="Nothing due">Prepare drafts</ActionButton>}>
        <p className="mb-3 text-xs text-muted">One reviewed follow-up, at least seven days after a confirmed delivery or manual send. Never sent automatically.</p>
        {due.length ? due.map(l=><div key={l.id} className="flex items-center justify-between gap-3 border-t border-line py-2 text-sm"><Link href={`/admin/leads/${l.id}`} className="font-medium hover:underline">{l.businessName}</Link><span className="text-xs text-muted">{l.followUpAt ? dateFmt(l.followUpAt) : "—"}</span></div>) : <p className="text-sm text-muted">No follow-ups due.</p>}
        {queue.due > due.length && <Link className="mt-2 block text-sm underline" href="/admin/leads?due=1">View all {queue.due} due leads</Link>}
      </Card>
      <Card title="Daily sending limit">
        <div className="flex items-end justify-between"><div className="text-3xl font-bold tabular-nums">{attempts}<span className="text-base font-medium text-muted"> / {e.EMAIL_DAILY_CAP}</span></div><Badge tone={attempts >= e.EMAIL_DAILY_CAP ? "warn" : "ok"}>{attempts >= e.EMAIL_DAILY_CAP ? "Limit reached" : "Available"}</Badge></div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#27456b]" style={{width:`${Math.min(100, attempts/e.EMAIL_DAILY_CAP*100)}%`}}/></div>
        <p className="mt-3 text-xs text-muted">Counts provider send attempts, including uncertain outcomes. Resets at midnight UTC. Individual approval and recipient permission remain required.</p>
      </Card>
    </div>
    <Card title={<span className="flex items-center gap-2">{view === "inbox" ? <Inbox size={19}/> : <Mail size={19}/>} {tabItems.find(t=>t.id===view)?.label} ({total})</span>}>
      <nav aria-label="Outreach filters" className="mb-5 flex gap-2 overflow-x-auto border-b border-line pb-3">
        {tabItems.map(t=><Link key={t.id} aria-current={view===t.id?"page":undefined} href={`${base}?view=${t.id}`} className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${view===t.id?"bg-[#27456b] text-white":"bg-slate-50 text-slate-700 hover:bg-slate-100"}`}>{t.label}{t.count!==null && <span className="ml-1 tabular-nums">({t.count})</span>}</Link>)}
      </nav>
      {view === "inbox" ? (inbox.length ? <div className="space-y-3">{await Promise.all(inbox.map(async msg=>{
        const matches = !msg.lead ? await db.vendorLead.findMany({where:{contactEmail:{equals:msg.fromEmail,mode:"insensitive"}},select:{id:true,businessName:true},take:20}) : [];
        const url=`/api/admin/acquisition/inbox/${msg.id}`;
        return <article key={msg.id} className="rounded-xl border border-line p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-semibold">{msg.subject || "(No subject)"}</h3><p className="break-all text-xs text-muted">{msg.fromEmail} · {dateFmt(msg.receivedAt,true)} UTC</p></div><div className="flex flex-wrap gap-1"><Badge tone={msg.authenticated?"ok":"warn"}>{msg.authenticated?"Authenticated sender":"Sender needs verification"}</Badge><Badge tone="neutral">{msg.classification.toLowerCase().replace(/_/g," ")} · suggested</Badge></div></div>
          <pre className="my-3 max-h-60 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 font-sans text-sm">{msg.body}</pre>
          {msg.lead ? <div className="flex flex-wrap items-center gap-2">
            <Link className="mr-2 text-sm font-semibold underline" href={`/admin/leads/${msg.lead.id}`}>{msg.lead.businessName}</Link>
            <ActionButton url={url} body={{action:"interested"}} success="Interest recorded">Interested</ActionButton>
            <ActionButton url={url} body={{action:"not_interested"}} success="Reply reviewed">Not interested</ActionButton>
            <ActionButton url={url} body={{action:"acknowledge"}} success="Reply reviewed">Mark reviewed</ActionButton>
            <ActionButton url={url} body={{action:"opt_out"}} variant="danger" success="Recipient suppressed" confirm={{title:"Stop emails to this recipient?",message:"The exact email address will be suppressed globally."}}>Opt out</ActionButton>
          </div> : <div className="space-y-2"><Notice tone="neutral">Unmatched reply. Verify in your mailbox before linking a business; sender alone is not proof of identity.</Notice>
            {matches.length ? <JsonForm url={url} fields={[
              {name:"leadId",label:"Matching lead",kind:"select",required:true,options:matches.map(l=>({value:l.id,label:l.businessName}))},
              {name:"evidence",label:"Verification evidence",kind:"textarea",required:true},
              {name:"action",label:"Review decision",kind:"select",options:[{value:"acknowledge",label:"Record reply"},{value:"interested",label:"Interested"},{value:"not_interested",label:"Not interested"},{value:"opt_out",label:"Opt out"}],required:true}
            ]} submitLabel="Link and review" success="Message reviewed" /> : <p className="text-sm text-muted">No lead has this current contact. Verify the business and add a lead before linking.</p>}
          </div>}
          <div className="mt-3"><ActionButton url={url} body={{action:"dismiss"}} variant="ghost" success="Message dismissed">Dismiss</ActionButton></div>
        </article>;
      }))}</div> : <EmptyState title="No replies awaiting review" description={!e.EMAIL_REPLY_TO || !e.RESEND_WEBHOOK_SECRET ? "Set up the dedicated receiving address and signed webhook in Settings, or log replies from a lead." : "Verified incoming messages will appear here."}/>)
      : drafts.length ? <div className="table-wrap"><table className="table"><thead><tr><th>Vendor / recipient</th><th>Message</th><th>Review</th><th>Delivery</th><th>Updated (UTC)</th><th></th></tr></thead><tbody>{drafts.map(d=><tr key={d.id}>
        <td><Link className="font-semibold hover:underline" href={`/admin/leads/${d.lead.id}`}>{d.lead.businessName}</Link><div className="text-xs text-muted break-all">{d.approvedRecipient || d.lead.contactEmail || "No contact"}</div></td>
        <td>{d.subject}<div className="text-xs text-muted">{d.generatedBy==="FOLLOW_UP"?"Follow-up":"Invitation"}</div></td>
        <td><StatusBadge status={d.status}/></td><td><StatusBadge status={d.deliveryStatus} label={d.deliveryStatus.toLowerCase().replace(/_/g," ")}/></td><td className="text-xs text-muted">{dateFmt(d.updatedAt,true)}</td>
        <td><Link className="font-semibold text-sm underline" href={`/admin/leads/${d.lead.id}`}>Review</Link></td>
      </tr>)}</tbody></table></div> : <EmptyState title="Nothing in this queue" description="Open a vendor, prepare an invitation, and approve the wording before sending." action={<Link className="underline text-sm font-semibold" href="/admin/acquisition/pipeline">Review vendor pipeline</Link>}/>}
      <Pagination page={page} pages={Math.ceil(total/limit)} hrefFor={p=>`${base}?view=${view}&page=${p}`}/>
    </Card>
  </div>;
}
