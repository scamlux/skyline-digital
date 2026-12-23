import { describe, expect, it } from "vitest";
import { computePricing } from "@/lib/pricing/engine";
import { quotedPrice } from "@/lib/pricing/quote";
import type { ProjectConfiguration } from "@/lib/pricing/types";
import { DOC_LOCALES } from "@/lib/locale";
import { buildProposal, printable, type ProposalInput } from "./data";

const cfg = (o: Partial<ProjectConfiguration> = {}): ProjectConfiguration => ({
  projectType: "website", features: ["landing"], addons: [], urgency: "normal", ...o,
});
const build = (configuration: ProjectConfiguration, o: Partial<ProposalInput> = {}) =>
  buildProposal({
    locale: "ru",
    configuration,
    pricing: o.pricing ?? computePricing(configuration),
    proposal: { projectTitle: "Сайт клиники", summary: "Нужен сайт.", objectives: ["Запись онлайн"] },
    issuedAt: new Date("2026-12-23T20:30:00Z"),
    fxRate: 12_650,
    ...o,
  });

describe("buildProposal", () => {
  it("lists every paid item, including add-ons", () => {
    const d = build(cfg({ features: ["landing", "blog"], addons: ["seo", "branding"] }));

    expect(new Set(d.items.map((i) => i.title))).toEqual(new Set(["Сайт: основа", "Лендинг", "Блог", "Брендинг", "SEO"]));
    expect(d.items).toHaveLength(5);
  });

  it("never promises an admin panel that was not ordered", () => {
    expect(build(cfg()).excluded.join()).toContain("Админ-панель");
    expect(build(cfg({ features: ["adminPanel"] })).excluded.join()).not.toContain("Админ-панель");
  });

  it("shows the same price as the lead, and both payments add up to it", () => {
    const d = build(cfg());
    const n = (s: string) => Number(s.replace(/\D/g, ""));

    expect(n(d.price.usd)).toBe(quotedPrice(computePricing(cfg())));
    expect(n(d.prepay.usd) + n(d.postpay.usd)).toBe(n(d.price.usd));
    expect(n(d.prepay.uzs) + n(d.postpay.uzs)).toBe(n(d.price.uzs));
  });

  it("dates the document by Tashkent time and adds the validity date", () => {
    const d = build(cfg());

    expect(d.date).toBe("24.12.2026");
    expect(d.validUntil).toBe("07.01.2027");
  });

  it("is complete without the AI: only the task block disappears", () => {
    const d = build(cfg(), { isFallback: true });

    expect(d.task).toBeNull();
    expect(d.items.length).toBeGreaterThan(0);
    expect(d.stages).toHaveLength(4);
  });

  it("does not offer hosting with pure design work", () => {
    expect(build(cfg({ projectType: "uiux", features: ["wireframes"] })).notes.join()).not.toContain("Хостинг");
  });

  it("reads estimates saved before the current schema", () => {
    const old = { projectType: "website" } as unknown as ProjectConfiguration;

    const d = build(old, { pricing: { totalMin: 900, totalMax: 1100, estimatedWeeks: 2 } as never, proposal: {} });

    expect(JSON.stringify(d)).not.toMatch(/undefined|NaN/);
    expect(d.project).toBe("Сайт: основа");
  });

  it("has every text in every language, printable by the document font", () => {
    for (const locale of DOC_LOCALES) {
      const d = build(cfg({ features: ["ecommerce", "payment", "integration1c"], urgency: "urgent", customNote: "x" }), { locale });
      const texts = [...d.items.map((i) => i.title), ...d.excluded, ...d.needs, ...d.notes, ...d.stages.map((s) => s.name), d.copy.nextText];
      for (const text of texts) {
        expect(text).toBeTruthy();
        expect(printable(text)).toBe(text.replace(/ʻ/g, "‘"));
      }
    }
  });
});

describe("printable", () => {
  it("keeps Russian and Uzbek, drops what the font cannot draw", () => {
    expect(printable("Oʻquv «Шаг» № 5 – Ғ")).toBe("O‘quv «Шаг» № 5 – Ғ");
    expect(printable("Клиника 🦷 Čapek\n→ 中")).toBe("Клиника Capek");
  });
});
