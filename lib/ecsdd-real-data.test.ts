import { describe, expect, it } from "vitest";
import { reduceEcsddResult } from "@/lib/ecsdd-auto-logic";
import { hasEcsddVehicleData, isEcsddHelpText } from "@/lib/ecsdd-real-data";
import { ECSDD_RAW_LONG_HISTORY, ECSDD_RAW_LV_ABROAD } from "@/lib/vin-scan/__fixtures__/ecsdd-smartid-2026-11-26";
import { classifySnapshot, hasTadatiVehicleData, isTadatiHelpPage } from "@/relay/provin-ecsdd/lib/ecsdd-page.mjs";

/** Lapas teksts auto, kura CSDD nav (izdomāts VIN; e.csdd palīgteksts). */
const HELP = [
  "Transportlīdzekļa dati",
  "Šeit var uzzināt marku, modeli, tehniskās apskates un odometra rādījumus.",
  "Lai atrastu šo informāciju, norāda transportlīdzekļa VIN.",
  "Atgriezties uz sākumu",
].join("\n");

const REAL = [
  ECSDD_RAW_LV_ABROAD,
  ECSDD_RAW_LONG_HISTORY,
  "Reģistrācijas numurs AB1234",
  "Marka Modelis BMW 640I",
  "Reģistrācijas statuss: nav reģistrēts",
  "Odometra rādījums:\n499579",
  "VIN WAUZZZ00000000001",
  "192100- 02.10.2026",
];
const EMPTY = [
  "",
  HELP,
  "Reģistrācijas vai VIN numurs:\nSākums",
  "Reģistrācijas numurs vai VIN",
  "Tehniskie dati\nMarka, modelis:\t",
  "teksts",
  "Informācija sagatavota elektroniski 26.11.2026 21:21:35",
];

const ev = { kind: "job" as const, jobId: "j", ref: "order_x", query: "WAUZZZ00000000001", state: "result" as const };

describe("e.csdd «atrasts» tikai ar īstu auto lauku (23.12)", () => {
  it.each(REAL)("īsti dati: %s", (t) => {
    expect(hasEcsddVehicleData(t)).toBe(true);
    expect(reduceEcsddResult(null, { ...ev, found: true, rawText: t }, "t").state).toBe("found");
  });

  it.each(EMPTY)("nav datu: %s", (t) => {
    expect(hasEcsddVehicleData(t)).toBe(false);
    expect(reduceEcsddResult(null, { ...ev, found: true, rawText: t }, "t").state).not.toBe("found");
  });

  it("palīgteksts = nav atrasts, teksts netiek glabāts", () => {
    expect(isEcsddHelpText(HELP)).toBe(true);
    const s = reduceEcsddResult(null, { ...ev, found: true, rawText: HELP }, "t");
    expect(s.state).toBe("not_found");
    expect(s.rawText).toBeUndefined();
  });

  it("īsti dati ar palīgtekstu lapas beigās paliek atrasti", () => {
    expect(reduceEcsddResult(null, { ...ev, found: true, rawText: `${ECSDD_RAW_LV_ABROAD}\n${HELP}` }, "t").state).toBe("found");
  });

  it("relejs un vietne spriež vienādi", () => {
    for (const t of [...REAL, ...EMPTY]) {
      expect(hasTadatiVehicleData(t), t).toBe(hasEcsddVehicleData(t));
      expect(isTadatiHelpPage(t), t).toBe(isEcsddHelpText(t));
    }
  });

  it("releja lapas atpazīšana: palīgteksts ar izvēlni, VIN un datumu nav rezultāts", () => {
    const page = `Reģistrācijas vai VIN numurs: WAUZZZ00000000001 Tehniskā apskate Maksājumi 23.12.2026 ${HELP}`;
    const snap = { host: "e.csdd.lv", text: page, buttons: [{ text: "Iziet" }] };
    expect(classifySnapshot(snap, { submitted: true })).toBe("tadati_not_found");
  });
});
