import { expect, it } from "vitest";
import { shoppingSearchContext } from "@/features/ai-concierge/search-context";
it("keeps the customer's $100 budget in cents", () => {
 expect(shoppingSearchContext([], "Yoga mats under $100")).toMatchObject({ query: "yoga mats", max_price_cents: 10000 });
});
it("retains the request across the reported yes/show-me follow-ups", () => {
 const history = [{ role: "user", content: "Yoga mats under $100" }];
 for (const message of ["yes", "show me something", "yes i am open"]) {
  expect(shoppingSearchContext(history, message)).toMatchObject({ query: message === "yes i am open" ? undefined : "yoga mats", max_price_cents: 10000 });
  history.push({ role: "user", content: message });
 }
});
it("honors a new product and budget and does not override order or comparison intents", () => {
 const history = [{ role: "user", content: "Yoga mats under $100" }];
 expect(shoppingSearchContext(history, "resistance bands under $25")).toMatchObject({ query: "resistance bands", max_price_cents: 2500 });
 expect(shoppingSearchContext(history, "Where is my order?")).toBeUndefined();
 expect(shoppingSearchContext(history, "compare them")).toBeUndefined();
});

it("retains the product on a budget-only change and browses on an explicit alternatives request", () => {
 const history=[{role:"user",content:"Yoga mats under $100"}];
 expect(shoppingSearchContext(history,"Only under $20 please")).toMatchObject({query:"yoga mats",max_price_cents:2000});
 expect(shoppingSearchContext(history,"yes show alternatives")).toMatchObject({query:undefined,max_price_cents:10000});
 expect(shoppingSearchContext([],"show me something")).toEqual({});
});
