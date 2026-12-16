import { describe, expect, it } from "vitest";
import { buildReport, reportText } from "./report";
import { addDays, dayStartUnix, tashkentDay } from "./dates";
import type { IgDay, IgMedia } from "./types";

const NOW = Date.parse("2026-12-16T03:00:00Z"); // 08:00 Tashkent, 16 Dec
const goal = { followers: 10_000, by: "2027-03-31" };

function day(d: string, o: Partial<IgDay> = {}): IgDay {
  return {
    day: d, followers_count: null, follows_count: null, media_count: null, reach: null, views: null,
    accounts_engaged: null, total_interactions: null, likes: null, comments: null, saves: null, shares: null,
    profile_links_taps: null, follows: null, unfollows: null, collected_at: "2026-12-16T01:00:00Z", ...o,
  };
}
function post(id: string, daysAgo: number, o: Partial<IgMedia> = {}): IgMedia {
  return {
    id, media_type: "VIDEO", media_product_type: "REELS", caption: `post ${id}`, permalink: null, thumbnail_url: null,
    posted_at: new Date(NOW - daysAgo * 86_400_000).toISOString(), views: null, reach: null, likes: null, comments: null,
    saves: null, shares: null, total_interactions: null, avg_watch_ms: null, insights_at: null, ...o,
  };
}

describe("dates", () => {
  it("uses Tashkent days", () => {
    expect(tashkentDay(Date.parse("2026-12-15T19:30:00Z"))).toBe("2026-12-16");
    expect(dayStartUnix("2026-12-16")).toBe(Date.parse("2026-12-15T19:00:00Z") / 1000);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("buildReport", () => {
  const days: IgDay[] = [];
  for (let i = 14; i >= 1; i--) {
    const d = addDays("2026-12-16", -i);
    days.push(day(d, { followers_count: 300 - i * 2, reach: i <= 7 ? 200 : 100, total_interactions: i <= 7 ? 10 : 5, follows: 3, unfollows: 1 }));
  }

  it("compares the week with the previous week", () => {
    const r = buildReport(days, [], "week", { now: NOW, goal });
    expect(r.from).toBe("2026-12-09");
    expect(r.to).toBe("2026-12-15");
    expect(r.totals.reach).toBe(1400);
    expect(r.previous.reach).toBe(700);
    expect(r.er).toBeCloseTo(0.05);
    expect(r.followers).toBe(298);
    expect(r.followersDelta).toBe(14);
    expect(r.goal.pacePerDay).toBe(2);
    expect(r.goal.onTrack).toBe(false);
    expect(r.findings.some((f) => f.level === "good" && f.text.includes("Охват +100%"))).toBe(true);
  });

  it("keeps missing metrics as null, not zero", () => {
    const r = buildReport([day("2026-12-15", { followers_count: 5 })], [], "day", { now: NOW, goal });
    expect(r.totals.reach).toBeNull();
    expect(r.er).toBeNull();
    expect(r.followersDelta).toBeNull();
  });

  it("ranks top posts and formats, flags low posting frequency", () => {
    const media = [
      post("a", 2, { reach: 1000, total_interactions: 80, saves: 30, shares: 5 }),
      post("b", 4, { reach: 2000, total_interactions: 40 }),
      post("c", 5, { media_product_type: "FEED", media_type: "CAROUSEL_ALBUM", reach: 300, likes: 10, comments: 2, saves: 3, shares: 1 }),
      post("d", 20, { media_product_type: "FEED", media_type: "CAROUSEL_ALBUM", reach: 500, total_interactions: 20 }),
      post("old", 40, { reach: 9999, total_interactions: 999 }),
    ];
    const r = buildReport(days, media, "week", { now: NOW, goal });
    expect(r.top.map((p) => p.id)).toEqual(["a", "b", "d", "c"]);
    expect(r.top[3].interactions).toBe(16);
    expect(r.formats[0].format).toBe("REELS");
    expect(r.postsInPeriod).toBe(3);
    expect(r.findings.some((f) => f.text.includes("Лучший формат") && f.text.includes("Reels"))).toBe(true);
    expect(r.findings.some((f) => f.text.includes("сохранений") && f.text.includes("post a"))).toBe(true);
    const text = reportText(r);
    expect(text.replace(/\u00a0/g, " ")).toContain("Охват: 1 400 (+100%)");
    expect(text).toContain("Подписчики: 298 (+14)");
  });

  it("reports missing and stale data", () => {
    expect(buildReport([], [], "week", { now: NOW, goal }).findings[0].level).toBe("bad");
    const stale = buildReport([day("2026-12-10", { collected_at: "2026-12-10T01:00:00Z" })], [], "week", { now: NOW, goal });
    expect(stale.findings[0].text).toContain("устарели");
  });

  it("flags unfollows above follows", () => {
    const r = buildReport([day("2026-12-15", { follows: 1, unfollows: 4 })], [], "day", { now: NOW, goal });
    expect(r.findings.some((f) => f.level === "bad" && f.text.includes("Отписок"))).toBe(true);
  });
});
