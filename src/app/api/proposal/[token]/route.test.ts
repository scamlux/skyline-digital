import { beforeEach, describe, expect, it, vi } from "vitest";
import { computePricing } from "@/lib/pricing/engine";

const configuration = { projectType: "website", features: ["landing"], addons: [], urgency: "normal" } as const;
const rateLimit = vi.fn(async () => true);
const renderProposalPdf = vi.fn(async () => new Uint8Array([1]));
const signed = vi.fn(async (_path: string, _ttl: number, o?: { download: string }) => ({
  data: { signedUrl: o ? `https://s/file?download=${o.download}` : "https://s/file" },
}));
let lead: Record<string, unknown>;
let updates: { table: string; row: Record<string, unknown> }[];
let inserted: Record<string, unknown>[];

const db = {
  storage: { from: () => ({ createSignedUrl: signed, upload: async () => ({ error: null }) }) },
  from: (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "or", "order", "limit"]) q[m] = () => q;
    q.maybeSingle = async () => ({ data: null });
    q.update = (row: Record<string, unknown>) => (updates.push({ table, row }), q);
    q.insert = (row: Record<string, unknown>) => (inserted.push(row), { select: () => ({ single: async () => ({ data: { id: "p1", version: 1, ...row }, error: null }) }) });
    q.single = async () => ({
      data: {
        id: "e1", lead_id: "l1", created_at: "2026-12-01T00:00:00Z", configuration,
        pricing_result: { ...computePricing({ ...configuration, features: [...configuration.features], addons: [] }), fxRate: 12_650 },
        ai_result: { projectTitle: "Сайт", summary: "x", objectives: [], aiSource: "model", locale: "uz" },
        leads: lead,
      },
      error: null,
    });
    return q;
  },
};

vi.mock("@/lib/rate-limit", () => ({ rateLimit, clientIp: () => "1.2.3.4" }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => db }));
vi.mock("@/templates/proposal/render", () => ({ renderProposalPdf }));
vi.mock("@/lib/portfolio", () => ({ getSetting: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegramDocumentBuffer: vi.fn(async () => ({ ok: true, messageId: 1 })), formatProposalMessage: vi.fn() }));

const { GET, POST } = await import("./route");
const params = { params: Promise.resolve({ token: "t".repeat(43) }) };
const post = (body: unknown) =>
  new Request("https://x/api/proposal/t", { method: "POST", body: JSON.stringify(body) });

describe("/api/proposal/[token]", () => {
  beforeEach(() => {
    rateLimit.mockResolvedValue(true);
    renderProposalPdf.mockClear();
    lead = { id: "l1", lead_number: "LEAD-2026-00001", client_name: "Анвар", phone: null };
    updates = [];
    inserted = [];
  });

  it("refuses GET so that a link preview can't change a lead", async () => {
    expect((await GET()).status).toBe(405);
  });

  it("asks for a phone when neither the request nor the lead has one", async () => {
    expect((await POST(post({ phone: "123" }), params)).status).toBe(400);
    expect(renderProposalPdf).not.toHaveBeenCalled();
  });

  it("does not ask twice when the lead already has a phone", async () => {
    lead.phone = "+998 90 123-45-67";

    expect((await POST(post({ phone: "" }), params)).status).toBe(200);
  });

  it("accepts a foreign phone and saves it on the lead", async () => {
    expect((await POST(post({ phone: "+49 151 23456789" }), params)).status).toBe(200);
    expect(updates[0]).toMatchObject({ table: "leads", row: { phone: "+4915123456789" } });
  });

  it("returns a link to open and a link to download with a readable file name", async () => {
    const body = await (await POST(post({ phone: "+998901234567" }), params)).json();

    expect(body).toEqual({ url: "https://s/file", downloadUrl: "https://s/file?download=KP-Skyline-LEAD-2026-00001.pdf" });
  });

  it("writes the document in the client's language and stores a 14-day validity", async () => {
    await POST(post({ phone: "+998901234567" }), params);

    const input = (renderProposalPdf.mock.calls as unknown as [{ locale: string; issuedAt: Date }][])[0][0];
    expect(input.locale).toBe("uz");
    const days = (Date.parse(inserted[0].valid_until as string) - Date.parse(input.issuedAt.toISOString().slice(0, 10))) / 86_400_000;
    expect(days).toBe(14);
  });

  it("limits PDF generation per IP before touching the database", async () => {
    rateLimit.mockResolvedValue(false);

    expect((await POST(post({ phone: "+998901234567" }), params)).status).toBe(429);
  });
});
