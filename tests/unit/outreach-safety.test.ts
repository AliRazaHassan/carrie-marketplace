import { expect, it } from "vitest";
import { classifyReplyHeuristic, normalizeRecipient, permissionMatches } from "@/features/vendor-acquisition/compliance";
import { parseCsvCatalog } from "@/features/vendor-acquisition/catalog";
import { assertLeadTransition } from "@/features/vendor-acquisition/pipeline";

it("requires evidence for the exact normalized recipient", () => {
  const permit = { granted: true, recipient: "team@example.com", evidenceNote: "Confirmed email opt-in via business contact" };
  expect(permissionMatches(permit, normalizeRecipient(" Team@Example.com ", "EMAIL"))).toBe(true);
  expect(permissionMatches(permit, "other@example.com")).toBe(false);
  expect(permissionMatches({ ...permit, recipient: null }, "team@example.com")).toBe(false);
  expect(permissionMatches({ ...permit, evidenceNote: "" }, "team@example.com")).toBe(false);
});
it("does not mistake negative language for a catalog or interested reply", () => {
  expect(classifyReplyHeuristic("Please do not send me a price list")).toBe("UNCLEAR");
  expect(classifyReplyHeuristic("Please stop emailing me")).toBe("UNSUBSCRIBE");
  expect(classifyReplyHeuristic("I've attached our catalog")).toBe("SENDS_CATALOG");
});
it("does not reopen a suppressed lead through the generic move action", () => {
  expect(() => assertLeadTransition("DO_NOT_CONTACT", "DISCOVERED")).toThrow();
});
it("treats dollar prices consistently, without guessing cents from magnitude", () => {
  const rows = parseCsvCatalog('name,cost,price,description\nTable,1000,1250.50,Wooden table\nChair,-2,abc,Chair');
  expect(rows[0]).toMatchObject({ costCents: 100000, suggestedPriceCents: 125050 });
  expect(rows[1].issues).toContain("Invalid cost in USD");
  expect(rows[1].issues).toContain("Invalid selling price in USD");
});
