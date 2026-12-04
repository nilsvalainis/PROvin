import { describe, expect, it } from "vitest";
import { sanitizePdfTextForParsing } from "@/lib/pdf-text-sanitize-for-parse";

describe("sanitizePdfTextForParsing", () => {
  it("atstarpē ServiceVisit pēc km", () => {
    const raw = "2024-03-25 281,218kmServiceVisit";
    expect(sanitizePdfTextForParsing(raw)).toContain("281,218km ServiceVisit");
  });

  it("neboša digit-space kolapsu datuma un km pāros", () => {
    const raw = "2024-03-25 281,218";
    expect(sanitizePdfTextForParsing(raw)).toBe("2024-03-25 281,218");
  });

  it("normalizē rindu beigas un tabulāciju", () => {
    expect(sanitizePdfTextForParsing("a\t\tb\r\nc")).toBe("a b\nc");
  });
});