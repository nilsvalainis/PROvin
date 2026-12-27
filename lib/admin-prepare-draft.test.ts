import { describe, expect, it } from "vitest";
import { applyVendorImport } from "@/lib/admin-prepare-draft";
import { emptyVendorAvotuBlock, formatSourcePdfChecklistForPdf } from "@/lib/admin-source-blocks";
import type { HistoryVendorPdfParseResult } from "@/lib/history-vendor-pdf-import";

/** 24.12 (Nils): «PDF apstiprinājumi» adminā vairs nav - automātika tos neieliek, vecie paliek. */
function result(): HistoryVendorPdfParseResult {
  return {
    rawText: "Izdomāts atskaites teksts",
    serviceHistory: [{ date: "01.02.2024", odometer: "120000", country: "Vācija" }],
    incidents: [{ incidentNo: "1", csngDate: "11.02.2022", lossAmount: "1840 €" }],
    suggestedPdfChecklist: { incidents: true, mileageHistory: true, mileageLine: true },
    warnings: [],
    meta: { charCount: 30, mileageRowCount: 1, incidentRowCount: 1 },
  };
}

describe("melnraksta sagatavošana: piegādātāja PDF imports", () => {
  it("jaunam blokam PDF apstiprinājumus neieliek (PDF nav rindu «Ieraksti par negadījumiem - nav»)", () => {
    const next = applyVendorImport(emptyVendorAvotuBlock(), result(), "AutoDNA");
    expect(next.pdfChecklist).toBeUndefined();
    expect(formatSourcePdfChecklistForPdf(next.pdfChecklist)).toBe("");
    expect(next.serviceHistory?.length).toBeGreaterThan(0);
  });

  it("vecā pasūtījuma saglabātā atzīme paliek nemainīta", () => {
    const old = { ...emptyVendorAvotuBlock(), pdfChecklist: { incidents: false, mileageHistory: false, mileageLine: true } };
    const next = applyVendorImport(old, result(), "AutoDNA");
    expect(next.pdfChecklist).toEqual({ incidents: false, mileageHistory: false, mileageLine: true });
    expect(formatSourcePdfChecklistForPdf(next.pdfChecklist)).toBe("Nobraukuma līkne - korekta");
  });
});
