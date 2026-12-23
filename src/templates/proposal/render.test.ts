import { describe, expect, it } from "vitest";
import { computePricing } from "@/lib/pricing/engine";
import { addonKeys, featuresByType } from "@/lib/pricing/rules";
import type { ProjectConfiguration } from "@/lib/pricing/types";
import { renderProposalPdf } from "./render";

const pages = (pdf: Uint8Array) => (Buffer.from(pdf).toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
const render = (configuration: ProjectConfiguration, o: object = {}) =>
  renderProposalPdf({
    locale: "ru", configuration, pricing: computePricing(configuration), issuedAt: new Date(), fxRate: 12_650,
    proposal: { projectTitle: "Магазин", summary: "Нужен магазин.", objectives: ["Принимать заказы"] }, ...o,
  });

describe("renderProposalPdf", () => {
  it("makes a two-page PDF for an ordinary order, without a browser", async () => {
    const pdf = await render({ projectType: "website", features: ["landing"], addons: ["seo"], urgency: "normal" });

    expect(Buffer.from(pdf).subarray(0, 5).toString()).toBe("%PDF-");
    expect(pages(pdf)).toBe(2);
  });

  it("flows onto more pages instead of cutting when everything is selected and texts are long", async () => {
    const pdf = await render(
      { projectType: "website", features: featuresByType.website, addons: addonKeys, urgency: "urgent", customNote: "ж".repeat(500) },
      { company: "A".repeat(120), proposal: { projectTitle: "W".repeat(120), summary: "слово ".repeat(400), objectives: Array(4).fill("цель ".repeat(60)) } },
    );

    expect(pages(pdf)).toBeGreaterThan(2);
  });
});
