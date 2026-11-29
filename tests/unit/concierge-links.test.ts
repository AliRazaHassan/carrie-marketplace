import { expect, it } from "vitest";
import { groundedLinks } from "@/features/ai-concierge/grounded-links";
it("keeps verified product navigation on this marketplace even if the model invents a host", () => {
  const seen = new Map([["yoga-mat", {}]]);
  expect(groundedLinks('[View](https://wrong-store.example/products/yoga-mat)', seen)).toBe('[View](/products/yoga-mat)');
  expect(groundedLinks('[View](/products/yoga-mat)', seen)).toBe('[View](/products/yoga-mat)');
});
it("removes ungrounded products and unrelated external destinations", () => {
  const seen = new Map([["yoga-mat", {}]]);
  expect(groundedLinks('https://evil.example/checkout /products/fake https://evil.example/products/fake', seen)).not.toMatch(/evil|products\/fake/);
});
