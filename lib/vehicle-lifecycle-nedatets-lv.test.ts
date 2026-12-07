import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks, SOURCE_BLOCK_LABELS } from "@/lib/admin-source-blocks";
import type { ClientManualVendorBlockPdf } from "@/lib/client-report-html";
import {
  buildVehicleLifecycleEvents,
  lifecycleCountryTimelineEntries,
  LIFECYCLE_RECORD_TRANSITION_NOTE_LV,
  type LifecycleInput,
} from "@/lib/vehicle-lifecycle-timeline";

function input(opts: { status?: string; plate?: string; undatedKm?: string; lvDated?: boolean }): LifecycleInput {
  const blocks = createDefaultSourceBlocks();
  blocks.csdd = {
    ...blocks.csdd,
    registrationStatus: opts.status ?? "",
    registrationNumber: opts.plate ?? "",
    mileageHistory: opts.lvDated ? [{ date: "05.01.2024", odometer: "150000", country: "Latvija" }] : [],
    prevInspectionBlock: { ...blocks.csdd.prevInspectionBlock, odometer: opts.undatedKm ?? "164179" },
  };
  const de = {
    title: SOURCE_BLOCK_LABELS.autodna,
    mileageRows: [{ date: "10.07.2025", odometer: "163442", country: "Vācija" }],
    incidentRows: [],
    comments: "",
    vehicleHistoryTimeline: [],
  } as ClientManualVendorBlockPdf;
  return { csddForm: blocks.csdd, manualVendorBlocks: [de], tirgusForm: blocks.tirgus } as LifecycleInput;
}

describe("nedatēts Latvijas CSDD ieraksts laika joslā", () => {
  it("Eksports + LV numurzīme: Latvija pēc Vācijas, bez datuma, ar «Fiksēts ieraksts» pāreju", () => {
    const events = buildVehicleLifecycleEvents(input({ status: "Eksports", plate: "AB1234" }));
    const lv = events.find((e) => e.undatedRecord);
    expect(lv).toBeTruthy();
    expect(lv!.country).toBe("Latvija");
    expect(lv!.date).toBe("-");
    const de = events.findIndex((e) => e.country === "Vācija" && e.time > 0 && !e.undatedRecord);
    expect(events.indexOf(lv!)).toBeGreaterThan(de);
    const imp = events.find((e) => e.kind === "import" && e.country === "Latvija");
    expect(imp?.countryEvidence).toBe("record");
    expect(LIFECYCLE_RECORD_TRANSITION_NOTE_LV).toBe("Fiksēts ieraksts");
    expect(lifecycleCountryTimelineEntries(events).some((p) => p.country === "Latvija")).toBe(true);
  });

  it("bez CSDD LV pierādījuma Latvijas nav", () => {
    const events = buildVehicleLifecycleEvents(input({}));
    expect(events.some((e) => e.undatedRecord)).toBe(false);
    expect(events.some((e) => e.country === "Latvija")).toBe(false);
  });

  it("ja Latvija jau datēta - dublikāta nav", () => {
    const events = buildVehicleLifecycleEvents(input({ status: "Eksports", plate: "AB1234", lvDated: true }));
    expect(events.some((e) => e.undatedRecord)).toBe(false);
  });
});
