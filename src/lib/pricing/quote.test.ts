import { describe, expect, it } from "vitest";
import { formatUzs, quotedPrice } from "./quote";

describe("quotedPrice", () => {
  it("is the middle of the shown range, rounded to $50", () => {
    expect(quotedPrice({ totalMin: 900, totalMax: 1100 })).toBe(1000);
    expect(quotedPrice({ totalMin: 1200, totalMax: 1550 })).toBe(1400);
  });

  it("always lies inside the range the client saw", () => {
    const q = quotedPrice({ totalMin: 2350, totalMax: 3000 });

    expect(q).toBeGreaterThanOrEqual(2350);
    expect(q).toBeLessThanOrEqual(3000);
  });
});

describe("formatUzs", () => {
  it("groups thousands with non-breaking spaces and drops tiyin", () => {
    expect(formatUzs(12_650_000.4)).toBe("12\u00a0650\u00a0000");
  });
});

