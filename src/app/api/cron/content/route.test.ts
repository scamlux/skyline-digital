import { afterEach, describe, expect, it, vi } from "vitest";

// Роут публикует посты: без секрета он должен быть закрыт для всех,
// а не «открыт, пока секрет не задан».
vi.mock("@/lib/supabase/server", () => ({
  isSupabaseConfigured: () => false,
  getSupabaseAdmin: () => {
    throw new Error("not expected");
  },
}));
vi.mock("@/lib/content/publish", () => ({ publishDuePost: vi.fn() }));
vi.mock("@/lib/content/metrics", () => ({ collectDueMetrics: vi.fn() }));

const ORIGINAL = process.env.CRON_SECRET;

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = ORIGINAL;
});

async function call(headers: Record<string, string> = {}): Promise<Response> {
  const { GET } = await import("./route");
  return GET(new Request("http://localhost/api/cron/content", { headers }));
}

describe("GET /api/cron/content", () => {
  it("returns 401 when CRON_SECRET is not configured", async () => {
    delete process.env.CRON_SECRET;
    const res = await call();
    expect(res.status).toBe(401);
  });

  it("returns 401 on wrong bearer token", async () => {
    process.env.CRON_SECRET = "s3cret";
    const res = await call({ authorization: "Bearer nope" });
    expect(res.status).toBe(401);
  });

  it("passes the auth gate with the right bearer token", async () => {
    process.env.CRON_SECRET = "s3cret";
    const res = await call({ authorization: "Bearer s3cret" });
    // Supabase замокан как «не настроен» — следующий барьер после авторизации.
    expect(res.status).toBe(503);
  });
});
