import { beforeEach, describe, expect, it, vi } from "vitest";

const inserts: Record<string, unknown[]> = {};
const db = {
  from: (table: string) => ({
    insert: async (row: unknown) => {
      (inserts[table] ??= []).push(row);
      return { error: null };
    },
    update: () => ({ eq: async () => ({ error: null }) }),
  }),
};
const createLead = vi.fn(async (_db: unknown, lead: Record<string, unknown>) => ({ id: "lead-1", lead_number: "L-1", ...lead }));
const generateProposal = vi.fn();

vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => true, clientIp: () => "1.2.3.4" }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: async () => ({ ok: true }) }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => db }));
vi.mock("@/lib/portfolio", () => ({ getSetting: async () => 12_650 }));
vi.mock("@/lib/leads", () => ({ createLead, notifyNewLead: async () => undefined, typeLabel: () => "Сайт" }));
vi.mock("@/lib/ai/client", async () => {
  const fallback = { projectTitle: "Шаблон", summary: "шаблон" };
  return { generateProposal, fallbackProposal: () => fallback };
});

const { POST } = await import("./route");

const body = {
  configuration: { projectType: "website", features: [], addons: [], urgency: "normal" },
  info: { projectName: "Сайт клиники", contactName: "Анвар", email: "a@example.com", phone: "90 123 45 67" },
  locale: "uz",
};
const request = () => new Request("https://x/api/estimate", { method: "POST", body: JSON.stringify(body) });

describe("POST /api/estimate", () => {
  beforeEach(() => {
    for (const k of Object.keys(inserts)) delete inserts[k];
    createLead.mockClear();
  });

  it("stores the FX rate of the day with the estimate and the single quote on the lead", async () => {
    generateProposal.mockResolvedValue({ projectTitle: "Сайт клиники", summary: "ok" });

    const res = await POST(request());

    expect(res.status).toBe(201);
    const est = inserts.estimates[0] as { pricing_result: { fxRate: number; totalMin: number; totalMax: number } };
    expect(est.pricing_result.fxRate).toBe(12_650);
    const quote = Math.round((est.pricing_result.totalMin + est.pricing_result.totalMax) / 2 / 50) * 50;
    expect(createLead.mock.calls[0][1].calculated_price).toBe(quote);
  });

  it("marks the proposal text as model-written when the AI answers", async () => {
    generateProposal.mockResolvedValue({ projectTitle: "Сайт клиники", summary: "ok" });

    await POST(request());

    expect((inserts.estimates[0] as { ai_result: { aiSource: string } }).ai_result.aiSource).toBe("model");
  });

  it("still issues the estimate from the template and marks it when the AI fails", async () => {
    generateProposal.mockRejectedValue(Object.assign(new Error("quota"), { status: 429, code: "insufficient_quota" }));

    const res = await POST(request());

    expect(res.status).toBe(201);
    expect((inserts.estimates[0] as { ai_result: { aiSource: string } }).ai_result.aiSource).toBe("fallback");
  });

  it("keeps the client's project name, language and a callable phone", async () => {
    generateProposal.mockResolvedValue({ projectTitle: "Переименовано моделью", summary: "ok" });

    await POST(request());

    expect((inserts.estimates[0] as { ai_result: object }).ai_result).toMatchObject({ projectTitle: "Сайт клиники", locale: "uz" });
    expect(createLead.mock.calls[0][1].phone).toBe("+998901234567");
  });
});
