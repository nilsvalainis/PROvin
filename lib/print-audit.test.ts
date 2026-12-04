import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRINT_AUDIT_DEBTS, PRINT_KNOWN_DEBT_COUNT } from "@/lib/print-audit-debts";

describe("drukas audits (1. solis)", () => {
  it("PRINT_KNOWN_DEBT_COUNT atbilst parādu sarakstam", () => {
    expect(PRINT_AUDIT_DEBTS.length).toBe(PRINT_KNOWN_DEBT_COUNT);
    expect(PRINT_AUDIT_DEBTS.map((d) => d.id)).toEqual(
      Array.from({ length: PRINT_KNOWN_DEBT_COUNT }, (_, i) => `PRINT-${String(i + 1).padStart(3, "0")}`),
    );
  });

  it("docs/audits/print.md satur katru PRINT-ID", () => {
    const md = readFileSync(path.join(process.cwd(), "docs/audits/print.md"), "utf8");
    for (const { id } of PRINT_AUDIT_DEBTS) {
      expect(md, `trūkst ${id} docs/audits/print.md`).toContain(`### ${id}`);
    }
  });

  for (const debt of PRINT_AUDIT_DEBTS) {
    it.todo(`${debt.id}: ${debt.scenario}`);
  }
});