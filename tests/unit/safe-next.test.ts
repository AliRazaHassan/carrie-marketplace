import { expect, it } from "vitest";
import { safeNext } from "@/lib/safe-next";

it("keeps same-site destinations", () => {
  for (const p of ["/checkout", "/products?q=yoga&min=10", "/account#orders", "/"]) expect(safeNext(p, "/account")).toBe(p);
});

it("falls back when a browser would leave the site", () => {
  const hostile = [undefined, "", "account", "https://evil.example", "//evil.example", "/\\evil.example", "/\\/evil.example", "/\t/evil.example", "/\n\\evil.example", "/.//evil.example", "/a/..//evil.example", "javascript:alert(1)"];
  for (const p of hostile) expect(safeNext(p, "/account")).toBe("/account");
});
