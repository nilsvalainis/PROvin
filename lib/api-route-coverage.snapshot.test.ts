import { describe, expect, it } from "vitest";
import { summarizeApiRouteCoverage } from "@/lib/api-route-coverage";

/** Reģistrē aptveres minimumu pēc drošības testu pievienošanas (2026-12). */
describe("API route coverage minimums", () => {
  it("handler vai kolokēti testi aptver vairāk nekā sākuma bāzlīnē (~65)", () => {
    const s = summarizeApiRouteCoverage();
    // Bāzlīne pēc PR #1535: 432 kopā, 75 ar testiem. Šis PR: 116 ar testiem.
    expect(s.total).toBe(432);
    expect(s.withTests).toBe(116);
    expect(s.withoutTests).toBe(s.total - s.withTests);
    expect(s.byCategory.checkout.withTests).toBe(6);
    expect(s.byCategory.webhook.withTests).toBe(2);
    expect(s.byCategory.partner.withTests).toBe(23);
  });
});