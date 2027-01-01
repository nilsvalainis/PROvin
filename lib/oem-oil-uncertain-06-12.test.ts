/**
 * Nils 06.12 (LAW): ražotāja eļļas intervālu atskaitē nerāda, ja neesam droši.
 * VW komerctransports (WV1/WV2/WV3) - bez VAG LongLife noklusējuma; dīlera servisa plāns (OneAuto
 * OE Service Schedule) ir pārāks par koda noklusējumu; admina norma vienmēr pirmā.
 * Visi VIN sintētiski.
 */
import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock, type AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import {
  applyDefaultOemLine,
  buildOilIntervalSeriesForBlock,
  oilExceededIntervalsForBlock,
  oilIntervalNotesWithRequiredNotes,
  oilOemUnknownForBlock,
  resolveOilIntervalOemWithSource,
} from "@/lib/oil-change-interval-chart";
import { defaultOemOilIntervalForVehicle, vagCommercialVehicle } from "@/lib/oem-oil-interval";
import { oneautoScheduleOilNorm, parseOneautoServiceSchedule } from "@/lib/oneauto-service-schedule";

const CRAFTER_VIN = "WV1ZZZSYZM9000001"; // sintētisks: WV1 + SY + 2021
const VW_CAR_VIN = "WVWZZZ1KZM0000001"; // sintētisks vieglais VW, 2021
const BMW_VIN = "WBAZZZ00ZL0000001"; // sintētisks BMW, 2020
const TOYOTA_VIN = "JTDZZZ00Z00000001"; // sintētisks Toyota

const CRAFTER_SCHEDULE = {
  success: true,
  result: {
    vehicle_identification_number: CRAFTER_VIN,
    normal_services: [
      {
        service_id: "S1",
        service_interval_desc: "every 50000 km or 24 months",
        service_months: 24,
        service_kms: 50000,
        service_description: "Engine Oil, Oil Filter",
        service_tasks: [{ task_description: "Engine oil and filter", task_action: "Renew" }],
      },
    ],
    extra_services: [],
  },
};

/** Eļļas maiņas ar 45 000 km / 23 mēn. soli: virs 30 000, zem 50 000. */
const WORKS: [string, string, string][] = [
  ["10.01.2021", "10000", "Motoreļļas maiņa, eļļas filtrs"],
  ["10.12.2022", "55000", "Motoreļļas maiņa, eļļas filtrs"],
];

function blockOf(opts: {
  vin: string;
  model: string;
  fuel: string;
  schedule?: unknown;
  oemKm?: number;
  oemMonths?: number;
}): AutoRecordsBlockState {
  const b = emptyAutoRecordsBlock();
  b.outvinReport = {
    ...(b.outvinReport as object),
    vehicleInfo: { vinCode: opts.vin, model: opts.model, fuel: opts.fuel },
  } as never;
  b.serviceWorks = WORKS.map(([date, odometer, works]) => ({ date, odometer, location: "Dīleris", works }));
  if (opts.schedule) {
    b.oneautoIngest = {
      ...(b.oneautoIngest ?? {}),
      results: { oe_service_schedule: { ok: true, payload: opts.schedule } },
    } as never;
  }
  if (opts.oemKm != null) {
    b.oilIntervalChart = {
      rows: [],
      oemKm: opts.oemKm,
      oemMonths: opts.oemMonths ?? null,
      highlightOverOem: true,
      useSavedRows: false,
    };
  }
  return b;
}

const NOW = Date.UTC(2023, 5, 1);

function anyStretch(b: AutoRecordsBlockState): boolean {
  return buildOilIntervalSeriesForBlock(b, { nowMs: NOW }).points.some(
    (p) => p.tone === "stretch" || p.periodTone === "stretch",
  );
}

describe("06.12: OEM eļļas intervāls tikai, ja drošs", () => {
  it("OneAuto grafika norma pieņem 50 000 km (robeža 60 000)", () => {
    expect(oneautoScheduleOilNorm(parseOneautoServiceSchedule(CRAFTER_SCHEDULE))).toMatchObject({ km: 50_000, months: 24 });
  });

  it("Crafter-līdzīgs WV1 ar OE Service Schedule 50 000 / 24 -> 50 000 / 24 (dīlera servisa plāns)", () => {
    const b = blockOf({ vin: CRAFTER_VIN, model: "Crafter", fuel: "diesel", schedule: CRAFTER_SCHEDULE });
    const res = resolveOilIntervalOemWithSource(b);
    expect(res?.source).toBe("oe_schedule");
    expect(res?.oem).toEqual({ km: 50_000, kmMin: null, months: 24 });
    expect(anyStretch(b)).toBe(false);
    expect(applyDefaultOemLine(b, "Ražotāja intervāls: nav droši zināms. Teksts.")).toContain(
      "Ražotāja intervāls: 50 000 km / 24 mēn.",
    );
    expect(applyDefaultOemLine(b, "Ražotāja intervāls: 30 000 km / 24 mēn. Teksts.")).toBe(
      "Ražotāja intervāls: 50 000 km / 24 mēn. Teksts.",
    );
  });

  it("WV1 bez plāna -> nav droši zināms, nav pārsnieguma", () => {
    expect(vagCommercialVehicle({ vin: CRAFTER_VIN })).toBe(true);
    expect(defaultOemOilIntervalForVehicle({ vin: CRAFTER_VIN, fuel: ["diesel"], descriptions: ["Volkswagen Crafter"] })).toBeNull();
    const b = blockOf({ vin: CRAFTER_VIN, model: "Crafter", fuel: "diesel" });
    expect(resolveOilIntervalOemWithSource(b)).toBeNull();
    expect(oilOemUnknownForBlock(b)).toBe(true);
    expect(anyStretch(b)).toBe(false);
    expect(oilExceededIntervalsForBlock(b)).toEqual([]);
    // AI izdomāts skaitlis -> «nav droši zināms»; «pārsniedz» piebildes nav.
    const out = oilIntervalNotesWithRequiredNotes(
      b,
      "Ražotāja intervāls: 30 000 km / 24 mēn. Solis 45 000 km pārsniedz ražotāja intervālu.",
      "lv",
      { nowMs: NOW },
    );
    expect(out.startsWith("Ražotāja intervāls: nav droši zināms.")).toBe(true);
    expect(out).not.toMatch(/30 000 km \/ 24 mēn/);
  });

  it("VW komerctransports arī pēc modeļa nosaukuma (WV2 / Transporter, Caddy)", () => {
    expect(vagCommercialVehicle({ vin: "WV2ZZZ7HZM0000001" })).toBe(true);
    expect(vagCommercialVehicle({ vin: "XXXZZZ00ZM0000001", descriptions: ["Volkswagen Transporter T6.1"] })).toBe(true);
    expect(vagCommercialVehicle({ vin: "XXXZZZ00ZM0000001", descriptions: ["VW Caddy"] })).toBe(true);
    expect(vagCommercialVehicle({ vin: VW_CAR_VIN, descriptions: ["Volkswagen Golf"] })).toBe(false);
  });

  it("VW vieglais (WVW) bez plāna -> esošais VAG LongLife 30 000 / 24", () => {
    const b = blockOf({ vin: VW_CAR_VIN, model: "Golf", fuel: "diesel" });
    const res = resolveOilIntervalOemWithSource(b);
    expect(res?.source).toBe("code_default");
    expect(res?.oem).toEqual({ km: 30_000, kmMin: 15_000, months: 24 });
    expect(oilOemUnknownForBlock(b)).toBe(false);
    expect(anyStretch(b)).toBe(true);
  });

  it("BMW dīzelis (CBS 30 000 / 24) un Toyota 15 000 / 12 nemainās", () => {
    const bmw = resolveOilIntervalOemWithSource(blockOf({ vin: BMW_VIN, model: "530d", fuel: "diesel" }));
    expect(bmw).toEqual({ oem: { km: 30_000, kmMin: null, months: 24 }, source: "code_default" });
    const toyota = resolveOilIntervalOemWithSource(blockOf({ vin: TOYOTA_VIN, model: "Toyota RAV4", fuel: "petrol" }));
    expect(toyota).toEqual({ oem: { km: 15_000, kmMin: null, months: 12 }, source: "code_default" });
  });

  it("admina oemKm vienmēr pirmais (arī pret OneAuto grafiku un komerctransportu)", () => {
    const withSchedule = blockOf({
      vin: CRAFTER_VIN,
      model: "Crafter",
      fuel: "diesel",
      schedule: CRAFTER_SCHEDULE,
      oemKm: 20_000,
      oemMonths: 12,
    });
    expect(resolveOilIntervalOemWithSource(withSchedule)).toEqual({
      oem: { km: 20_000, kmMin: null, months: 12 },
      source: "admin",
    });
    expect(applyDefaultOemLine(withSchedule, "Ražotāja intervāls: nav droši zināms.")).toBe(
      "Ražotāja intervāls: nav droši zināms.",
    );
    const noSchedule = blockOf({ vin: CRAFTER_VIN, model: "Crafter", fuel: "diesel", oemKm: 40_000, oemMonths: 24 });
    expect(resolveOilIntervalOemWithSource(noSchedule)?.source).toBe("admin");
    expect(oilOemUnknownForBlock(noSchedule)).toBe(false);
  });
});
