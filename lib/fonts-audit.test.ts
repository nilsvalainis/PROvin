import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FONT_AUDIT_DEBT_IDS,
  FONTS_KNOWN_DEBT_COUNT,
} from "@/lib/fonts-audit-debts";

describe("fonts audit (1. solis)", () => {
  it("FONTS_KNOWN_DEBT_COUNT atbilst reģistram", () => {
    expect(FONTS_KNOWN_DEBT_COUNT).toBe(FONT_AUDIT_DEBT_IDS.length);
    expect(FONTS_KNOWN_DEBT_COUNT).toBe(10);
  });

  it("docs/audits/fonts.md uzskaita visus parāda ID", () => {
    const md = readFileSync(join(process.cwd(), "docs/audits/fonts.md"), "utf8");
    for (const id of FONT_AUDIT_DEBT_IDS) {
      expect(md, `trūkst ${id} docs/audits/fonts.md`).toMatch(new RegExp(`\\b${id}\\b`));
    }
  });

  it.todo("FONT-001: IRISS publiskās /p un /a bez next/font Inter");
  it.todo("FONT-002: LvDealerPlate SVG Barlow nosaukums vs next/font");
  it.todo("FONT-003: neizmantots irissLvTransitPlateFont");
  it.todo("FONT-004: e-pastu Google Fonts saite");
  it.todo("FONT-005: embed provin-business.js Google Fonts");
  it.todo("FONT-006: UnifiedMileageIframe Google Fonts");
  it.todo("FONT-007: client-report-html web priekšskatījums Google Fonts");
  it.todo("FONT-008: select-consultation-report-html Google Fonts");
  it.todo("FONT-009: RootHtml bez cyrillic-ext");
  it.todo("FONT-010: html-templates atsevišķs system-ui CTA");
});