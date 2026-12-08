import { beforeEach, describe, expect, it, vi } from "vitest";

const rateLimit = vi.fn(async () => true);
vi.mock("@/lib/rate-limit", () => ({ rateLimit, clientIp: () => "1.2.3.4" }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => ({}) }));
vi.mock("@/lib/pdf/render", () => ({ htmlToPdf: vi.fn() }));
vi.mock("@/lib/portfolio", () => ({ getSetting: vi.fn(), getProjects: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegramDocumentBuffer: vi.fn(), formatProposalMessage: vi.fn() }));

const { GET, POST } = await import("./route");
const params = { params: Promise.resolve({ token: "t".repeat(43) }) };
const post = (body: unknown) =>
  new Request("https://x/api/proposal/t", { method: "POST", body: JSON.stringify(body) });

describe("/api/proposal/[token]", () => {
  beforeEach(() => rateLimit.mockResolvedValue(true));

  it("refuses GET so that a link preview can't change a lead or start Chrome", async () => {
    const res = await GET();

    expect(res.status).toBe(405);
  });

  it("asks for a valid UZ phone in the POST body", async () => {
    const res = await POST(post({ phone: "123" }), params);

    expect(res.status).toBe(400);
  });

  it("limits PDF generation per IP before touching the database", async () => {
    rateLimit.mockResolvedValue(false);

    const res = await POST(post({ phone: "+998901234567" }), params);

    expect(res.status).toBe(429);
  });
});
