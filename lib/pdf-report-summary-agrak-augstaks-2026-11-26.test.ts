import { describe, expect, it } from "vitest";

import type { ClientManualVendorBlockPdf } from "@/lib/admin-source-blocks";
import { translateClientReportLvTerms } from "@/lib/client-report-lv-terms-i18n";
import { buildPdfReportSummaryTiles } from "@/lib/pdf-report-summary";

/** Anonimizēts paraugs pēc WDD2122931A366915 (26.11): DK reģistrā 357 628 km, pēc tam CSDD 287 469 km. */
function vendor(title: string, rows: { date: string; odometer: string; country: string }[]): ClientManualVendorBlockPdf {
  return { title, mileageRows: rows, incidentRows: [], comments: "" } as unknown as ClientManualVendorBlockPdf;
}

const input = () => ({
  manualVendorBlocks: [
    vendor("DĀNIJAS REĢISTRI", [
      { date: "06.09.2024", odometer: "340332", country: "Dānija" },
      { date: "13.08.2026", odometer: "357628", country: "Dānija" },
    ]),
    vendor("Latvijas reģistrs", [{ date: "26.11.2026", odometer: "287469", country: "Latvija" }]),
  ],
});

describe("26.11: nobraukuma baneris - agrāk augstāks rādījums", () => {
  it("rāda vienu īsu rindu: kritums, agrākais → pēdējais ar avotu; bez rādījumu skaita un verdikta", () => {
    const tile = buildPdfReportSummaryTiles(input()).find((t) => t.id === "mileage")!;
    expect(tile.value.replace(/\s/g, " ")).toBe("287 469 km");
    expect(tile.tone).toBe("alert");
    const note = tile.note.replace(/\u00a0/g, " ");
    expect(note).toBe("\u221270 159 km · 357 628 km (DK, 08.2026) \u2192 287 469 km (LV)");
    expect(note).not.toMatch(/rādījum|sludinājum|manipul|sagroz|krāpn|nepirkt/i);
  });

  it("teksts tulkojas EN / DE / RU", () => {
    const line = "Pēdējais rādījums 287 469 km (CSDD) · iepriekš 357 628 km (DK 13.08.2026) · kritums 70 159 km";
    expect(translateClientReportLvTerms(line, "en")).toBe(
      "Latest reading 287 469 km (CSDD) · earlier 357 628 km (DK 13.08.2026) · decrease 70 159 km",
    );
    expect(translateClientReportLvTerms(line, "de")).toContain("zuvor 357 628 km (DK 13.08.2026)");
    expect(translateClientReportLvTerms(line, "ru")).toContain("снижение 70 159 km");
  });

  it("vairāki kritumi: lielākais + «un vēl N»", () => {
    const tile = buildPdfReportSummaryTiles({
      manualVendorBlocks: [
        vendor("DĀNIJAS REĢISTRI", [
          { date: "06.09.2022", odometer: "200000", country: "Dānija" },
          { date: "06.09.2023", odometer: "190000", country: "Dānija" },
          { date: "06.09.2024", odometer: "250000", country: "Dānija" },
          { date: "13.08.2025", odometer: "150000", country: "Dānija" },
        ]),
        vendor("Latvijas reģistrs", [{ date: "26.11.2026", odometer: "160000", country: "Latvija" }]),
      ],
    }).find((t) => t.id === "mileage")!;
    const note = tile.note.replace(/\u00a0/g, " ");
    expect(note).toContain("\u2212100 000 km · 250 000 km (DK, 09.2024) \u2192 150 000 km (DK)");
    expect(note).toMatch(/un vēl 1$/);
  });
});
