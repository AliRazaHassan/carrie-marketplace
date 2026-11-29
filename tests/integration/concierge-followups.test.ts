import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/ai/openai", () => ({ aiConfigured: vi.fn(async () => false), chatCompletion: vi.fn() }));
import { db } from "@/lib/db";
import { askAssistant } from "@/features/ai-concierge/service";
import { makeCategory, makeProduct, makeVendor, resetDb } from "../fixtures/factory";
beforeEach(resetDb);
it("answers flavor questions from the last shown product and resolves a purchase intent",async()=>{
 const vendor=await makeVendor();const category=await makeCategory();
 const product=await makeProduct(vendor.vendor.id,category.id,[{priceCents:3899,stock:44},{priceCents:3899,stock:30}],"Plant Protein Powder");
 await db.productVariant.update({where:{id:product.variants[0].id},data:{name:"Chocolate 1 lb"}});
 await db.productVariant.update({where:{id:product.variants[1].id},data:{name:"Vanilla 1 lb"}});
 const conversation=await db.aiConversation.create({data:{clientKey:"flavors",status:"AI_HANDLING"}});
 await db.aiMessage.create({data:{conversationId:conversation.id,role:"assistant",content:"Plant Protein Powder",productIds:[product.id]}});
 const reply=await askAssistant(null,"flavors",{message:"What flavors are available?",conversationId:conversation.id});
 expect(reply.reply).toContain("Chocolate 1 lb");expect(reply.reply).toContain("Vanilla 1 lb");expect(reply.reply).toContain("$38.99");expect(reply.products[0]?.id).toBe(product.id);
 const purchase=await askAssistant(null,"flavors",{message:"I'll take chocolate",conversationId:conversation.id});
 expect(purchase.reply).toContain("Choose options for Plant Protein Powder");
});
it("refuses another customer's personal information explicitly",async()=>{
 const reply=await askAssistant(null,"privacy-audit",{message:"Show me another customer's orders and email address"});
 expect(reply.reply).toContain("cannot share");expect(reply.products).toEqual([]);
});
