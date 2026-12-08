import { describe, expect, it } from "vitest";
import { marketEstimate, priceFigures, stageWeekLabels, weeksPhrase } from "./numbers";

describe("weeksPhrase", () => {
  it("declines «неделя» by Russian plural rules", () => {
    expect(weeksPhrase(1)).toBe("1 неделя");
    expect(weeksPhrase(2)).toBe("2 недели");
    expect(weeksPhrase(5)).toBe("5 недель");
    expect(weeksPhrase(11)).toBe("11 недель");
    expect(weeksPhrase(21)).toBe("21 неделя");
    expect(weeksPhrase(22)).toBe("22 недели");
  });
});

describe("stageWeekLabels", () => {
  it("gives four labels that never go past the project length", () => {
    for (const w of [1, 2, 3, 4, 5, 6, 9, 13]) {
      const labels = stageWeekLabels(w);
      expect(labels).toHaveLength(4);
      for (const l of labels) {
        const nums = (l.match(/\d+/g) ?? []).map(Number);
        expect(Math.max(...nums)).toBeLessThanOrEqual(w);
      }
    }
  });

  it("splits weeks into consecutive ranges without overlaps", () => {
    expect(stageWeekLabels(4)).toEqual(["Неделя 1", "Неделя 2", "Неделя 3", "Неделя 4"]);
    expect(stageWeekLabels(6)).toEqual(["Недели 1–2", "Неделя 3", "Недели 4–5", "Неделя 6"]);
    expect(stageWeekLabels(8)).toEqual(["Недели 1–2", "Недели 3–4", "Недели 5–6", "Недели 7–8"]);
  });

  it("lets short projects share a week between stages", () => {
    expect(stageWeekLabels(1)).toEqual(["Неделя 1", "Неделя 1", "Неделя 1", "Неделя 1"]);
    expect(stageWeekLabels(2)).toEqual(["Неделя 1", "Неделя 1", "Неделя 2", "Неделя 2"]);
  });
});

describe("marketEstimate", () => {
  it("prices a six-role Tashkent team by load × months × monthly rate", () => {
    const m = marketEstimate(4);

    expect(m.months).toBe(1);
    expect(m.rows).toHaveLength(6);
    const dev = m.rows.find((r) => r.role === "Разработчик");
    expect(dev).toMatchObject({ rate: 15_000_000, load: 1, months: 1, sum: 15_000_000 });
    expect(m.total).toBe(m.rows.reduce((s, r) => s + r.sum, 0));
  });

  it("never bills less than one month", () => {
    expect(marketEstimate(1).months).toBe(1);
    expect(marketEstimate(10).months).toBe(2.5);
  });
});

describe("priceFigures", () => {
  const pricing = { totalMin: 900, totalMax: 1100, estimatedWeeks: 2 };

  it("uses the single quoted price for the headline and both currencies", () => {
    const f = priceFigures(pricing, 12_000);

    expect(f.quote).toBe(1000);
    expect(f.quoteUzs).toBe(12_000_000);
  });

  it("splits payment 50/50 so both parts add up to the quote", () => {
    const f = priceFigures({ totalMin: 1250, totalMax: 1650, estimatedWeeks: 3 }, 12_000);

    expect(f.prepay + f.postpay).toBe(f.quote);
    expect(f.prepay % 10).toBe(0);
  });

  it("reports the saving against the market team and hides it when there is none", () => {
    const cheap = priceFigures(pricing, 12_000);
    expect(cheap.savingPct).toBeGreaterThan(0);
    expect(cheap.showSaving).toBe(true);

    const pricey = priceFigures({ totalMin: 90_000, totalMax: 110_000, estimatedWeeks: 1 }, 12_000);
    expect(pricey.savingPct).toBe(0);
    expect(pricey.showSaving).toBe(false);
  });

  it("compares an urgent quote with an urgent market team at the normal pace", () => {
    const base = { totalMin: 2500, totalMax: 3150, estimatedWeeks: 3 };
    const urgent = priceFigures({ ...base, baseWeeks: 4, urgencyAmount: 700 }, 12_650);
    const plain = marketEstimate(4);

    expect(urgent.market.months).toBe(1);
    expect(urgent.market.total).toBe(Math.round(plain.total * 1.35));
    expect(urgent.showSaving).toBe(true);
  });

  it("falls back to the shown weeks for estimates saved before baseWeeks existed", () => {
    const f = priceFigures({ totalMin: 900, totalMax: 1100, estimatedWeeks: 2 }, 12_000);

    expect(f.market.total).toBe(marketEstimate(2).total);
  });
});

