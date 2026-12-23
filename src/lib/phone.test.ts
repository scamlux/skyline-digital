import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone";

describe("normalizePhone", () => {
  it("accepts Uzbek numbers however they are typed", () => {
    for (const s of ["+998 90 123-45-67", "998901234567", "90 123 45 67", "(90) 123-45-67"]) {
      expect(normalizePhone(s)).toBe("+998901234567");
    }
  });

  it("accepts a foreign number with a country code", () => {
    expect(normalizePhone("+49 151 23456789")).toBe("+4915123456789");
  });

  it("rejects what cannot be called", () => {
    for (const s of ["", null, "@username", "123", "+998 90 123", "4915123456789"]) {
      expect(normalizePhone(s)).toBe("");
    }
  });
});
