import { describe, expect, it } from "vitest";
import { isLikelyStructuredCsddPaste, lvDateToIso } from "@/lib/csdd-paste-parse";

describe("lvDateToIso", () => {
  it("konvertē DD.MM.GGGG → ISO", () => {
    expect(lvDateToIso("04.12.2026")).toBe("2026-12-04");
  });

  it("nekorekts formāts → tukšs", () => {
    expect(lvDateToIso("4.12.2026")).toBe("");
    expect(lvDateToIso("")).toBe("");
  });
});

describe("isLikelyStructuredCsddPaste", () => {
  it("garš teksts jau ir strukturēts", () => {
    expect(isLikelyStructuredCsddPaste("x".repeat(201))).toBe(true);
  });

  it("atpazīst CSDD virsrakstus", () => {
    expect(isLikelyStructuredCsddPaste("Tehniskie dati\nMarka, modelis")).toBe(true);
    expect(isLikelyStructuredCsddPaste("šis ir īss")).toBe(false);
  });
});