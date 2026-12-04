import { describe, expect, it } from "vitest";
import { AZVIN_LOCALES, isAzvinLocale } from "@/lib/azvin-locale";

describe("isAzvinLocale", () => {
  it("accepts known locale codes", () => {
    for (const code of AZVIN_LOCALES) {
      expect(isAzvinLocale(code)).toBe(true);
    }
  });

  it("rejects empty, unknown, or partial values", () => {
    expect(isAzvinLocale("")).toBe(false);
    expect(isAzvinLocale(null)).toBe(false);
    expect(isAzvinLocale(undefined)).toBe(false);
    expect(isAzvinLocale("lt")).toBe(false);
    expect(isAzvinLocale("lv-LV")).toBe(false);
    expect(isAzvinLocale(" EN ")).toBe(false);
  });
});