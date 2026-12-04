/**
 * 02.12 (Nils): remonta tāmju EUR summas klienta bojājumu tabulā nerāda (A); titulbilde PDF bez apgriešanas.
 */
import { describe, expect, it } from "vitest";

import { buildCcVinPdfInnerHtml } from "@/lib/cc-vin-pdf-html";
import { isCcVinRepairEstimateText } from "@/lib/cc-vin-damage-text";
import { ccVinDamageInIncidentTable, emptyCcVinBlock, type CcVinBlockState } from "@/lib/cc-vin-report";
import { PDF_TOP6_CSS } from "@/lib/pdf-report-top";
import { collectUnifiedIncidentRows } from "@/lib/unified-incidents";
import { buildVehicleLifecycleEvents } from "@/lib/vehicle-lifecycle-timeline";

const block = (): CcVinBlockState => ({
  ...emptyCcVinBlock(),
  damages: [
    { date: "01.09.2026", region: "Latvija", amount: "5 068 EUR", description: "Negadījums · Remonta tāme" },
    { date: "12.03.2024", region: "Vācija", amount: "2 300 EUR", description: "Negadījums" },
  ],
});

describe("remonta tāmes summa klienta bojājumu tabulā (WBY31AW020FP34576)", () => {
  it("atpazīst remonta tāmi LV / EN / DE", () => {
    expect(isCcVinRepairEstimateText("Negadījums · Remonta tāme")).toBe(true);
    expect(isCcVinRepairEstimateText("Remonta izmaksas")).toBe(true);
    expect(isCcVinRepairEstimateText("Total Repair (estimate) cost")).toBe(true);
    expect(isCcVinRepairEstimateText("Reparaturkosten laut Gutachten")).toBe(true);
    expect(isCcVinRepairEstimateText("Negadījums")).toBe(false);
    expect(isCcVinRepairEstimateText("")).toBe(false);
  });

  it("vienotajā NEGADĪJUMU tabulā nav remonta tāmes summas; parasts negadījums ar summu paliek", () => {
    const rows = collectUnifiedIncidentRows({ ccVinBlock: block() });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.date).toBe("12.03.2024");
    expect(rows.some((r) => /5\s?068/.test(r.lossAmount))).toBe(false);
    expect(ccVinDamageInIncidentTable(block().damages[0]!)).toBe(false);
    expect(ccVinDamageInIncidentTable(block().damages[1]!)).toBe(true);
  });

  it("notikums nepazūd: izsoļu arhīva bojājumu tabulā un laika joslā - bez EUR summas", () => {
    const html = buildCcVinPdfInnerHtml(block());
    expect(html).toContain("01.09.2026");
    expect(html).toContain("Remonta tāme");
    expect(html).not.toMatch(/5\s?068/);
    expect(html).not.toContain("12.03.2024"); // ar summu - vienotajā tabulā, ne šeit

    const events = buildVehicleLifecycleEvents({ ccVinBlock: block() });
    const json = JSON.stringify(events);
    expect(json).toContain("Remonta tāme");
    expect(json).not.toMatch(/5\s?068/);
  });
});

describe("titulbilde PDF (Volvo XC40 YV1XZBBVFM2570878): auto redzams pilnībā", () => {
  it("nav object-fit:cover / scale - contain, tā pati vieta un izmēra robeža (420 × līdz 272 px)", () => {
    const ph = /\.pdf-top6__ph\{[^}]*\}/.exec(PDF_TOP6_CSS)![0];
    const img = /\.pdf-top6__ph img\{[^}]*\}/.exec(PDF_TOP6_CSS)![0];
    expect(ph).toContain("max-height:272px");
    expect(ph).not.toMatch(/(^|[;{])height:272px/);
    expect(img).toContain("object-fit:contain");
    expect(img).toContain("max-height:272px");
    expect(img).not.toMatch(/object-fit:cover|transform|scale/);
    expect(PDF_TOP6_CSS).toContain(".pdf-top6__hero{display:grid;grid-template-columns:420px minmax(0,1fr);");
  });
});
