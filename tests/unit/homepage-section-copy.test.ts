import { describe, expect, it } from "vitest";
import { sectionCopy } from "@/features/homepage-builder/storefront";
import type { HomepageSection } from "@prisma/client";

function section(partial: Partial<HomepageSection>): HomepageSection {
  return {
    id: "1",
    key: "bestsellers",
    title: "Best sellers",
    subtitle: null,
    description: null,
    ctaLabel: null,
    ctaUrl: null,
    imageUrl: null,
    enabled: true,
    sortOrder: 0,
    config: {},
    publishedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...partial,
  };
}

describe("sectionCopy", () => {
  it("uses admin title and subtitle when present", () => {
    const copy = sectionCopy(section({ title: "Top picks", subtitle: "Curated for you", ctaLabel: "Shop", ctaUrl: "/products" }), "Fallback");
    expect(copy.title).toBe("Top picks");
    expect(copy.description).toBe("Curated for you");
    expect(copy.linkLabel).toBe("Shop");
    expect(copy.href).toBe("/products");
  });

  it("falls back when section missing", () => {
    const copy = sectionCopy(undefined, "Default title", "Default body");
    expect(copy.title).toBe("Default title");
    expect(copy.description).toBe("Default body");
  });
});
