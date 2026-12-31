import { afterAll, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { persistEvent, linkConversation, prepareTemplate, prepareReply, approveReply, sendReply, testWhatsApp } from "@/features/vendor-acquisition/whatsapp";
import { setContactPermission } from "@/features/vendor-acquisition/compliance";
import { parseEvents } from "@/lib/whatsapp/protocol";
import { addManualLead } from "@/features/vendor-recruitment/service";
const enabled=process.env.RUN_ISOLATED_DB_TESTS==="true" && /127\.0\.0\.1:55439\/acq_test$/.test(process.env.DATABASE_URL??"");
const actor={userId:"fixture-admin",role:"ADMIN" as const,name:"Fixture",email:"fixture@example.com"};
afterAll(async()=>{if(enabled)await db.$disconnect();});
it.skipIf(!enabled)("isolated WhatsApp: webhook deduplication, permission gate, approval, delivery, opt-out and owner sandbox",async()=>{
  for(const [k,v] of Object.entries({WHATSAPP_PHONE_NUMBER_ID:"456",WHATSAPP_BUSINESS_ACCOUNT_ID:"123",WHATSAPP_GRAPH_VERSION:"v27.0",WHATSAPP_ACCESS_TOKEN:"fixture",WHATSAPP_APP_SECRET:"fixture",WHATSAPP_VERIFY_TOKEN:"fixture",WHATSAPP_TEST_ENABLED:"true",WHATSAPP_TEST_RECIPIENT:"+15550101002",WHATSAPP_OUTREACH_ENABLED:"false",WHATSAPP_DRAFT_AUTOMATION_ENABLED:"true",WHATSAPP_TEMPLATES_ENABLED:"true"}))vi.stubEnv(k,v);
  const fetchMock=vi.fn(async(url:URL|string)=>new Response(JSON.stringify(String(url).includes("message_templates")
    ? {data:[{id:"template-fixture",name:"vendor_intro",language:"en_US",status:"APPROVED",category:"MARKETING",components:[{type:"BODY",text:"Thanks for requesting more information about Abundance Exchange. Reply to learn more."}]}]}
    : {messages:[{id:"wamid.fixture"+Math.random()}]}),{status:200}));
  vi.stubGlobal("fetch",fetchMock);
  try{
    const current=new Date(Date.now()-1000), recipient="+15550101000";
    const inbound={kind:"inbound" as const,providerId:"wa-inbound-001",recipient,phoneNumberId:"456",body:"How does it work?",messageKind:"text",at:current};
    await persistEvent(inbound);await persistEvent(inbound);
    const c=await db.whatsAppConversation.findUniqueOrThrow({where:{phoneNumberId_recipient:{phoneNumberId:"456",recipient}}});
    expect(await db.whatsAppMessage.count({where:{conversationId:c.id}})).toBe(1);
    const lead=await addManualLead(actor,{businessName:"Synthetic WhatsApp Vendor",sourceUrl:"https://example.com/whatsapp",phone:recipient});
    await linkConversation(actor,c.id,lead.id,"Phone matches verified synthetic business contact");
    await expect(prepareReply(actor,c.id,"Welcome!")).rejects.toMatchObject({code:"FORBIDDEN"});
    await setContactPermission(actor,lead.id,{channel:"WHATSAPP",granted:true,recipient,source:"fixture",evidenceNote:"Synthetic explicit WhatsApp permission for test"});
    await persistEvent({...inbound,providerId:"wa-inbound-002",body:"I am interested",at:new Date()});
    const m=await db.whatsAppMessage.findFirstOrThrow({where:{conversationId:c.id,status:"DRAFT"}});
    expect(m.direction).toBe("OUTBOUND");
    await approveReply(actor,m.id);
    await expect(sendReply(actor,m.id)).rejects.toMatchObject({code:"INTEGRATION_UNAVAILABLE"});
    expect(fetchMock).toHaveBeenCalledTimes(0);
    vi.stubEnv("WHATSAPP_OUTREACH_ENABLED","true");
    expect(await sendReply(actor,m.id)).toEqual({status:"ACCEPTED"});
    const sent=await db.whatsAppMessage.findUniqueOrThrow({where:{id:m.id}});
    expect(sent.providerId).toBeTruthy();
    const status={kind:"status",providerId:sent.providerId!,phoneNumberId:"456",recipient,status:"DELIVERED",at:new Date(),key:"status-fixture-001"} as ReturnType<typeof parseEvents>[number];
    await persistEvent(status);await persistEvent(status);
    expect((await db.whatsAppMessage.findUniqueOrThrow({where:{id:m.id}})).status).toBe("DELIVERED");
    await expect(sendReply(actor,m.id)).rejects.toMatchObject({code:"CONFLICT"});
    await persistEvent({...inbound,providerId:"wa-inbound-003",body:"STOP",at:new Date()});
    await expect(prepareReply(actor,c.id,"Should be blocked")).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(await db.suppressionRecord.findFirst({where:{channel:"WHATSAPP",value:recipient}})).toBeTruthy();
    await testWhatsApp(actor);
    await expect(testWhatsApp(actor)).rejects.toMatchObject({code:"CONFLICT"});
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const invitedLead=await addManualLead(actor,{businessName:"Synthetic Opt-In Vendor",sourceUrl:"https://example.com/optin",phone:"+15550101003"});
    await expect(prepareTemplate(actor,invitedLead.id,"vendor_intro","en_US")).rejects.toMatchObject({code:"FORBIDDEN"});
    await setContactPermission(actor,invitedLead.id,{channel:"WHATSAPP",granted:true,recipient:"+15550101003",source:"fixture",evidenceNote:"Synthetic recipient granted explicit WhatsApp marketing opt-in"});
    const tpl=await prepareTemplate(actor,invitedLead.id,"vendor_intro","en_US");
    await approveReply(actor,tpl.draftId);
    await sendReply(actor,tpl.draftId);
    await expect(prepareTemplate(actor,invitedLead.id,"vendor_intro","en_US")).rejects.toMatchObject({code:"FORBIDDEN"});
    expect(fetchMock.mock.calls.filter(([url])=>String(url).endsWith("/messages"))).toHaveLength(3);
  }finally{vi.unstubAllGlobals();vi.unstubAllEnvs();}
});
