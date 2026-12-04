import { describe, expect, it } from "vitest";
import { summarizeApiRouteCoverage } from "@/lib/api-route-coverage";

/** Reģistrē aptveres minimumu pēc drošības testu pievienošanas (2026-12). */
describe("API route coverage minimums", () => {
  it("handler vai kolokēti testi aptver vairāk nekā sākuma bāzlīnē (~65)", () => {
    const s = summarizeApiRouteCoverage();
    // Bāzlīne pēc PR #1535: 432 kopā, 75 ar testiem. #1543 (api-testi-4): 195. #1545 (api-testi-5): cron/other/admin AI.
    expect(s.total).toBe(432);
    expect(s.withTests).toBe(269);
    expect(s.withoutTests).toBe(s.total - s.withTests);
    expect(s.byCategory.checkout.withTests).toBe(6);
    expect(s.byCategory.webhook.withTests).toBe(2);
    expect(s.byCategory.partner.withTests).toBe(23);
    expect(s.byCategory.admin.withTests).toBe(161);
    expect(s.byCategory.cron.withTests).toBe(28);
    expect(s.byCategory.other.withTests).toBe(25);
  });
});