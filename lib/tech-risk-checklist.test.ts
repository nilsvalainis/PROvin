/**
 * Tehnisko risku kontrolsaraksts (Nils 29.12.2026). Anonimizēts Passat tipa paraugs: dzinēja kods DFHA, DSG DQ381, pilnpiedziņa,
 * 166 303 km, eļļas maiņas pie 31 508 / 65 856 / 97 227 / 127 439 / 159 126 km, pirmā reģ. 2020-09-28, ārvalsts apskate.
 * Datumi, VIN un numuri izdomāti.
 */
import { describe, expect, it } from "vitest";
import { emptyAutoRecordsBlock, mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { lintTechnicalRiskText } from "@/lib/admin-ai-technical-risk-lint";
import { dpfForeignInspectionLaw, ensureDpfForeignInspectionRisk, type DpfLawForm } from "@/lib/dpf-foreign-inspection-law";
import {
  buildTechRiskChecklist,
  kmFiguresIn,
  lintTechRiskChecklist,
  techRiskChecklistPromptBlock,
  type TechRiskChecklistInput,
} from "@/lib/tech-risk-checklist";
import { buildTechRiskChecklistForOrder, resolveChecklistDrive, resolveChecklistSecondary } from "@/lib/tech-risk-checklist-facts";
import { findProvinKbEntry } from "@/lib/provin-kb";
import { lookupTimingDrive } from "@/lib/unit-facts/timing-drive";

const OIL_ROWS = [
  ["10.03.2021", "31508"],
  ["15.05.2022", "65856"],
  ["20.06.2023", "97227"],
  ["02.07.2024", "127439"],
  ["18.08.2025", "159126"],
] as const;

const GEARBOX_DCT = { kind: "dct", family: "automatic", labelLv: "divsajūgu", evidence: [], conflict: false } as never;

function passatBlocks(): WorkspaceSourceBlocks {
  const b = mergeSourceBlocksWithDefaults({} as WorkspaceSourceBlocks);
  const auto = emptyAutoRecordsBlock();
  auto.oilIntervalChart = {
    useSavedRows: true,
    highlightOverOem: true,
    oemKm: 30_000,
    oemMonths: 24,
    rows: OIL_ROWS.map(([date, odometer], i) => ({ id: `r${i}`, date, odometer, works: "Eļļas maiņa" })),
  };
  return { ...b, auto_records: auto } as WorkspaceSourceBlocks;
}

const PASSAT_CHECKLIST_ARGS = {
  sourceBlocks: passatBlocks(),
  engineCode: "DFHA",
  timing: null,
  gearbox: GEARBOX_DCT,
  latestKm: 166_303,
  fuelRaw: "Dīzeļdegviela",
} as const;

const SOFT_RISKS = "Jāpārbauda turbīna un EGR vārsts.\n\nSCR/AdBlue sistēma var radīt kļūdas.";

describe("risku kontrolsaraksts: Passat paraugs (DFHA, DSG, 166 303 km)", () => {
  const items = buildTechRiskChecklistForOrder(PASSAT_CHECKLIST_ARGS);
  const ids = items.map((i) => i.id);

  it("no datiem izveido visus piecus obligātos punktus", () => {
    expect(ids).toEqual(["timing_drive", "secondary_drive", "dual_mass_flywheel", "long_oil_intervals", "diesel_dpf_egr"]);
  });

  it("promptā ir skaitļi un neapstiprinātās otrās siksnas piesardzība", () => {
    const block = techRiskChecklistPromptBlock(items);
    expect(block).toMatch(/zobsiksna/);
    expect(block).toMatch(/eļļas sūkņa piedziņas zobsiksna/);
    expect(block).toMatch(/NEAPSTIPRINĀTA/);
    expect(block).toMatch(/166 303 km/);
    expect(block).toMatch(/līdz 34 348 km/);
    expect(block).toMatch(/Tas nenozīmē, ka eļļas maiņa nav veikta/);
    expect(block).not.toMatch(/€|\bEUR\b|\bkaite\b|eksper/i);
  });

  it("maigs teksts: lints dod visus brīdinājumus, un tikai brīdinājumus (nebloķē)", () => {
    const issues = lintTechRiskChecklist(SOFT_RISKS, items);
    expect(issues.map((i) => i.id)).toEqual(["timing_drive", "secondary_drive", "dual_mass_flywheel", "long_oil_intervals", "diesel_dpf_egr"]);
    const lint = lintTechnicalRiskText({ text: SOFT_RISKS, checklist: items });
    expect(lint.warnings.filter((w) => w.id === "L20")).toHaveLength(5);
    expect(lint.errors.filter((e) => e.id === "L20")).toHaveLength(0);
  });

  it("pilns teksts: brīdinājumu nav", () => {
    const full = [
      "Dzinējam ir gāzu sadales zobsiksna, tās maiņa un ūdens sūkņa stāvoklis jāpārbauda pēc servisa ierakstiem.",
      "Iespējams, dzinējam ir arī eļļas sūkņa piedziņas zobsiksna, kas darbojas eļļā; to vērts pārbaudīt.",
      "Ar 166 303 km un DSG kārbu jāpārbauda divmasu spararats un sajūgs.",
      "Intervāli starp eļļas maiņām bijuši līdz 34 348 km, kas ir garš intervāls un paātrina nodilumu. Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā.",
      "Dīzelim ar šādu nobraukumu jāpārbauda DPF un EGR.",
    ].join("\n\n");
    expect(lintTechRiskChecklist(full, items)).toEqual([]);
  });

  it("garie intervāli bez skaitļiem neskaitās", () => {
    const vague = "Eļļas maiņas intervāli bijuši gari.";
    expect(lintTechRiskChecklist(vague, items).map((i) => i.id)).toContain("long_oil_intervals");
  });

  it("KB: DFHA dod zobsiksnu un neapstiprināto otro siksnu", () => {
    const kb = findProvinKbEntry("DFHA");
    expect(lookupTimingDrive("DFHA")).toBeNull();
    expect(resolveChecklistDrive(null, kb)).toBe("belt");
    expect(resolveChecklistSecondary(kb)).toMatchObject({ confirmed: false });
  });

  it("kopā ar DPF likumu: ārvalsts apskate pievieno DPF diagnostiku, kontrolsaraksts to neatceļ", () => {
    const form: DpfLawForm = {
      fuelType: "Dīzeļdegviela",
      firstRegistration: "28.09.2020",
      prevInspectionBlock: {
        inspectionType: "Atļauja piedalīties ceļu satiksmē bez kontroles veikšanas, ja derīga ārvalstī izsniegtā atļauja piedalīties ceļu satiksmē",
        inspectionDateText: "15.10.2026",
      },
    };
    expect(dpfForeignInspectionLaw(form).status).toBe("applies");
    const out = ensureDpfForeignInspectionRisk(SOFT_RISKS, form);
    expect(out).toContain("Pirms iegādes jāveic sodrēju filtra (DPF) diagnostika");
    expect(lintTechRiskChecklist(out, items).map((i) => i.id)).not.toContain("diesel_dpf_egr");
  });
});

describe("risku kontrolsaraksts: nosacījumi", () => {
  const base: TechRiskChecklistInput = { engineCode: "X", timingDrive: null, gearbox: "automatic", diesel: false, latestKm: 90_000, oilIntervals: [] };
  const idsOf = (i: TechRiskChecklistInput) => buildTechRiskChecklist(i).map((x) => x.id);

  it("(a) siksna/ķēde: tikai ja piedziņa zināma; ķēde meklē ķēdi", () => {
    expect(idsOf(base)).toEqual([]);
    expect(idsOf({ ...base, timingDrive: "chain" })).toEqual(["timing_drive"]);
    const chain = buildTechRiskChecklist({ ...base, timingDrive: "chain" })[0]!;
    expect(chain.detect("Sadales ķēde var stiepties.")).toBe(true);
    expect(chain.detect("Sadales zobsiksna jāmaina.")).toBe(false);
    expect(idsOf({ ...base, timingDrive: "belt", secondaryDrive: { label: "otrā ķēde", confirmed: true } })).toEqual(["timing_drive", "secondary_drive"]);
  });

  it("(b) divmasu spararats: manuālā vai DSG, >= 120 000 km; automāts un zem sliekšņa - nē", () => {
    expect(idsOf({ ...base, gearbox: "manual", latestKm: 120_000 })).toEqual(["dual_mass_flywheel"]);
    expect(idsOf({ ...base, gearbox: "dct", latestKm: 119_999 })).toEqual([]);
    expect(idsOf({ ...base, gearbox: "torque_converter", latestKm: 200_000 })).toEqual([]);
    expect(idsOf({ ...base, gearbox: "unknown", latestKm: 200_000 })).toEqual([]);
  });

  it("(c) garie eļļas intervāli: >= 25 000 km vai >= 24 mēn.", () => {
    expect(idsOf({ ...base, oilIntervals: [{ km: 24_999, months: 23 }] })).toEqual([]);
    expect(idsOf({ ...base, oilIntervals: [{ km: 25_000, months: 12 }] })).toEqual(["long_oil_intervals"]);
    expect(idsOf({ ...base, oilIntervals: [{ km: 12_000, months: 24 }] })).toEqual(["long_oil_intervals"]);
    const item = buildTechRiskChecklist({ ...base, oilIntervals: [{ km: 12_000, months: 26 }] })[0]!;
    expect(item.promptLv).toMatch(/līdz 26 mēn\./);
    expect(item.detect("Eļļas maiņas intervāls bijis 26 mēn.")).toBe(true);
  });

  it("(d) dīzelis >= 150 000 km: vajag gan DPF, gan EGR", () => {
    expect(idsOf({ ...base, diesel: true, latestKm: 149_999 })).toEqual([]);
    expect(idsOf({ ...base, diesel: false, latestKm: 200_000 })).toEqual([]);
    expect(idsOf({ ...base, diesel: null, latestKm: 200_000 })).toEqual([]);
    const item = buildTechRiskChecklist({ ...base, diesel: true, latestKm: 150_000 })[0]!;
    expect(item.detect("DPF var aizsērēt.")).toBe(false);
    expect(item.detect("DPF var aizsērēt, EGR vārsts nosēžas.")).toBe(true);
  });

  it("km skaitļu atpazīšana", () => {
    expect(kmFiguresIn("intervāls 30 000 km un 34348 km, līdz 30 tūkst. km")).toEqual([30000, 34348, 30000]);
  });
});
