import { describe, expect, it } from "vitest";
import { cleanVendorTimelineDescription } from "@/lib/vendor-timeline-listing";
import { extractCarverticalReport } from "@/lib/carvertical-report-extract";

const FOOTER =
  "Balstoties uz sludinājuma datiem, šis spēkrats ir ticis izlikts pārdošanā. Reizēm valsts, kurā ir publicēts sludinājums, var atšķirties no transportlīdzekļa patiesās atrašanās vietas. VIN numurs:TESTVIN0000000001Ģenerēšanas datums:03.12.2026Derīguma termiņšbeidzas02.01.2027 Šajā PDF atskaitē ir iekļauti transportlīdzekļa vēstures svarīgākie dati. Lai iegūtu jaunāko un detalizētāko informāciju, apmeklējiet mājaslapu.";

describe("laikposma apraksta tīrīšana", () => {
  it("Izlikts pārdošanā paliek tikai nosaukums", () => {
    expect(cleanVendorTimelineDescription(`Izlikts pārdošanā ${FOOTER}`)).toBe("Izlikts pārdošanā");
  });
  it("nogriež kājeni aiz parasta teksta", () => {
    expect(cleanVendorTimelineDescription("Veikta apkope VIN numurs:X Ģenerēšanas datums:1")).toBe("Veikta apkope");
  });
  it("ierobežo garumu", () => {
    expect(cleanVendorTimelineDescription("Vārds ".repeat(200)).length).toBeLessThanOrEqual(240);
  });
  it("CarVertical izvilkumā apraksts bez kājenes", () => {
    const text = `Transportlīdzekļa ierakstu laikposms\n03.2024. Latvija\nIzlikts pārdošanā ${FOOTER}\nDatu avoti\n`;
    const rows = extractCarverticalReport(text).vehicleHistoryTimeline ?? [];
    for (const r of rows) {
      expect(r.description).not.toMatch(/VIN numurs|Ģenerēšanas|Derīguma|Šajā PDF|Reizēm valsts/);
    }
  });
});
