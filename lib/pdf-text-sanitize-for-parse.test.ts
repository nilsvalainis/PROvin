import { describe, expect, it } from "vitest";
import { sanitizePdfTextForParsing } from "@/lib/pdf-text-sanitize-for-parse";

describe("sanitizePdfTextForParsing", () => {
  it("normalizes line endings and NBSP without collapsing digit spaces in dates", () => {
    const raw = "2024-03-25\u00a0281,218\u00a0km\r\nnext";
    const out = sanitizePdfTextForParsing(raw);
    expect(out).toContain("2024-03-25 281,218");
    expect(out).toContain("km");
    expect(out).not.toContain("\r");
  });

  it("inserts space between glued km and ServiceVisit tokens", () => {
    const out = sanitizePdfTextForParsing("295,298kmServiceVisit");
    expect(out).toMatch(/295,298\s*km\s*Service\s*Visit/i);
  });

  it("inserts space between letters and following odometer km fragment", () => {
    const out = sanitizePdfTextForParsing("Italy281,122 km");
    expect(out).toMatch(/Italy\s+281,122\s*km/i);
  });

  it("returns empty string unchanged", () => {
    expect(sanitizePdfTextForParsing("")).toBe("");
  });

  it("collapses repeated spaces and limits blank lines", () => {
    const out = sanitizePdfTextForParsing("a    b\n\n\n\n\nc");
    expect(out).toBe("a b\n\nc");
  });
});