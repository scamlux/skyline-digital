import { describe, expect, it } from "vitest";
import { collectInstagram, type IgStore } from "./collect";
import type { GraphConfig } from "./graph";
import { digestDue } from "./run";
import type { IgDay, IgMedia } from "./types";

const cfg: GraphConfig = { token: "SECRET_TOKEN", accountId: "17841", base: "https://graph.test/v25.0" };
const NOW = Date.parse("2026-12-16T01:00:00Z");

function memStore(existing: string[] = []) {
  const days = new Map<string, Partial<IgDay>>();
  let media: IgMedia[] = [];
  const store: IgStore = {
    existingDays: async () => new Set(existing),
    upsertDay: async (r) => void days.set(r.day, { ...days.get(r.day), ...r }),
    upsertMedia: async (rows) => void (media = rows),
  };
  return { store, days, media: () => media };
}

type Handler = (path: string, q: URLSearchParams) => { status?: number; body: unknown };
function fakeFetch(h: Handler) {
  const calls: string[] = [];
  const f = (async (url: string) => {
    const u = new URL(url);
    calls.push(u.pathname + "?" + u.searchParams.get("metric"));
    const { status = 200, body } = h(u.pathname.replace("/v25.0/", ""), u.searchParams);
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { f, calls };
}

const ok: Handler = (path, q) => {
  if (path === "17841") return { body: { followers_count: 120, follows_count: 50, media_count: 7 } };
  if (path === "17841/media") return { body: { data: [{ id: "m1", media_product_type: "REELS", media_type: "VIDEO", timestamp: "2026-12-14T10:00:00+0000", caption: "hi" }] } };
  if (path === "17841/insights" && q.get("metric") === "follows_and_unfollows")
    return { status: 400, body: { error: { message: "Not enough followers", code: 100 } } };
  if (path === "17841/insights")
    return { body: { data: q.get("metric")!.split(",").map((name) => ({ name, total_value: { value: name === "reach" ? 300 : 1 } })) } };
  if (path === "m1/insights") return { body: { data: [{ name: "views", values: [{ value: 900 }] }, { name: "saved", values: [{ value: 4 }] }] } };
  return { status: 404, body: { error: { message: "nope" } } };
};

describe("collectInstagram", () => {
  it("stores yesterday with followers, backfills missing days, stores posts", async () => {
    const s = memStore(["2026-12-12"]);
    const { f } = fakeFetch(ok);
    const r = await collectInstagram(cfg, s.store, { now: NOW, backfillDays: 3, fetchImpl: f });
    expect(r.ok).toBe(true);
    expect(r.day).toBe("2026-12-15");
    expect(r.daysCollected).toEqual(["2026-12-15", "2026-12-14", "2026-12-13"]);
    const y = s.days.get("2026-12-15")!;
    expect(y.followers_count).toBe(120);
    expect(y.reach).toBe(300);
    expect(y.follows).toBeNull();
    expect(r.missing).toEqual(["follows_and_unfollows"]);
    expect(s.days.get("2026-12-14")!.followers_count).toBeUndefined();
    expect(s.media()[0]).toMatchObject({ id: "m1", views: 900, saves: 4 });
  });

  it("falls back to one metric per request when the batch fails", async () => {
    const s = memStore();
    const { f, calls } = fakeFetch((path, q) => {
      if (path === "17841/insights" && q.get("metric")!.includes(",")) return { status: 400, body: { error: { message: "bad metric", code: 100 } } };
      if (path === "17841/insights" && q.get("metric") === "views") return { status: 400, body: { error: { message: "views n/a", code: 100 } } };
      return ok(path, q);
    });
    await collectInstagram(cfg, s.store, { now: NOW, backfillDays: 0, fetchImpl: f });
    const y = s.days.get("2026-12-15")!;
    expect(y.reach).toBe(300);
    expect(y.views).toBeNull();
    expect(y.errors).toMatchObject({ views: "views n/a" });
    expect(calls.filter((c) => c.endsWith("?reach")).length).toBeGreaterThan(0);
  });

  it("stops on an expired token and never leaks it in the error", async () => {
    const s = memStore();
    const { f } = fakeFetch(() => ({ status: 401, body: { error: { message: "Session has expired", code: 190 } } }));
    const r = await collectInstagram(cfg, s.store, { now: NOW, fetchImpl: f });
    expect(r.ok).toBe(false);
    expect(r.error).toBe("Session has expired");
    expect(JSON.stringify(r)).not.toContain("SECRET_TOKEN");
    expect(s.days.size).toBe(0);
  });
});

describe("digestDue", () => {
  const mon = Date.parse("2026-12-14T01:00:00Z");
  const tue = Date.parse("2026-12-15T01:00:00Z");
  it("is off by default", () => expect(digestDue(undefined, mon)).toBeNull());
  it("weekly only on Mondays", () => {
    expect(digestDue("weekly", mon)).toBe("week");
    expect(digestDue("weekly", tue)).toBeNull();
  });
  it("daily, with the weekly one on Monday", () => {
    expect(digestDue("daily", tue)).toBe("day");
    expect(digestDue("daily", mon)).toBe("week");
  });
});
