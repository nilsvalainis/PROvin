import { describe, expect, it } from "vitest";
import {
  COLOR_CONTRAST_FINDINGS,
  COLOR_CONTRAST_KNOWN_DEBT_COUNT,
  isContrastDebt,
  measurePair,
  runColorContrastAudit,
  thresholdForRole,
} from "./color-contrast-audit";
import { ACCENT_ON_BLACK_HEX, BRAND_ACCENT_HEX } from "./contrast-on-black";

describe("color-contrast-audit", () => {
  it("satur konstanti un saskaņotu parādu skaitu", () => {
    const { debtCount } = runColorContrastAudit();
    expect(COLOR_CONTRAST_KNOWN_DEBT_COUNT).toBe(debtCount);
    expect(COLOR_CONTRAST_FINDINGS.length).toBe(26);
    expect(COLOR_CONTRAST_KNOWN_DEBT_COUNT).toBe(12);
  });

  it("aprēķina zināmo zīmola akcenta parādu uz tumša", () => {
    expect(measurePair(BRAND_ACCENT_HEX, "#121418")).toBeLessThan(4.5);
    expect(measurePair(ACCENT_ON_BLACK_HEX, "#121418")).toBeGreaterThanOrEqual(4.5);
  });

  for (const finding of COLOR_CONTRAST_FINDINGS) {
    const debt = isContrastDebt(finding);
    const label = `${finding.id} ${finding.file}:${finding.line} (${finding.role}, min ${finding.minRatio}:1)`;
  it.todo(
      debt
        ? `labot kontrastu: ${label} pašlaik ${finding.ratio}:1`
        : `pārskatīts OK / izņēmums: ${label} ${finding.ratio}:1 — ${finding.status}`,
    );
  }
});

describe("thresholdForRole", () => {
  it("atdala parastu tekstu, lielu un UI", () => {
    expect(thresholdForRole("text")).toBe(4.5);
    expect(thresholdForRole("large")).toBe(3);
    expect(thresholdForRole("focus")).toBe(3);
  });
});