import { expect, it } from "vitest";
import { renderRetrievedRecommendations } from "@/features/ai-concierge/recommendations";
it("renders only in-stock catalog records without model-generated facts or markup", () => {
 const item = { id:"1",slug:"mat",title:"Actual Mat",vendorName:"Actual Shop",priceCents:2999,inStock:true,imageUrl:null,url:"/products/mat" };
 const text=renderRetrievedRecommendations([item,{...item,id:"2",title:"Sold Out Mat",inStock:false}],"USD");
 expect(text).toContain("Actual Mat"); expect(text).toContain("$29.99"); expect(text).not.toContain("Sold Out Mat"); expect(text).not.toContain("**");
});
it("offers real catalog navigation rather than inventing alternatives for no matches", () => {
 expect(renderRetrievedRecommendations([],"USD")).toContain("couldn’t find an in-stock match");
});
