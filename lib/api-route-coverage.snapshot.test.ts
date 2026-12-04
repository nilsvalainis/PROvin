import { describe, expect, it } from "vitest";
import { summarizeApiRouteCoverage } from "@/lib/api-route-coverage";

/** Reģistrē aptveres minimumu pēc drošības testu pievienošanas (2026-12). */
describe("API route coverage minimums", () => {
  it("handler vai kolokēti testi aptver vairāk nekā sākuma bāzlīnē (~65)", () => {
    const s = summarizeApiRouteCoverage();
    // Bāzlīne pirms šī PR (2026-12): 432 kopā, 65 ar testiem, 367 bez.
    expect(s.total).toBe(432);
    expect(s.withTests).toBe(100);
    expect(s.withoutTests).toBe(s.total - s.withTests);
    expect(s.byCategory.checkout.withTests).toBeGreaterThanOrEqual(2);
    expect(s.byCategory.webhook.withTests).toBeGreaterThanOrEqual(1);
  });
});