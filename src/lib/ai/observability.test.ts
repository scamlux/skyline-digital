import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ isSupabaseConfigured: () => false, getSupabaseAdmin: vi.fn() }));

const { withAiGuards, isRetryableAiError } = await import("./observability");
const { APIConnectionError, APIConnectionTimeoutError } = await import("openai");

const apiError = (status: number, code?: string) => Object.assign(new Error(`status ${status}`), { status, code });

describe("isRetryableAiError", () => {
  it("does not retry when the account is out of credits or the key is wrong", () => {
    expect(isRetryableAiError(apiError(429, "insufficient_quota"))).toBe(false);
    expect(isRetryableAiError(apiError(401))).toBe(false);
    expect(isRetryableAiError(new Error("OPENAI_API_KEY is not configured"))).toBe(false);
  });

  it("retries short-lived failures", () => {
    expect(isRetryableAiError(apiError(429, "rate_limit_exceeded"))).toBe(true);
    expect(isRetryableAiError(apiError(500))).toBe(true);
    expect(isRetryableAiError(apiError(503))).toBe(true);
    expect(isRetryableAiError(new APIConnectionError({ message: "fetch failed" }))).toBe(true);
    expect(isRetryableAiError(new APIConnectionTimeoutError())).toBe(true);
  });
});

describe("withAiGuards", () => {
  it("fails fast without a retry when credits are exhausted", async () => {
    const fn = vi.fn(async () => {
      throw apiError(429, "insufficient_quota");
    });

    await expect(withAiGuards(fn, { timeoutMs: 1000, backoffMs: 0 })).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries once after a server error", async () => {
    const fn = vi
      .fn<(signal: AbortSignal) => Promise<string>>()
      .mockRejectedValueOnce(apiError(500))
      .mockResolvedValueOnce("ok");

    await expect(withAiGuards(fn, { timeoutMs: 1000, backoffMs: 0 })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("aborts the request on timeout and does not wait for a second attempt", async () => {
    let aborted = false;
    const fn = vi.fn(
      (signal: AbortSignal) =>
        new Promise<string>((_, reject) => {
          signal.addEventListener("abort", () => {
            aborted = true;
            reject(new Error("aborted"));
          });
        }),
    );

    await expect(withAiGuards(fn, { timeoutMs: 20, backoffMs: 0 })).rejects.toThrow(/timeout/);
    expect(aborted).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
