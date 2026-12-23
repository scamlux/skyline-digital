import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureLeadContext, getLeadContext } from "./leadContext";

const visit = (url: string, referrer = "") => {
  const u = new URL(url);
  vi.stubGlobal("window", { location: { search: u.search, href: u.href } });
  vi.stubGlobal("document", { referrer });
};

describe("lead context", () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the ad source after the client moves to the calculator", () => {
    visit("https://skyline-digital.uz/?utm_source=instagram&utm_campaign=dec");
    captureLeadContext();
    visit("https://skyline-digital.uz/calculator");

    expect(getLeadContext()).toMatchObject({ source: "instagram", utm_campaign: "dec", landing_page: "https://skyline-digital.uz/?utm_source=instagram&utm_campaign=dec" });
  });

  it("a new ad link replaces the old source, an ordinary page does not", () => {
    visit("https://skyline-digital.uz/?utm_source=instagram");
    captureLeadContext();
    visit("https://skyline-digital.uz/about");
    captureLeadContext();
    expect(getLeadContext().source).toBe("instagram");

    visit("https://skyline-digital.uz/?utm_source=telegram");
    captureLeadContext();
    expect(getLeadContext().source).toBe("telegram");
  });
});
