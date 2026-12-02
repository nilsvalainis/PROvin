import { describe, expect, it } from "vitest";
import { ONEAUTO_PRODUCTS, oneautoChargedCostCents } from "@/lib/oneauto-catalog";
import { DEALER_CHECK_SOURCES } from "@/lib/dealer-check";
import { DEALER_AUTO_PRODUCT_IDS } from "@/lib/dealer-data-job-types";
import { buildOneautoProductResult } from "@/lib/oneauto-product-result";
import { autoRecordsBlockToPlainText, emptyAutoRecordsBlock } from "@/lib/admin-source-blocks";
import { emptyOneautoIngest } from "@/lib/oneauto-to-auto-records";
import {
  ONEAUTO_SERVICE_SCHEDULE_PATH,
  formatOneautoScheduleInterval,
  formatOneautoScheduleOilNorm,
  oneautoScheduleActionLv,
  oneautoScheduleOilNorm,
  oneautoScheduleWorkLines,
  oneautoServiceScheduleFromResults,
  oneautoServiceSchedulePayloadIsEmpty,
  oneautoServiceScheduleToPlainText,
  parseOneautoServiceSchedule,
} from "@/lib/oneauto-service-schedule";

/** Pēc OneAuto Swagger (complete.json) parauga; VIN - dokumentācijas viettura. */
const FIXTURE = {
  success: true,
  result: {
    vehicle_identification_number: "ABCDE123456F78910",
    normal_services: [
      {
        service_id: "SID1002",
        service_interval_desc: "every 60000 km or 24 months",
        service_months: 24,
        service_kms: 60000,
        service_miles: 37282,
        service_description: "Engine Oil, Oil Filter, Air Filter, Spark Plugs, Brake Fluid",
        service_time_hours: 2.4,
        service_tasks: [
          { task_id: "TID2001", task_description: "Engine oil and filter", task_action: "Renew", vehicle_position: "Vehicle On Lift" },
          { task_id: "TID2002", task_description: "Brake fluid", task_action: "Renew", vehicle_position: "Vehicle On Floor" },
        ],
        service_parts: [],
      },
      {
        service_id: "SID1001",
        service_interval_desc: "every 30000 km or 12 months",
        service_months: 12,
        service_kms: 30000,
        service_miles: 18641,
        service_description: "Engine Oil, Filter, interior air, Oil Filter, Sealing Plug, oil sump",
        service_time_hours: 1,
        service_tasks: [
          { task_id: "TID1001", task_description: "Outstanding campaigns and recalls", task_action: "Check", vehicle_position: "Vehicle On Floor" },
          { task_id: "TID1002", task_description: "Engine oil level", task_action: "Check", vehicle_position: "Vehicle On Floor" },
          { task_id: "TID1001", task_description: "Outstanding campaigns and recalls", task_action: "Check", vehicle_position: "Vehicle On Floor" },
        ],
        service_parts: [
          {
            part_number: "F026407231",
            part_desc: "Oil Filter",
            supplier_id: 30,
            supplier_desc: "BOSCH",
            part_grade: "Grade A",
            oe_part_number: "074 115 562",
            service_id: "SID1001",
            part_attributes: [{ name: "Outer diameter [mm]", value: "91" }],
          },
        ],
      },
    ],
    extra_services: [
      {
        service_id: "SID1075",
        service_interval_desc: "every 300000 km,regardless of elapsed time",
        service_months: 24,
        service_kms: 300000,
        service_miles: 186412,
        service_description: "Timing Chain",
        service_time_hours: 2.9,
        service_tasks: [
          { task_id: "TID1001", task_description: "Timing chain(s)", task_action: "Renew", vehicle_position: "Engine Bay Operations" },
        ],
        service_parts: [],
      },
    ],
  },
};

describe("OneAuto OE Service Schedule", () => {
  it("katalogā: 2,10 €, v2 ceļš, nav automātikā un dīlera pārbaudē", () => {
    const p = ONEAUTO_PRODUCTS.find((x) => x.id === "oe_service_schedule");
    expect(p?.priceCents).toBe(210);
    expect(p?.path).toBe(ONEAUTO_SERVICE_SCHEDULE_PATH);
    expect(ONEAUTO_SERVICE_SCHEDULE_PATH).toBe("/oneauto/oeserviceschedulefromvin/v2");
    expect((DEALER_AUTO_PRODUCT_IDS as readonly string[]).includes("oe_service_schedule")).toBe(false);
    expect(DEALER_CHECK_SOURCES.some((s) => s.id === "oe_service_schedule")).toBe(false);
  });

  it("parsē parastās un papildu apkopes", () => {
    const s = parseOneautoServiceSchedule(FIXTURE);
    expect(s.normal).toHaveLength(2);
    expect(s.extra).toHaveLength(1);
    const first = s.normal.find((x) => x.id === "SID1001")!;
    expect(first.km).toBe(30000);
    expect(first.months).toBe(12);
    expect(first.hours).toBe(1);
    // dublēts uzdevums izmests
    expect(first.tasks).toHaveLength(2);
    expect(first.parts[0]).toEqual({ description: "Oil Filter", oePartNumber: "074 115 562", supplier: "BOSCH" });
    expect(s.extra[0]!.description).toBe("Timing Chain");
  });

  it("intervāls un darbi latviski", () => {
    const s = parseOneautoServiceSchedule(FIXTURE);
    expect(formatOneautoScheduleInterval(s.extra[0]!)).toBe("300 000 km / 24 mēn.");
    expect(formatOneautoScheduleInterval({ km: null, months: null, intervalDesc: "at first service" })).toBe(
      "at first service",
    );
    expect(oneautoScheduleWorkLines(s.extra[0]!)).toEqual(["Nomainīt: Timing chain(s)"]);
    expect(oneautoScheduleActionLv("Check")).toBe("Pārbaudīt");
    expect(oneautoScheduleActionLv("Something")).toBe("Something");
  });

  it("eļļas norma: īsākais «every» intervāls ar motoreļļas maiņu", () => {
    const norm = oneautoScheduleOilNorm(parseOneautoServiceSchedule(FIXTURE));
    expect(norm).toEqual({ km: 30000, months: 12, serviceId: "SID1001" });
    expect(formatOneautoScheduleOilNorm(norm!)).toBe("30 000 km / 12 mēn.");
  });

  it("eļļas norma nav, ja grafikā ir tikai pārbaudes vai kārbas eļļa", () => {
    const s = parseOneautoServiceSchedule({
      result: {
        normal_services: [
          {
            service_id: "A",
            service_interval_desc: "every 15000 km",
            service_kms: 15000,
            service_description: "Gearbox oil",
            service_tasks: [{ task_description: "Engine oil level", task_action: "Check" }],
          },
        ],
      },
    });
    expect(oneautoScheduleOilNorm(s)).toBeNull();
  });

  it("tukša atbilde = nav rezultāta (nav iekasēts)", () => {
    const empty = { success: true, result: { vehicle_identification_number: "X", normal_services: [], extra_services: [] } };
    expect(oneautoServiceSchedulePayloadIsEmpty(empty)).toBe(true);
    expect(oneautoServiceSchedulePayloadIsEmpty(FIXTURE)).toBe(false);
    // nesaprotama struktūra - lemj vispārīgā klasifikācija
    expect(oneautoServiceSchedulePayloadIsEmpty({ success: false, error: "x" })).toBe(false);
  });

  it("iekasē 2,10 € tikai par ielādētu grafiku; slēdzis OFF - bez maksas", () => {
    const ok = buildOneautoProductResult({ ok: true, status: 200, payload: FIXTURE });
    expect(ok.ok).toBe(true);
    expect(oneautoChargedCostCents(["oe_service_schedule"], { oe_service_schedule: ok })).toBe(210);
    const off = buildOneautoProductResult({
      ok: false,
      status: 403,
      payload: { success: false, error: "The requested service has not been enabled" },
    });
    expect(off.error).toBe("service_not_enabled");
    expect(oneautoChargedCostCents(["oe_service_schedule"], { oe_service_schedule: off })).toBe(0);
  });

  it("no admina results bloka un teksts AI kontekstam", () => {
    const s = oneautoServiceScheduleFromResults({ oe_service_schedule: { ok: true, payload: FIXTURE } });
    expect(s?.normal).toHaveLength(2);
    expect(oneautoServiceScheduleFromResults({})).toBeNull();
    const text = oneautoServiceScheduleToPlainText(s!);
    expect(text).toContain("NAV veikto darbu vēsture");
    expect(text).toContain("Motoreļļas maiņa pēc grafika: 30 000 km / 12 mēn.");
    expect(text).toContain("- 300 000 km / 24 mēn.: Nomainīt: Timing chain(s)");
    // visa tabula: abas parastās apkopes, sakārtotas pēc km
    expect(text.indexOf("- 30 000 km")).toBeLessThan(text.indexOf("- 60 000 km"));
    const short = oneautoServiceScheduleToPlainText(s!, 120);
    expect(short.length).toBeLessThanOrEqual(150);
    expect(short).toContain("saīsināts");
  });

  it("AI kontekstā (auto_records teksts) ir viss grafiks", () => {
    const ar = emptyAutoRecordsBlock();
    const text = autoRecordsBlockToPlainText({
      ...ar,
      oneautoIngest: {
        ...(ar.oneautoIngest ?? emptyOneautoIngest()),
        results: { oe_service_schedule: { ok: true, payload: FIXTURE } },
      },
    });
    expect(text).toContain("Ražotāja apkopju grafiks (OneAuto OE Service Schedule");
    expect(text).toContain("Nomainīt: Brake fluid");
  });
});
