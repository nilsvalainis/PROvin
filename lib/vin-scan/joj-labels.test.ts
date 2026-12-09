import { describe, expect, it } from "vitest";
import { jojDictName, jojValueLv, jojYesNo, JOJ_NONE_SUMMARY } from "@/lib/vin-scan/joj-labels";

describe("joj labels", () => {
  it("translates known auction values", () => {
    expect(jojValueLv("sold")).toBe("pārdots");
    expect(jojValueLv("run_and_drives")).toBe("brauc");
    expect(jojValueLv("Custom Label")).toBe("Custom Label");
  });

  it("resolves dictionary names with fallback", () => {
    const dict = { "123": "Priekšējais buferis" };
    expect(jojDictName(dict, "123", "x")).toBe("Priekšējais buferis");
    expect(jojDictName(dict, "missing", "fallback")).toBe("fallback");
    expect(jojDictName(dict, null, "")).toBe("");
  });

  it("formats booleans", () => {
    expect(jojYesNo(true)).toBe("jā");
    expect(jojYesNo(false)).toBe("nē");
    expect(jojYesNo(null)).toBe("");
  });

  it("exposes empty summary constant", () => {
    expect(JOJ_NONE_SUMMARY).toBe("nav ierakstu");
  });
});