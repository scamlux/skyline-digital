import { describe, expect, it } from "vitest";
import { computePricing } from "./engine";
import { priceItems } from "./items";
import { quotedPrice } from "./quote";
import { addonKeys, featuresByType } from "./rules";
import type { ProjectConfiguration, ProjectType } from "./types";

const TYPES = Object.keys(featuresByType) as ProjectType[];
const sum = (cfg: ProjectConfiguration) =>
  priceItems(cfg, computePricing(cfg)).reduce((s, i) => s + (i.usd ?? NaN), 0);

describe("priceItems", () => {
  it("always adds up to the quoted price, for every type, with and without urgency", () => {
    for (const projectType of TYPES) {
      const all = featuresByType[projectType];
      for (let n = 0; n <= all.length; n++) {
        for (const urgency of ["normal", "urgent"] as const) {
          for (const addons of [[], addonKeys]) {
            const cfg = { projectType, features: all.slice(0, n), addons, urgency };
            expect(sum(cfg), JSON.stringify(cfg)).toBe(quotedPrice(computePricing(cfg)));
          }
        }
      }
    }
  });

  it("lists paid add-ons: the client must see what he pays for", () => {
    const cfg: ProjectConfiguration = { projectType: "website", features: ["landing"], addons: ["seo", "branding"], urgency: "normal" };

    expect(priceItems(cfg, computePricing(cfg)).map((i) => i.key)).toEqual(["website", "landing", "seo", "branding"]);
  });

  it("hides line prices when an old estimate no longer matches the catalog", () => {
    const cfg: ProjectConfiguration = { projectType: "website", features: ["landing"], addons: [], urgency: "normal" };

    const items = priceItems(cfg, { totalMin: 4000, totalMax: 5000 });

    expect(items).toHaveLength(2);
    expect(items.every((i) => i.usd === null)).toBe(true);
  });
});
