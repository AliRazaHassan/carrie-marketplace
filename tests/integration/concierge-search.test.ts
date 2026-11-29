import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/ai/openai", () => ({ aiConfigured: vi.fn(async () => true), chatCompletion: vi.fn() }));
import { chatCompletion } from "@/lib/ai/openai";
import { askAssistant } from "@/features/ai-concierge/service";
import { makeCategory, makeProduct, makeVendor, resetDb } from "../fixtures/factory";

beforeEach(async () => { await resetDb(); vi.mocked(chatCompletion).mockReset(); });
it("finds yoga mats under $100 across the reported follow-ups despite wrong model cents/category", async () => {
 const vendor = await makeVendor(); const category = await makeCategory("Yoga & Mindfulness");
 const mat = await makeProduct(vendor.vendor.id, category.id, [{priceCents:2999,stock:34}], "Extra-Thick Yoga Mat");
 await makeProduct(vendor.vendor.id, category.id, [{priceCents:15000,stock:3}], "Premium Yoga Mat");
 let conversationId: string | undefined;
 for (const message of ["Yoga mats under $100", "yes", "show me something", "yes i am open"]) {
  vi.mocked(chatCompletion).mockReset();
  vi.mocked(chatCompletion).mockResolvedValueOnce({content:null,toolCalls:[{id:"search",type:"function",function:{name:"search_products",arguments:JSON.stringify({query:"fitness mats",category:"invented-yoga-slug",max_price_cents:100})}}],tokensIn:1,tokensOut:1})
   .mockImplementationOnce(async opts => {
    const tool = opts.messages.find(m => m.role === "tool");
    const result = JSON.parse(tool!.content!);
    expect(result.items.map((p: {slug:string})=>p.slug)).toEqual([mat.slug]);
    return {content:`Extra-Thick Yoga Mat — $29.99 /products/${mat.slug}`,toolCalls:[],tokensIn:1,tokensOut:1};
   });
  const reply = await askAssistant(null,"yoga-regression",{message,conversationId});
  conversationId = reply.conversationId;
  expect(reply.mode).toBe(message === "yes" ? "catalog-search" : "llm"); expect(reply.products.map(p=>p.id)).toEqual([mat.id]);
 }
});
