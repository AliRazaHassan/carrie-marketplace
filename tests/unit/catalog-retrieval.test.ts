import { expect, it, vi } from "vitest";
vi.mock("@/features/catalog/service", () => ({ searchProducts: vi.fn() }));
import { searchProducts } from "@/features/catalog/service";
import { retrieveCatalog } from "@/features/ai-concierge/retrieval";
const search = vi.mocked(searchProducts);
const empty = { items: [], total: 0, page: 1, pageSize: 8, pages: 0 };
it("retrieves complementary intent terms and retains budget and public-search filters", async () => {
  search.mockResolvedValue(empty);
  await retrieveCatalog({ query: "need recovery", max_price_cents: 3000 });
  expect(search.mock.calls.some(([p]) => p.q === "massage")).toBe(true);
  for (const [p] of search.mock.calls) expect(p).toMatchObject({ maxPrice: 3000, inStock: true, pageSize: 8 });
  expect(search.mock.calls.length).toBeLessThanOrEqual(7);
});
it("does not broaden an exact catalog match", async () => {
  search.mockClear();
  const result = { ...empty, total: 1, items: [{ id: "p1" }] } as Awaited<ReturnType<typeof searchProducts>>;
  search.mockResolvedValue(result);
  expect(await retrieveCatalog({ query: "roller" })).toBe(result);
  expect(search).toHaveBeenCalledTimes(1);
});
