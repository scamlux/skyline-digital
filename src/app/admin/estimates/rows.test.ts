import { describe, expect, it } from "vitest";
import { toEstimateRow } from "./rows";

const base = {
  id: "e1",
  token: "tok",
  project_type: "website",
  created_at: "2026-12-08T10:00:00Z",
  pricing_result: { totalMin: 900, totalMax: 1100 },
  ai_result: { aiSource: "model" },
  leads: { lead_number: "SD-0042", client_name: "Анвар" },
  proposals: [],
};

describe("toEstimateRow", () => {
  it("shows the client, the single quoted price and the range", () => {
    const row = toEstimateRow(base);

    expect(row.client).toBe("SD-0042 · Анвар");
    expect(row.quote).toBe(1000);
    expect(row.range).toBe("$900–$1,100");
  });

  it("marks where the proposal text came from", () => {
    expect(toEstimateRow(base).aiLabel).toBe("ИИ");
    expect(toEstimateRow({ ...base, ai_result: { aiSource: "fallback" } }).aiLabel).toBe("шаблон");
    expect(toEstimateRow({ ...base, ai_result: {} }).aiLabel).toBe("—");
  });

  it("shows the latest proposal version and its delivery status", () => {
    const row = toEstimateRow({
      ...base,
      proposals: [
        { version: 1, status: "SENT", created_at: "2026-12-08T10:05:00Z" },
        { version: 2, status: "SEND_FAILED", created_at: "2026-12-08T11:00:00Z" },
      ],
    });

    expect(row.proposal).toBe("v2 · SEND_FAILED");
  });

  it("survives estimates without a lead or pricing", () => {
    const row = toEstimateRow({ ...base, leads: null, pricing_result: null, proposals: null });

    expect(row.client).toBe("—");
    expect(row.quote).toBeNull();
    expect(row.proposal).toBe("нет");
  });
});
