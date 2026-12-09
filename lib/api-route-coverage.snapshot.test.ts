import { describe, expect, it } from "vitest";
import { summarizeApiRouteCoverage } from "@/lib/api-route-coverage";

/** Reģistrē aptveres minimumu pēc drošības testu pievienošanas (2026-12). */
describe("API route coverage minimums", () => {
  it("handler vai kolokēti testi aptver vairāk nekā sākuma bāzlīnē (~65)", () => {
    const s = summarizeApiRouteCoverage();
    // Bāzlīne pēc PR #1535: 432 kopā, 75 ar testiem. #1543: 195. #1545: 269. #1546 (api-testi-6): pilna aptvere.
    expect(s.total).toBe(432);
    expect(s.withTests).toBe(432);
    expect(s.withoutTests).toBe(0);
    expect(s.byCategory.checkout.withTests).toBe(6);
    expect(s.byCategory.webhook.withTests).toBe(2);
    expect(s.byCategory.partner.withTests).toBe(23);
    expect(s.byCategory.admin.withTests).toBe(319);
    expect(s.byCategory.cron.withTests).toBe(28);
    expect(s.byCategory.other.withTests).toBe(25);
    expect(s.byCategory.public.withTests).toBe(29);
  });
});