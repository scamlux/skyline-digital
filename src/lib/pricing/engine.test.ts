import { describe, expect, it } from "vitest";
import { computePricing } from "./engine";

// Фиксирует текущее поведение движка (часы по ролям × ставка) перед
// любыми изменениями прайса — TODO.md «Vitest на денежную логику».
describe("computePricing", () => {
  it("prices the base website as Σ hours × role rate", () => {
    const p = computePricing({ projectType: "website", features: [], addons: [], urgency: "normal" });

    expect(p.subtotal).toBe(1002);
    expect(p.total).toBe(1002);
    expect(p.urgencyAmount).toBe(0);
    expect(p.roleBreakdown.reduce((s, r) => s + r.sum, 0)).toBe(p.subtotal);
  });

  it("shows a ±12% range rounded to $50", () => {
    const p = computePricing({ projectType: "website", features: [], addons: [], urgency: "normal" });

    expect(p.totalMin).toBe(900);
    expect(p.totalMax).toBe(1100);
  });

  it("adds 35% for an urgent launch and shortens the timeline", () => {
    const normal = computePricing({ projectType: "webApp", features: [], addons: [], urgency: "normal" });
    const urgent = computePricing({ projectType: "webApp", features: [], addons: [], urgency: "urgent" });

    expect(urgent.urgencyAmount).toBe(Math.round(normal.subtotal * 0.35));
    expect(urgent.total).toBe(normal.subtotal + urgent.urgencyAmount);
    expect(urgent.estimatedWeeks).toBeLessThanOrEqual(normal.estimatedWeeks);
  });

  it("derives weeks from dev+design+qa hours at 28 h/week", () => {
    const p = computePricing({ projectType: "website", features: [], addons: [], urgency: "normal" });

    expect(p.estimatedWeeks).toBe(2); // 32 + 14 + 6 = 52 h
  });

  it("ignores unknown feature and addon keys", () => {
    const base = computePricing({ projectType: "website", features: [], addons: [], urgency: "normal" });
    const junk = computePricing({ projectType: "website", features: ["nope"], addons: ["nope"], urgency: "normal" });

    expect(junk.total).toBe(base.total);
  });

  it("adds selected features and addons to the price", () => {
    const base = computePricing({ projectType: "website", features: [], addons: [], urgency: "normal" });
    const more = computePricing({ projectType: "website", features: ["landing"], addons: ["seo"], urgency: "normal" });

    expect(more.total).toBeGreaterThan(base.total);
  });

  it("flags a free-text custom note without pricing it", () => {
    const p = computePricing({ projectType: "other", features: [], addons: [], urgency: "normal", customNote: "  чат-бот  " });

    expect(p.hasCustom).toBe(true);
    expect(p.estimatedWeeks).toBeGreaterThanOrEqual(1);
  });

  it("keeps the normal-pace weeks next to the compressed urgent timeline", () => {
    const normal = computePricing({ projectType: "webApp", features: [], addons: [], urgency: "normal" });
    const urgent = computePricing({ projectType: "webApp", features: [], addons: [], urgency: "urgent" });

    expect(normal.baseWeeks).toBe(normal.estimatedWeeks);
    expect(urgent.baseWeeks).toBe(normal.estimatedWeeks);
  });
});

