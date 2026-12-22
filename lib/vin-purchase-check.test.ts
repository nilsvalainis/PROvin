/** 22.12.2026: nepareizs VIN jāpamana pirms maksas pirkuma. VIN izdomāti (repo publisks). */
import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { assessVinBeforePurchase, paidConfirmText, vinPurchaseWarningText } from "@/lib/vin-purchase-check";
import { dsbScanFromParts } from "@/lib/vin-scan/parse";
import type { VinScanSourceId } from "@/lib/vin-scan/catalog";
import type { VinScanIndicator, VinScanStatus } from "@/lib/vin-scan/types";

/** W212 forma; 9. zīme nav ISO kontrolcipars (Eiropas Mercedes tas nav obligāts). */
const VIN = "WDD2122981A000001";

const ind = (id: VinScanSourceId, status: VinScanStatus, extra: Partial<VinScanIndicator> = {}): VinScanIndicator => ({
  id, label: id, country: "", status, summary: "", detail: "", openUrl: null, ...extra,
});
const scan = (indicators: VinScanIndicator[], status = "done") => ({ vin: VIN, status, indicators });
const NEGATIVE = (["csdd", "tjekbil", "esyn", "mnt_ee", "autodna_precheck", "carfax_eu"] as const).map((id) => ind(id, "none"));
/** «Digital Servicebook» modeli rāda arī izdomātam VIN. */
const DSB = ind("dsb", "none", { ...dsbScanFromParts({ vehicle: "Mercedes-Benz E-Class", country: "Germany" }, 0) } as Partial<VinScanIndicator>);

describe("assessVinBeforePurchase", () => {
  it("visi avoti «nav», dsb «pazīst» modeli - VIN nav apstiprināts, brīdina", () => {
    const c = assessVinBeforePurchase({ vin: VIN, scan: scan([...NEGATIVE, DSB, ind("vin_decode", "found")]) });
    expect(c.state).toBe("warn");
    expect(vinPurchaseWarningText(c)).toBe(
      "Pārbaudi VIN pirms pirkuma: pilnu VIN nav apstiprinājis neviens avots. Salīdzini ar apliecību vai auto foto.",
    );
  });

  it("dsb teksts pats saka, ka pilnu VIN neapstiprina", () => {
    expect(DSB.summary).toContain("pilnu VIN neapstiprina");
    expect(DSB.summary).not.toMatch(/auto atpazīts/i);
  });

  it("viens avots ar ierakstu šim VIN - apstiprināts, brīdinājuma nav", () => {
    const c = assessVinBeforePurchase({ vin: VIN, scan: scan([...NEGATIVE.slice(1), ind("thecarapi_eu", "found")]) });
    expect(c).toEqual({ state: "confirmed", reasons: [] });
    expect(vinPurchaseWarningText(c)).toBe("");
  });

  it("CSDD ieraksts ar šo VIN apstiprina arī bez skenēšanas", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = { ...blocks.csdd, vin: VIN, registrationNumber: "ZZ1000" };
    expect(assessVinBeforePurchase({ vin: VIN, blocks }).state).toBe("confirmed");
  });

  it("nepabeigta, cita VIN vai pārāk maza skenēšana neko nepierāda", () => {
    expect(assessVinBeforePurchase({ vin: VIN, scan: scan(NEGATIVE, "running") }).state).toBe("unknown");
    expect(assessVinBeforePurchase({ vin: VIN, scan: { ...scan(NEGATIVE), vin: "WDD2122981A000002" } }).state).toBe("unknown");
    expect(assessVinBeforePurchase({ vin: VIN, scan: scan(NEGATIVE.slice(0, 2)) }).state).toBe("unknown");
    expect(assessVinBeforePurchase({ vin: VIN, scan: scan([...NEGATIVE.slice(0, 2), ind("rdw", "timeout"), ind("traficom", "blocked")]) }).state).toBe("unknown");
  });

  it("Eiropas kontrolcipars viens pats nekad nav kļūda", () => {
    expect(assessVinBeforePurchase({ vin: VIN }).reasons).toEqual([]);
  });

  it("ražotāja sistēma VIN noraida, neviens nav apstiprinājis - brīdina; ja ir apstiprināts - nē", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.auto_records.oneautoIngest = {
      ...blocks.auto_records.oneautoIngest!,
      lastFetchedVin: VIN,
      results: { oe_vin_lookup: { ok: false, error: "invalid_vin" } },
    } as never;
    const c = assessVinBeforePurchase({ vin: VIN, blocks });
    expect(c.reasons).toEqual(["ražotāja sistēma šādu VIN neatrod"]);
    expect(assessVinBeforePurchase({ vin: VIN, blocks, scan: scan([ind("carfax_eu", "found")]) }).state).toBe("confirmed");
  });

  it("CSDD cits VIN un cita marka - pretruna arī tad, ja VIN kāds zina", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = { ...blocks.csdd, vin: "WBA5K31060D000001", makeModel: "BMW 530D", registrationNumber: "ZZ1000" };
    const c = assessVinBeforePurchase({ vin: VIN, blocks, scan: scan([ind("carfax_eu", "found")]) });
    expect(c.state).toBe("warn");
    expect(c.reasons).toEqual(["CSDD šim auto ir cits VIN: WBA5K31060D000001", "VIN sākums ir Mercedes-Benz, pasūtījumā BMW"]);
  });

  it("kopīgi ražoti auto (Opel/Renault) un tā pati marka - bez markas brīdinājuma", () => {
    expect(assessVinBeforePurchase({ vin: "VF1FL000000000001", carNames: ["Opel Vivaro"] }).reasons).toEqual([]);
    expect(assessVinBeforePurchase({ vin: VIN, carNames: ["MERCEDES BENZ E 220"] }).reasons).toEqual([]);
  });

  it("pirkuma jautājums: brīdinājums pirmais, bez brīdinājuma teksts nemainās", () => {
    expect(paidConfirmText("Pirkt?", "Pārbaudi VIN")).toBe("Pārbaudi VIN\n\nPirkt?");
    expect(paidConfirmText("Pirkt?", "")).toBe("Pirkt?");
  });
});
