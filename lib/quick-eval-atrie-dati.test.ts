import { describe, expect, it } from "vitest";

import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import {
  buildQuickEvalIdentTiles,
  buildQuickEvalMileagePoints,
  detectMileageDrops,
  listingSlugMakeModel,
  listingYearFromUrl,
  listingSpecsNeedRefresh,
  parseQuickEvalSummaryState,
  listingSpecsFromOptions,
} from "@/lib/quick-eval-summary";
import { buildQuickEvalRedFlags, dropBrandLevelSafetyGateFlags, isBrandLevelSafetyGateRow } from "@/lib/quick-eval-auto-core";
import { buildQuickEvalV4View, quickEvalMileageReadings } from "@/lib/quick-eval-v4";
import type { VinScanIndicator } from "@/lib/vin-scan/types";

const LONGO = "https://longo.lv/lietoti-auto/BMW-320-2014/N188873";
const ind = (p: Partial<VinScanIndicator> & { id: string }): VinScanIndicator =>
  ({ label: p.id, country: "", status: "found", summary: "", detail: "", openUrl: null, ...p }) as VinScanIndicator;

describe("Ātrie vērtējumi: identitāte, nobraukums, Safety Gate (04.12)", () => {
  it("gads un marka/modelis no longo.lv saites", () => {
    expect(listingYearFromUrl(LONGO)).toBe("2014");
    expect(listingYearFromUrl("https://www.ss.com/msg/lv/transport/cars/bmw/320/abcde.html")).toBe("");
    expect(listingSlugMakeModel(LONGO)).toBe("BMW 320");
  });

  it("identitāte: CSDD trūkst -> gads no sludinājuma saites ar žetonu, pārējais pelēks", () => {
    const t = buildQuickEvalIdentTiles({ csddSource: "CSDD", engineValue: "", engineCode: "", engineCodeSource: "", listingUrl: LONGO });
    const byLabel = Object.fromEntries(t.map((x) => [x.label, x]));
    expect(byLabel["Gads"]).toEqual({ label: "Gads", value: "2014", source: "longo.lv" });
    expect(byLabel["Kārba"]!.value).toBe("");
    expect(byLabel["Dzinējs"]!.value).toBe("");
  });

  it("identitāte: sludinājuma parametri un VIN dekodētāja gads kā rezerve", () => {
    const specs = listingSpecsFromOptions([
      { label: "Ātrumkārba", value: "Automāts" },
      { label: "Piedziņa", value: "Pilnpiedziņa" },
      { label: "Motors", value: "2.0 dīzelis" },
      { label: "Izlaiduma gads", value: "2013" },
    ]);
    const t = buildQuickEvalIdentTiles({ csddSource: "CSDD", engineValue: "", engineCode: "", engineCodeSource: "", listingSpecs: specs, listingUrl: "https://x.lv/a" });
    expect(t.find((x) => x.label === "Kārba")).toMatchObject({ value: "Automāts", source: "x.lv" });
    expect(t.find((x) => x.label === "Gads")).toMatchObject({ value: "2013", source: "x.lv" });
    const v = buildQuickEvalIdentTiles({
      csddSource: "CSDD API",
      engineValue: "",
      engineCode: "",
      engineCodeSource: "",
      rowYears: [{ id: "vin_decode", label: "WMI", year: "2015" }],
    });
    expect(v.find((x) => x.label === "Gads")).toEqual({ label: "Gads", value: "2015", source: "VIN" });
    const c = buildQuickEvalIdentTiles({ csddSource: "CSDD API", engineValue: "2.0 dīzelis, 135 kW", engineCode: "", engineCodeSource: "", csddYear: "2014" });
    expect(c.find((x) => x.label === "Dzinējs")).toMatchObject({ source: "CSDD API" });
  });

  it("sludinājuma odometrs bez datuma kļūst par vienu nobraukuma punktu (nav «0 rādījumi»)", () => {
    const b = createDefaultSourceBlocks();
    b.tirgus = { ...b.tirgus, listingMileageOdometer: "246 170", listingMileageDate: "", listingCreated: "" };
    const v = buildQuickEvalV4View({
      blocks: b,
      parts: {},
      sourceAt: { listing: "2026-12-04T13:31:00Z" },
      seedAt: null,
      listingUrl: LONGO,
      vinScan: { at: "2026-12-04T13:29:00Z", indicators: [ind({ id: "vin_decode", summary: "BMW · Ražots: Vācija" })] },
      ccVin: null,
      ccVinUrl: "https://checkcar.vin/",
    });
    const pts = buildQuickEvalMileagePoints(quickEvalMileageReadings(v.rows));
    expect(pts).toHaveLength(1);
    expect(pts[0]!.km).toBe(246170);
    expect(pts[0]!.kind).toBe("listing");
    expect(detectMileageDrops(pts)).toEqual([]);
  });

  it("v4 rindu apskates, izsoles un sludinājumu odometri nonāk grafikā; rādījums bez datuma ņem skenēšanas datumu", () => {
    const rows = [
      { id: "carfax_eu", label: "CARFAX.eu", country: "", status: "found", summary: "", openUrl: "", scannedAt: "2026-12-04T10:00:00Z", mileage: [{ date: "", odometer: "100 000" }] },
      { id: "tjekbil", label: "Dānija", country: "DK", status: "found", summary: "", openUrl: "", inspections: [{ date: "2020-05-01", odometer: "60000" }] },
      { id: "thecarapi", label: "TheCarApi", country: "", status: "found", summary: "", openUrl: "", auctions: [{ date: "2022-02-02", odometer: "80 000 km" }] },
    ];
    const pts = buildQuickEvalMileagePoints(quickEvalMileageReadings(rows));
    expect(pts.map((p) => p.km)).toEqual([60000, 80000, 100000]);
  });

  it("ES Safety Gate markas līmenī nav karogs (jaunajiem un jau saglabātajiem)", () => {
    const sg = ind({
      id: "eu_safety_gate",
      label: "ES Safety Gate",
      summary: "ES Safety Gate: 8 markas līmeņa brīdinājumi - BMW, modelis nav zināms",
      flags: { recallCount: 8 },
    });
    expect(isBrandLevelSafetyGateRow(sg)).toBe(true);
    const flags = buildQuickEvalRedFlags({ issues: [], banners: [], indicators: [sg] });
    expect(flags.some((f) => /Safety Gate/.test(f.text))).toBe(false);
    const stored = [{ severity: "yellow" as const, text: "ES Safety Gate: atsaukumi 8" }, { severity: "red" as const, text: "Cits" }];
    expect(dropBrandLevelSafetyGateFlags(stored, [sg]).map((f) => f.text)).toEqual(["Cits"]);
    // Modeļa līmenis paliek.
    const model = ind({ id: "eu_safety_gate", label: "ES Safety Gate", summary: "3 modeļa līmeņa atsaukumi", flags: { recallCount: 3 } });
    expect(buildQuickEvalRedFlags({ issues: [], banners: [], indicators: [model] }).some((f) => /atsaukumi 3/.test(f.text))).toBe(true);
    expect(dropBrandLevelSafetyGateFlags(stored, [model])).toHaveLength(2);
  });

  it("sludinājuma parametru kešs: saglabājas, ne biežāk kā reizi 24 h (arī pēc neveiksmes)", () => {
    const now = Date.parse("2026-12-05T10:00:00Z");
    const st = parseQuickEvalSummaryState({ listingSpecs: { specs: { gearbox: "Automāts", krasa: "x" }, triedAt: "2026-12-05T08:00:00Z" } });
    expect(st?.listingSpecs?.specs).toEqual({ gearbox: "Automāts" });
    expect(listingSpecsNeedRefresh(st?.listingSpecs, now)).toBe(false);
    // neizdevies mēģinājums (tukši parametri) tāpat neatkārtojas 24 h
    const failed = parseQuickEvalSummaryState({ listingSpecs: { specs: {}, triedAt: "2026-12-05T09:00:00Z" } });
    expect(failed?.listingSpecs).toEqual({ specs: {}, triedAt: "2026-12-05T09:00:00Z" });
    expect(listingSpecsNeedRefresh(failed?.listingSpecs, now)).toBe(false);
    expect(listingSpecsNeedRefresh(failed?.listingSpecs, now + 25 * 3600_000)).toBe(true);
    expect(listingSpecsNeedRefresh(undefined, now)).toBe(true);
  });
});
