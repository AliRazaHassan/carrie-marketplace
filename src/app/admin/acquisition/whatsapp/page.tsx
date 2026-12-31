import type { Metadata } from "next";
import Link from "next/link";
import { MessageCircle, Inbox, Clock3, CheckCheck, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { requirePageActor } from "@/lib/auth/server";
import { Badge, Card, EmptyState, Notice, PageHeader, StatusBadge, Pagination } from "@/components/ui";
import { ActionButton } from "@/components/client/action-button";
import { JsonForm } from "@/components/client/json-form";
import { whatsappConfig } from "@/features/vendor-acquisition/whatsapp";
import { withinWindow } from "@/lib/whatsapp/protocol";
import { first, dateFmt } from "@/lib/page-data";

export const metadata:Metadata={title:"WhatsApp CRM"};
const base="/admin/acquisition/whatsapp", api="/api/admin/acquisition/whatsapp";
export default async function WhatsAppPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  await requirePageActor(base,"ADMIN");
  const sp=await searchParams, cfg=whatsappConfig(), id=first(sp.id), page=Math.max(1,Math.min(1000,Math.floor(Number(first(sp.page)))||1));
  const where={phoneNumberId:cfg.phoneNumberId};
  const [rows,total,open,received,delivered]=await Promise.all([
    db.whatsAppConversation.findMany({where,orderBy:{lastActivityAt:"desc"},skip:(page-1)*30,take:30,include:{lead:{select:{businessName:true}},messages:{take:1,orderBy:{createdAt:"desc"}}}}),
    db.whatsAppConversation.count({where}),
    db.whatsAppConversation.count({where:{...where,status:"OPEN"}}),
    db.whatsAppMessage.count({where:{conversation:where,direction:"INBOUND"}}),
    db.whatsAppMessage.count({where:{conversation:where,direction:"OUTBOUND",status:{in:["DELIVERED","READ"]}}})
  ]);
  const active=id?await db.whatsAppConversation.findFirst({where:{...where,id},include:{lead:{select:{id:true,businessName:true,status:true}},messages:{take:80,orderBy:{createdAt:"desc"}}}}):null;
  const windowOpen=withinWindow(active?.lastInboundAt??null);
  const suppressed=active?!!await db.suppressionRecord.findFirst({where:{channel:"WHATSAPP",value:{in:[active.recipient,active.recipient.slice(1)]}}}):false;
  const canDraft=active?.status==="OPEN" && windowOpen && !suppressed;
  return <div className="space-y-6">
    <PageHeader eyebrow="Vendor conversations" title="WhatsApp CRM" description="Manage inbound seller conversations, review suggested replies and monitor verified delivery in the same acquisition workspace." actions={<Link href="/admin/acquisition/outreach" className="glass-button px-4 py-2 text-sm">Email outreach</Link>}/>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[{label:"Conversations",value:total,Icon:MessageCircle},{label:"Open inbox",value:open,Icon:Inbox},{label:"Inbound messages",value:received,Icon:Clock3},{label:"Delivered / read",value:delivered,Icon:CheckCheck}].map(({label,value,Icon})=><div key={label} className="glass-panel p-4"><div className="flex justify-between text-xs font-semibold text-slate-500">{label}<Icon size={18} className="text-emerald-700"/></div><div className="mt-2 text-3xl font-semibold">{value}</div></div>)}
    </div>
    <Card title={<span className="flex items-center gap-2"><ShieldCheck size={20}/> Meta Business connection</span>} action={<Badge tone={cfg.ready?"ok":"warn"}>{cfg.ready?"Configuration present":"Setup required"}</Badge>}>
      <div className="flex flex-wrap items-center gap-2 mb-3"><Badge tone="neutral">{cfg.liveReady?"Live replies enabled":"Live sending paused"}</Badge><Badge tone="neutral">{cfg.testReady?"Sandbox test enabled":"Test disabled"}</Badge><Badge>Cap: {cfg.dailyCap} attempts/day</Badge><Badge>{cfg.draftAutomation?"Inbound draft workflow enabled":"Inbound draft workflow paused"}</Badge></div>
      <p className="text-sm text-muted">Use the official Meta Cloud API. Add the client-owned business account, phone-number ID, scoped access token, app secret, verify token and supported Graph API version in server settings. Never paste credentials into this page.</p>
      <div className="mt-3 rounded-xl border border-line bg-slate-50 p-3"><p className="text-xs font-semibold">Webhook callback (HTTPS)</p><code className="text-xs break-all">{process.env.APP_URL?.replace(/\/$/,"")||"https://your-acquisition-host"}/api/webhooks/whatsapp</code></div>
      {cfg.testReady?<div className="mt-3"><ActionButton url={api} body={{action:"test"}} success="Provider accepted the test; await recipient confirmation" confirm={{title:"Send a sandbox test?",message:"Send the Meta hello_world template only to the configured owner-controlled test recipient. One attempt per UTC day."}}>Send owner test</ActionButton></div>:<p className="mt-3 text-xs text-muted">Set WHATSAPP_TEST_ENABLED and the verified sandbox recipient only after Meta setup. No real vendor messages will be sent.</p>}
    </Card>
    <Card title="Opt-in template outreach"><p className="text-sm text-muted mb-3">Start an approved business conversation with a verified vendor who explicitly opted in. Meta may charge for template delivery. Preview and approve the exact provider template before sending.</p>{cfg.templateReady?<JsonForm url={api} extra={{action:"template"}} fields={[{name:"leadId",label:"Verified vendor lead ID",required:true},{name:"name",label:"Meta-approved template name",required:true},{name:"language",label:"Template language code",required:true,placeholder:"en_US"}]} submitLabel="Prepare template draft" success="Template draft prepared; review before sending" redirectField="conversation" redirectPrefix={base+"?id="}/>:<Notice tone="neutral">Template outreach is off until Meta templates, opt-in policy and message budget are approved.</Notice>}</Card>
    <div className="grid gap-4 lg:grid-cols-[minmax(250px,.8fr)_minmax(0,1.6fr)]">
    <Card title="Conversation inbox">
      {!rows.length?<EmptyState icon={<MessageCircle/>} title="No messages yet" description="Signed Meta webhook messages will appear here. No imported or invented leads."/>:<div className="divide-y divide-line">
      {rows.map(c=><Link key={c.id} href={base+"?id="+c.id+"&page="+page} className={"block rounded-xl p-3 "+(c.id===id?"bg-emerald-50":"hover:bg-slate-50")}><div className="flex justify-between gap-2 text-sm font-semibold"><span className="truncate">{c.lead?.businessName||c.recipient}</span><StatusBadge status={c.status}/></div><p className="text-xs truncate text-muted mt-1">{c.messages[0]?.body||"Awaiting message"}</p><p className="text-xs text-muted mt-1">{dateFmt(c.lastActivityAt,true)}</p></Link>)}
      </div>}
      <Pagination page={page} pages={Math.ceil(total/30)} hrefFor={p=>base+"?page="+p}/>
    </Card>
    <Card title={active?.lead?.businessName||active?.recipient||"Conversation details"}>
      {!active?<EmptyState icon={<Inbox/>} title="Select a conversation" description="Read and qualify inbound enquiries, link verified vendors, and review replies."/>:<div className="space-y-4">
        <div className="flex flex-wrap gap-2"><StatusBadge status={active.status}/><Badge tone={windowOpen?"ok":"warn"}>{windowOpen?"24-hour reply window open":"Reply window closed"}</Badge>{suppressed&&<Badge tone="danger">Opted out</Badge>}{active.lead&&<Link className="text-sm underline" href={"/admin/leads/"+active.lead.id}>Open vendor record</Link>}</div>
        {!active.lead&&<details className="rounded-xl border border-line p-3"><summary className="text-sm font-semibold cursor-pointer">Link verified existing vendor</summary><div className="mt-3"><JsonForm url={api} extra={{action:"link",id:active.id}} fields={[{name:"leadId",label:"Vendor lead ID",required:true,hint:"Copy the ID from the existing vendor detail URL; phone must match."},{name:"evidence",label:"Identity verification evidence",kind:"textarea",required:true}]} submitLabel="Link lead" success="Verified lead linked"/></div></details>}
        <div className="max-h-[560px] overflow-y-auto space-y-3 bg-slate-50/70 rounded-2xl p-3">
          {[...active.messages].reverse().map(m=><div key={m.id} className={"rounded-xl max-w-[95%] p-3 border "+(m.direction==="OUTBOUND"?"ml-auto bg-emerald-50 border-emerald-100":"mr-auto bg-white border-slate-200")}>
            <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p><div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted"><span>{dateFmt(m.eventAt||m.createdAt,true)}</span><StatusBadge status={m.status}/></div>
            {m.status==="DRAFT"&&<div className="flex gap-2 mt-2"><ActionButton url={api} body={{action:"approve",id:m.id}} success="Draft approved" disabled={m.kind==="approved_template"?active.status!=="OPEN"||suppressed:!canDraft} confirm={{title:"Approve this exact reply?",message:"Review wording and recipient. This does not send the message."}}>Approve</ActionButton><ActionButton url={api} body={{action:"cancel",id:m.id}} success="Draft cancelled">Discard</ActionButton></div>}
            {m.status==="APPROVED"&&<div className="mt-2 flex gap-2"><ActionButton url={api} body={{action:"send",id:m.id}} disabled={!cfg.liveReady||(m.kind==="approved_template"?active.status!=="OPEN"||suppressed||!cfg.templateReady:!canDraft)} disabledReason="Live sending disabled or window closed" success="Provider accepted the message; delivery pending" confirm={{title:"Send approved reply?",message:"Send to this conversation's verified recipient only. Delivery is confirmed by Meta status."}}>Send reply</ActionButton><ActionButton url={api} body={{action:"cancel",id:m.id}} success="Draft cancelled">Cancel</ActionButton></div>}
          </div>)}
        </div>
        {canDraft?<><JsonForm url={api} extra={{action:"draft",id:active.id}} fields={[{name:"body",label:"Compose a reviewed reply",kind:"textarea",required:true}]} submitLabel="Prepare draft" success="Draft prepared; review before sending" resetOnSuccess/><div className="flex gap-2"><ActionButton url={api} body={{action:"suggest",id:active.id}} success="Suggested reply saved for review">Suggest AI reply</ActionButton><ActionButton url={api} body={{action:"close",id:active.id}} success="Conversation closed">Close conversation</ActionButton></div></>:<Notice tone="neutral">Sending and drafting are blocked for closed, opted-out or expired conversations. Use the separate approved template flow for eligible opted-in vendors.</Notice>}
      </div>}
    </Card></div>
    <Card title="Acquisition workflow"><div className="grid gap-2 md:grid-cols-4">{["Inbound vendor enquiry","Review identity & permission","Prepare and approve reply","Seller registration & onboarding"].map((step,i)=><div key={step} className="rounded-xl border border-line p-3"><div className="text-xs text-muted">Step {i+1}</div><p className="text-sm font-semibold mt-1">{step}</p></div>)}</div><p className="text-xs text-muted mt-3">Optional inbound-interest workflow prepares an eligible draft for approval. Automatic sending, bulk campaigns and visual workflow execution are not enabled.</p></Card>
  </div>;
}
