/**
 * 22.12.2026: nobraukuma tabulas starpība pēc krituma, mēneša precizitāte, sludinājuma km datums.
 * Paraugi - īstu pasūtījumu forma ar izdomātu VIN, datumiem un km.
 */
import { describe, expect, it } from "vitest";

import { applyAdifyHistoryLate, applySsLvAdifyAutofill } from "@/lib/admin-ss-lv-adify-autofill";
import { createDefaultSourceBlocks, emptyTirgusFields, toPdfManualVendorBlocks } from "@/lib/admin-source-blocks";
import { vendorTimelineRowAutoPdfCandidate, vendorTimelineRowDefaultInPdf } from "@/lib/carvertical-pdf-parse";
import { listingMileageReadingDate, resolveListingMileageChartRow } from "@/lib/listing-odometer";
import { buildPdfMileageHistoryModel } from "@/lib/pdf-mileage-history";
import type { UnifiedMileageRow } from "@/lib/unified-mileage";
import { buildVehicleLifecycleEvents, vendorTimelineAutoPdfSelector } from "@/lib/vehicle-lifecycle-timeline";

function row(date: string, km: number, src: string, so: number, extra: Partial<UnifiedMileageRow> = {}): UnifiedMileageRow {
  const [d, m, y] = date.split(".").map(Number);
  return {
    date, odometer: String(km), sourceLabel: src, country: "Latvija", sourceOrder: so,
    sortableTime: Date.UTC(y!, m! - 1, d!), ...extra,
  };
}

describe("PDF nobraukuma tabula: starpība pret iepriekšējo rādījumu", () => {
  const rows = [
    row("12.09.2018", 251_000, "Dīlera dati", 0),
    row("05.03.2020", 280_000, "AutoDNA", 1),
    row("15.07.2020", 125_000, "CSDD", 2),
    row("20.07.2021", 133_600, "CSDD", 3),
    row("27.07.2022", 141_000, "CSDD", 4),
  ];
  const model = buildPdfMileageHistoryModel(rows);

  it("krituma rinda rāda kritumu, nākamā - pieaugumu no krituma rādījuma", () => {
    expect([...model.dropOrders]).toEqual([2]);
    expect(model.diffBySourceOrder.get(2)).toBe(-155_000);
    expect(model.diffBySourceOrder.get(3)).toBe(8_600);
    expect(model.diffBySourceOrder.get(4)).toBe(7_400);
  });

  it("sērija atgriežas virs vecās vērtības (kļūdains tikai viens rādījums) - starpība pret iepriekšējo ticamo", () => {
    const m = buildPdfMileageHistoryModel([
      row("08.09.2018", 180_000, "CSDD", 0),
      row("08.09.2019", 283_600, "CSDD", 1),
      row("02.10.2021", 151_200, "AutoDNA", 2),
      row("12.04.2023", 304_984, "CSDD", 3),
    ]);
    if (m.dropOrders.has(2)) expect(m.diffBySourceOrder.get(2)).toBe(-132_400);
    expect(m.diffBySourceOrder.get(3)).toBe(21_384);
  });

  it("mēneša precizitātes rādījums dažus km zem precīzas vizītes nav mīnuss; skaita no lielākā", () => {
    const m = buildPdfMileageHistoryModel([
      row("28.02.2019", 175_554, "Dīlera dati", 0),
      row("01.03.2019", 175_366, "CarVertical", 1, { datePrecision: "month" }),
      row("03.12.2019", 194_142, "Dīlera dati", 2),
    ]);
    expect(m.diffBySourceOrder.has(1)).toBe(false);
    expect(m.diffBySourceOrder.get(2)).toBe(18_588);
    expect(m.dropOrders.size).toBe(0);
  });

  it("precīzu dienu mazs mīnuss paliek redzams", () => {
    const m = buildPdfMileageHistoryModel([
      row("10.02.2019", 175_554, "Dīlera dati", 0),
      row("12.03.2019", 175_366, "CSDD", 1),
      row("03.12.2019", 194_142, "Dīlera dati", 2),
    ]);
    expect(m.diffBySourceOrder.get(1)).toBe(-188);
  });
});

const SS = "https://www.ss.com/msg/lv/transport/cars/bmw/530/abcde.html";
const HISTORY = [
  { date: "21.12.2026", price: 11300, mileage: 188_000, year: 2013, delta: -500 },
  { date: "03.12.2026", price: 11800, mileage: 187_000, year: 2013, delta: -1000 },
  { date: "22.08.2026", price: 12800, mileage: 187_000, year: 2013, delta: 0 },
];
const snapshot = {
  found: true, message: "", rows: HISTORY, durationDays: 122, oldestDate: "22.08.2026", newestDate: "21.12.2026",
  priceChangeEur: -1500, listingUrl: SS,
};

describe("Sludinājuma km datums = kad šis km parādījās", () => {
  it("ielase: jaunākais km ar jaunākās rindas datumu, «Izveidots» paliek pirmā publicēšana", () => {
    const next = applySsLvAdifyAutofill(emptyTirgusFields(), SS, snapshot, { ok: true, currentKm: "188 000 km", postedDateRaw: "21.12.2026" })!;
    expect(next.listingCreated).toBe("22.08.2026");
    expect(next.listingMileageOdometer).toBe("188 000");
    expect(next.listingMileageDate).toBe("21.12.2026");
  });

  it("vēlā papildināšana pēc apmaksas - tas pats datums", () => {
    const prev = { ...emptyTirgusFields(), listingCreated: "21.12.2026", listingMileageDate: "21.12.2026", listingMileageOdometer: "188 000" };
    const next = applyAdifyHistoryLate(prev, snapshot, "21.12.2026")!;
    expect(next.listingCreated).toBe("22.08.2026");
    expect(next.listingMileageDate).toBe("21.12.2026");
  });

  it("jau saglabāts pasūtījums ar izveides datumu: grafikā un tabulā pareizais datums", () => {
    const stored = {
      ...emptyTirgusFields(), listingCreated: "22.08.2026", listingMileageDate: "22.08.2026", listingMileageOdometer: "188 000",
      priceHistory: HISTORY,
    };
    expect(resolveListingMileageChartRow(stored, SS)?.date).toBe("21.12.2026");
  });

  it("km nav mainījies - pirmā publicēšana; km nav vēsturē - jaunākais zināmais datums; bez vēstures - tukšs", () => {
    expect(listingMileageReadingDate(HISTORY, "187000")).toBe("22.08.2026");
    expect(listingMileageReadingDate(HISTORY, "190 000", "24.12.2026")).toBe("24.12.2026");
    expect(listingMileageReadingDate(HISTORY, "190 000", "22.08.2026")).toBe("21.12.2026");
    expect(listingMileageReadingDate([], "188000")).toBe("");
    // Agrākajās rindās km nav pierakstīts - nezinām, vai mainījies: paliek pirmā publicēšana.
    const partial = [HISTORY[0]!, { ...HISTORY[1]!, mileage: null }, { ...HISTORY[2]!, mileage: null }];
    expect(listingMileageReadingDate(partial, "188000")).toBe("");
  });
});

describe("carVertical mēnesis un AutoDNA cenas ieraksts laika joslā", () => {
  function events(firstRegistration: string) {
    const d = createDefaultSourceBlocks();
    d.csdd = { ...d.csdd, registrationNumber: "ZZ1000", firstRegistration };
    d.carvertical = {
      ...d.carvertical,
      vehicleHistoryTimeline: [
        { date: "01.05.2026", country: "Latvija", description: "Veikta tehniskā apskate", includeInPdf: true },
        { date: "01.05.2026", country: "", description: "Ražots", includeInPdf: true },
      ],
    };
    return buildVehicleLifecycleEvents({ csddForm: d.csdd, manualVendorBlocks: toPdfManualVendorBlocks(d) });
  }

  it("mēneša ieraksts pirms pirmās reģistrācijas dienas - «05.2026», ne «01.05.2026»", () => {
    const all = events("2026-05-20");
    expect(all.some((e) => e.date === "01.05.2026")).toBe(false);
    const e = all.find((x) => x.kind === "inspection")!;
    expect(e.date).toBe("05.2026");
    expect(e.time).toBeGreaterThanOrEqual(all.find((x) => x.kind === "first_registration")!.time);
    const at = (re: RegExp) => all.findIndex((x) => re.test(`${x.title} ${x.detail ?? ""}`));
    expect(at(/Ražo/i)).toBeGreaterThanOrEqual(0);
    expect(at(/Ražo/i)).toBeLessThan(at(/Pirmā reģistr/i));
  });

  it("cits mēnesis - datums nemainās", () => {
    expect(events("2020-05-20").some((e) => e.date === "01.05.2026")).toBe(true);
  });

  it("AutoDNA «Vērtība / cenas ieraksts» bez summas pēc noklusējuma PDF nav", () => {
    const r = { date: "21.10.2026", country: "Latvija", description: "Vērtība / cenas ieraksts", odometer: "2900", includeInPdf: false };
    expect(vendorTimelineRowDefaultInPdf(r.description)).toBe(false);
    expect(vendorTimelineRowAutoPdfCandidate(r)).toBe(true);
    expect(vendorTimelineAutoPdfSelector({})(r)).toBe(false);
  });

  it("tās pašas dienas sludinājums un odometrs (viens km) - viena kartīte", () => {
    const d = createDefaultSourceBlocks();
    d.autodna = {
      ...d.autodna,
      serviceHistory: [{ date: "12.05.2020", odometer: "196200", country: "" }, { date: "17.06.2020", odometer: "196300", country: "Latvija" }],
      vehicleHistoryTimeline: [
        { date: "12.05.2020", country: "", description: "Pārdošanā piedāvātais transportlīdzeklis", odometer: "196200", includeInPdf: true },
      ],
    };
    const all = buildVehicleLifecycleEvents({ csddForm: d.csdd, manualVendorBlocks: toPdfManualVendorBlocks(d) });
    expect(all.filter((e) => e.date === "12.05.2020").map((e) => e.kind)).toEqual(["listed"]);
  });
});
