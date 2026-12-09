import { describe, expect, it } from "vitest";
import { COLOR_CONTRAST_KNOWN_DEBT_COUNT } from "./color-contrast-audit";
import {
  TOKEN_REPLACEMENTS_STEP2,
  TOKENIZE_SKIPPED_STEP2,
  assertRegressionOkPairsStillPass,
  assertReplacementsPreserveHex,
  readRepoFile,
  resolvedTokenHex,
} from "./color-contrast-tokenize";

describe("color-contrast-tokenize (2. solis)", () => {
  it("katram TOKEN_REPLACEMENTS_STEP2 tokenam hex vērtība ir identiska", () => {
    expect(() => assertReplacementsPreserveHex()).not.toThrow();
    for (const r of TOKEN_REPLACEMENTS_STEP2) {
      expect(resolvedTokenHex(r.token, r.theme)).toBe(r.hex.toLowerCase());
    }
  });

  it("pēc aizstādes failos ir sagaidītais tokens (izlase)", () => {
    expect(readRepoFile("app/globals.css")).toContain(".home-footer-link:hover {\n  color: var(--color-provin-accent);");
    expect(readRepoFile("components/client-report-link/ClientReportLinkView.tsx")).toContain("text-provin-accent");
    expect(readRepoFile("components/iriss-piedavajumi/piedavajumi.css")).toMatch(/--ink3: var\(--iriss-ink-3\)/);
    expect(readRepoFile("app/admin/iriss/autoparks-v2/autoparks-v2.css")).toMatch(/--st-sold: var\(--iriss-ink-3\)/);
  });

  it("regresija: iepriekšējie OK («droši») pāri joprojām >= sliekšņa", () => {
    expect(() => assertRegressionOkPairsStillPass()).not.toThrow();
  });

  it("parāda skaits pēc CON-025 tokenizācijas", () => {
    expect(COLOR_CONTRAST_KNOWN_DEBT_COUNT).toBe(12);
  });

  it("dokumentē neatkārtotos #a1a1aa un admin #0066ff", () => {
    const a1 = TOKENIZE_SKIPPED_STEP2.find((s) => s.hex === "#a1a1aa");
    const adminBlue = TOKENIZE_SKIPPED_STEP2.find((s) => s.hex === "#0066ff");
    expect(a1?.reason).toMatch(/86868b/);
    expect(adminBlue?.reason).toMatch(/007aff/);
  });
});