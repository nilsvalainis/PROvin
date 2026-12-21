/**
 * 21.12 (Nils, BMW X3): auto ražots Francijas tirgum un reģistrēts Francijā, bet apkalpots BMW dīlera servisā
 * Vācijā; CSDD «Iepriekšējās reģistrācijas valsts: FRANCIJA». Laika joslā pārejai jābūt «Francija → Latvija»,
 * nevis «Vācija → Latvija». Dati anonimizēti (VIN izdomāts), datumi un km kā pasūtījumā.
 */
import { describe, expect, it } from "vitest";
import { mergeSourceBlocksWithDefaults, toPdfManualVendorBlocks } from "@/lib/admin-source-blocks";
import { dealerEquipmentItemsFromLines } from "@/lib/pdf-equipment-groups";
import { isVendorTimelineListingRecord } from "@/lib/vendor-timeline-listing";
import { buildVehicleLifecycleEvents, type LifecycleInput } from "@/lib/vehicle-lifecycle-timeline";

const DE_LOC = "BMW DĪLERIS AG, Teststraße 1, 60314 Frankfurt, Germany";

function x3Input(opts: { previousCountry?: string } = {}): LifecycleInput {
  const blocks = mergeSourceBlocksWithDefaults({
    csdd: {
      vin: "WBAXX00000X000001",
      makeModel: "BMW X3",
      firstRegistration: "2011-02-01",
      firstRegistrationLatvia: "2020-06-17",
      previousRegistrationCountry: opts.previousCountry ?? "FRANCIJA",
      ownerRegistrationEvents: [{ date: "17.06.2020", label: "Pirmā reģistrācija Latvijā" }],
      mileageHistory: [
        { date: "30.07.2026", odometer: "272203", country: "Latvija" },
        { date: "17.06.2020", odometer: "196363", country: "Latvija" },
      ],
    },
    auto_records: {
      serviceHistory: [
        { date: "03.12.2019", odometer: "194142", country: "Vācija" },
        { date: "11.02.2019", odometer: "175554", country: "Vācija" },
        { date: "19.11.2014", odometer: "101628", country: "Vācija" },
      ],
      serviceWorks: [
        { date: "03.12.2019", odometer: "194142", location: DE_LOC, works: "Priekšējās bremzes" },
        { date: "11.02.2019", odometer: "175554", location: DE_LOC, works: "Motoreļļas maiņa" },
        { date: "19.11.2014", odometer: "101628", location: DE_LOC, works: "Bremžu šķidruma maiņa" },
      ],
    },
    autodna: {
      serviceHistory: [{ date: "17.06.2020", odometer: "196363", country: "Latvija" }],
      comments: "Laikposma ieraksti.",
      vehicleHistoryTimeline: [
        { date: "23.06.2020", country: "Francija", description: "Automašīnas noņemšana no reģistra", includeInPdf: true },
        { date: "12.05.2020", country: "", description: "Pārdošanā piedāvātais transportlīdzeklis", odometer: "196233", includeInPdf: true },
      ],
    },
  } as never);
  return {
    csddForm: blocks.csdd,
    autoRecordsBlock: blocks.auto_records,
    manualVendorBlocks: toPdfManualVendorBlocks(blocks),
  };
}

describe("X3: CSDD iepriekšējā valsts pret dīlera servisa valsti", () => {
  it("pāreja ir «Francija → Latvija», ne «Vācija → Latvija»", () => {
    const imports = buildVehicleLifecycleEvents(x3Input()).filter((e) => e.kind === "import");
    expect(imports.map((e) => e.title)).toEqual(["Francija → Latvija"]);
  });

  it("Francijas noņemšana no reģistra 6 dienas pēc LV reģistrācijas pievienojas pārejai, nav atsevišķas kartītes", () => {
    const ev = buildVehicleLifecycleEvents(x3Input());
    expect(ev.some((e) => e.kind !== "import" && e.country === "Francija")).toBe(false);
    expect(ev.find((e) => e.kind === "import")?.sources.some((s) => /autodna/i.test(s))).toBe(true);
  });

  it("ja CSDD iepriekšējā valsts sakrīt ar servisa valsti - pāreja nemainās", () => {
    const imports = buildVehicleLifecycleEvents(x3Input({ previousCountry: "VĀCIJA" })).filter((e) => e.kind === "import");
    expect(imports.map((e) => e.title)).toEqual(["Vācija → Latvija"]);
  });

  it("sludinājums «Pārdošanā piedāvātais transportlīdzeklis» ir sludinājums, ne «Ieraksts reģistrā»", () => {
    expect(isVendorTimelineListingRecord("Pārdošanā piedāvātais transportlīdzeklis")).toBe(true);
    expect(isVendorTimelineListingRecord("Pārdošanai piedāvāts")).toBe(true);
    const ev = buildVehicleLifecycleEvents(x3Input());
    expect(ev.some((e) => e.title === "Ieraksts reģistrā")).toBe(false);
  });
});

describe("BMW aprīkojums: «S0» + kods salīmēts ar aprakstu", () => {
  it("«S01» + «CCAutomatic…» -> kods 1CC, apraksts bez atlikuma", () => {
    const items = dealerEquipmentItemsFromLines([
      { code: "S01", description: "CCAutomatic Start/Stop function" },
      { code: "S08", description: "TLDaytime Lights Front And Rear Aktiv" },
      { code: "1CD", description: "Brake Energy RegenerationS0" },
      { code: "S06", description: "DVD player" },
    ]);
    expect(items.map((i) => [i.code, i.description])).toEqual([
      ["1CC", "Automatic Start/Stop function"],
      ["8TL", "Daytime Lights Front And Rear Aktiv"],
      ["1CD", "Brake Energy Regeneration"],
      ["S06", "DVD player"],
    ]);
  });
});
