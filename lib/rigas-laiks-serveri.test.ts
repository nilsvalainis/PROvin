/** 23.12.2026: serveris strādā UTC, Nils - Rīgā. Bez `timeZone` admins rādīja laiku 2-3 h atpakaļ un krita hydration. */
import { describe, expect, it } from "vitest";
import { formatListingPeekSubmittedAt } from "@/lib/listing-peek-deadline";

describe("laiks adminā ir Rīgas laiks arī serverī", () => {
  it("vakara UTC laiks ziemā ir nākamā diena Rīgā", () => {
    const before = process.env.TZ;
    process.env.TZ = "UTC";
    try {
      const s = formatListingPeekSubmittedAt("2026-12-22T22:30:00Z");
      expect(s).toMatch(/00:30/);
      expect(s).toMatch(/23\.?12/);
    } finally {
      process.env.TZ = before;
    }
  });
});
