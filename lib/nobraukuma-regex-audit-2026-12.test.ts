/**
 * Nobraukuma regex audits 2026-12: vienota regresija parseriem (tikai km, izdomāti dati).
 */
import { describe, expect, it } from "vitest";
import { parseAutodnaMileagePaste } from "@/lib/autodna-mileage-paste-parse";
import { parseCarverticalOdometerPaste } from "@/lib/carvertical-odometer-paste-parse";
import { parseCheckcarImport } from "@/lib/checkcar-full-report";
import { parseCsddMileagePairsDense } from "@/lib/csdd-mileage-dense-parse";
import { extractListingClaimedKm } from "@/lib/listing-seller-claims";
import { parseMileageHistoryOdometerPaste } from "@/lib/mileage-history-odometer-paste-parse";
import { parseTraficomReport } from "@/lib/traficom-report-parse";
import { parseCarinfoPastedText } from "@/lib/vin-sources/carinfo-parse";

describe("nobraukuma regex audits 2026-12", () => {
  it("AutoDNA: pilns skaitlis km rindā", () => {
    const raw = `TRANSPORTLĪDZEKĻA VĒSTURE
01.06.2024
123456 km
Valsts Vācija`;
    const rows = parseAutodnaMileagePaste(raw);
    expect(rows.some((r) => r.odometer === "123456")).toBe(true);
  });

  it("CarVertical: atstarpēts nobraukums", () => {
    const raw = `Odometra rādījumu ieraksti
06.2024. 123 456 km`;
    const rows = parseCarverticalOdometerPaste(raw);
    expect(rows.some((r) => r.odometer === "123456")).toBe(true);
  });

  it("CSDD blīvais formāts: 6 cipari", () => {
    const rows = parseCsddMileagePairsDense("123456 - 01.01.2024");
    expect(rows[0]?.odometer).toBe("123456");
  });

  it("Mileage history paste: komats km rindā", () => {
    const raw = `Reported odometer readings
Service
281,122 km
2024-03-25`;
    const rows = parseMileageHistoryOdometerPaste(raw);
    expect(rows[0]?.odometer).toBe("281122");
  });

  it("Traficom: pilns km bez tūkstošu atdalītāja", () => {
    const text = `Vehicle information
Source: Transport Register
26.09.2026 22:27
Vehicle identification number (VIN)
WVGZZZE2ZNP009103
Inspection history
2.3.2024 123456 km Odometer reading`;
    const parsed = parseTraficomReport(text);
    expect(parsed?.mileage.some((r) => r.odometer === "123456")).toBe(true);
  });

  it("CheckCar rezerves parseris: 123456 km", () => {
    const text = [
      "VIN: VF1AAAAA012345678",
      "Report Date: 01/01/2026",
      "Lot from Openlane - 15.06.2024",
      "123456 km",
      "5,000 EUR",
    ].join("\n");
    const imp = parseCheckcarImport({ vin: "VF1AAAAA012345678", text });
    expect(imp.parsed.mileage.some((m) => m.odometer === "123456")).toBe(true);
  });

  it("Sludinājuma km: 123456 bez atdalītāja", () => {
    expect(extractListingClaimedKm("Nobraukums 123456 km")).toBe(123_456);
    expect(extractListingClaimedKm("Gads 2023, bez nobraukuma")).toBeNull();
  });

  it("car.info: pilns km ar komatu", () => {
    const text = `Mileage\n298,540 km\nMileage history\nReported odometer readings\nSubsequent inspection\n123456 km\n2024-06-01`;
    const parsed = parseCarinfoPastedText(text);
    expect(parsed.mileage.some((r) => r.odometer === "123456")).toBe(true);
  });
});