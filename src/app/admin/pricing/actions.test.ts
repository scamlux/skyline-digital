import { describe, expect, it, vi } from "vitest";

const upsert = vi.fn(async () => ({ error: null }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => ({ from: () => ({ upsert }) }) }));

const { setFxRate } = await import("./actions");

describe("setFxRate", () => {
  it("saves a sane UZS rate", async () => {
    await expect(setFxRate(12_650)).resolves.toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 50, 1_000_000])("rejects %s without writing", async (rate) => {
    upsert.mockClear();

    const res = await setFxRate(rate);

    expect(res.ok).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
  });
});
