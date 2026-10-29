import { describe, expect, it } from "vitest";
import { allocateProRata, applyBps, bpsToPercentLabel, parseMoneyInput, splitByWeights } from "@/lib/money";

describe("money", () => {
  it("applies basis points with half-up rounding", () => {
    expect(applyBps(1000, 1000)).toBe(100);
    expect(applyBps(1005, 1000)).toBe(101); // 100.5 → 101
    expect(applyBps(1004, 1000)).toBe(100); // 100.4 → 100
    expect(applyBps(333, 1250)).toBe(42); // 41.625 → 42
    expect(applyBps(0, 1500)).toBe(0);
  });

  it("rejects floats and invalid rates", () => {
    expect(() => applyBps(10.5, 100)).toThrow();
    expect(() => applyBps(100, 10_001)).toThrow();
    expect(() => applyBps(-1, 100)).toThrow();
  });

  it("allocates pro-rata so successive parts sum exactly to the total", () => {
    const total = 1001;
    const parts = [1, 1, 1].map((_, i) => allocateProRata(total, 3, i, 1));
    expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    expect(allocateProRata(100, 4, 0, 4)).toBe(100);
    expect(() => allocateProRata(100, 2, 1, 2)).toThrow();
  });

  it("splits by weights with largest remainder", () => {
    expect(splitByWeights(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitByWeights(7, [2000, 1000]).reduce((a, b) => a + b, 0)).toBe(7);
    expect(splitByWeights(0, [1, 2])).toEqual([0, 0]);
  });

  it("parses user money input exactly", () => {
    expect(parseMoneyInput("19.99")).toBe(1999);
    expect(parseMoneyInput("$1,234.5")).toBe(123450);
    expect(parseMoneyInput("0.10")).toBe(10);
    expect(() => parseMoneyInput("1.999")).toThrow();
    expect(() => parseMoneyInput("abc")).toThrow();
  });

  it("formats basis points as percentages", () => {
    expect(bpsToPercentLabel(1000)).toBe("10%");
    expect(bpsToPercentLabel(1250)).toBe("12.5%");
    expect(bpsToPercentLabel(1275)).toBe("12.75%");
  });
});
