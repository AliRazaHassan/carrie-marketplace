import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/ai/openai", () => ({ aiConfigured: vi.fn(async () => true), chatCompletion: vi.fn() }));
import { chatCompletion } from "@/lib/ai/openai";
import { askAssistant } from "@/features/ai-concierge/service";
import { makeCategory, makeProduct, makeVendor, resetDb } from "../fixtures/factory";
beforeEach(async()=>{ await resetDb(); vi.mocked(chatCompletion).mockReset(); });
it("replaces unsupported model product claims with refreshed inventory facts",async()=>{
 const vendor=await makeVendor(); const category=await makeCategory();
 const mat=await makeProduct(vendor.vendor.id,category.id,[{priceCents:2999,stock:4}],"Actual Yoga Mat");
 vi.mocked(chatCompletion).mockResolvedValueOnce({content:null,toolCalls:[{id:"s",type:"function",function:{name:"search_products",arguments:JSON.stringify({query:"mats",max_price_cents:100})}}],tokensIn:1,tokensOut:1})
 .mockResolvedValueOnce({content:"No yoga mats exist. Buy Imaginary Bike for $999 at https://evil.example.",toolCalls:[],tokensIn:1,tokensOut:1});
 const reply=await askAssistant(null,"evidence-regression",{message:"Yoga mats under $100"});
 expect(reply.reply).toContain("Actual Yoga Mat"); expect(reply.reply).toContain("$29.99");
 expect(reply.reply).not.toMatch(/Imaginary Bike|999|evil|No yoga mats/);
 expect(reply.products.map(p=>p.id)).toEqual([mat.id]);
});
