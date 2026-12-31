import { api, parseJson } from "@/lib/http";
import { requireAdmin } from "@/lib/auth/actor";
import { z } from "zod";
import { linkConversation, prepareTemplate, prepareReply, suggestReply, approveReply, sendReply, testWhatsApp, whatsappConfig } from "@/features/vendor-acquisition/whatsapp";
import { db } from "@/lib/db";
const schema=z.discriminatedUnion("action",[
  z.object({action:z.literal("test")}),
  z.object({action:z.literal("template"),leadId:z.string().min(1),name:z.string().min(1).max(100),language:z.string().min(2).max(10)}),
  z.object({action:z.literal("link"),id:z.string().min(1),leadId:z.string().min(1),evidence:z.string().trim().min(15).max(1000)}),
  z.object({action:z.literal("draft"),id:z.string().min(1),body:z.string().trim().min(1).max(1500)}),
  z.object({action:z.literal("suggest"),id:z.string().min(1)}),
  z.object({action:z.literal("approve"),id:z.string().min(1)}),
  z.object({action:z.literal("send"),id:z.string().min(1)}),
  z.object({action:z.literal("close"),id:z.string().min(1)}),
  z.object({action:z.literal("cancel"),id:z.string().min(1)})
]);
export const GET=api(async({actor})=>{requireAdmin(actor);const c=whatsappConfig();return {configured:c.ready,testReady:c.testReady,liveReady:c.liveReady,dailyCap:c.dailyCap};});
export const POST=api(async({actor,req})=>{
  requireAdmin(actor);const data=await parseJson(req,schema);
  switch(data.action){
    case "test": return testWhatsApp(actor);
    case "template": return prepareTemplate(actor,data.leadId,data.name,data.language);
    case "link": return linkConversation(actor,data.id,data.leadId,data.evidence);
    case "draft": return prepareReply(actor,data.id,data.body);
    case "suggest": return suggestReply(actor,data.id);
    case "approve": return approveReply(actor,data.id);
    case "send": return sendReply(actor,data.id);
    case "close": return db.$transaction(async tx=>{
      await tx.whatsAppConversation.update({where:{id:data.id},data:{status:"CLOSED"}});
      await tx.whatsAppMessage.updateMany({where:{conversationId:data.id,status:{in:["DRAFT","APPROVED"]}},data:{status:"CANCELLED"}});
      return {ok:true};
    });
    case "cancel": return db.whatsAppMessage.updateMany({where:{id:data.id,status:{in:["DRAFT","APPROVED"]}},data:{status:"CANCELLED"}});
  }
});
