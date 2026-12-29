/**
 * 29.12.2026 (Nils: riski «pārāk maigi»; «nekad ‘nav zināms’ tikai tāpēc, ka koda nav bāzē»).
 * Pamatojuma sargs: sadaļa paliek ar pamatu (a) KB, (b) kontrolsaraksts, (c) dati, (d) identificēts agregāts;
 * izmet tikai pretrunīgo, dublikātus, nepamatoto - ar iemeslu karogos.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { CanonicalGearbox } from "@/lib/gearbox-kind-guard";
import type { TechnicalRiskCodeKnownIssue } from "@/lib/admin-ai-technical-risk-map-types";
import {
  gearboxTermLv,
  groundingDropFlags,
  groundRiskSections,
  isObligatoryRiskHeading,
  type RiskGroundSignals,
} from "@/lib/tech-risk-grounding";
import { splitRiskSections, postprocessTechnicalRiskText, RECALLS_ONLY_WHEN_VEHICLE_SPECIFIC } from "@/lib/tech-risk-text-postprocess";
import {
  formatPowertrainKnowledgeForPrompt,
  kbComponentsOf,
  lookupPowertrainKnowledge,
  POWERTRAIN_LOOKUP_ORDER,
} from "@/lib/powertrain-knowledge-lookup";
import { GROUND_OIL_KM } from "@/lib/tech-risk-ground-signals";
import { AI_RISK_LANGUAGE_ETALON_RULES, AI_TECH_RISK_V2_QA_SYSTEM, AI_TECH_RISK_V2_TEXT_SYSTEM, AI_TECH_RISK_V2_MAP_SYSTEM } from "@/lib/admin-ai-tech-risk-v2-prompts";
import { AI_MILEAGE_BAND_RISK_RULES, AI_TECHNICAL_RISKS_FLAGSHIP_RULES } from "@/lib/source-summary-comment-format";
import { readFileSync } from "node:fs";
import path from "node:path";

const gb = (kind: CanonicalGearbox["kind"], labelLv: string): CanonicalGearbox => ({
  kind,
  family: kind === "manual" ? "manual" : kind === "unknown" ? "unknown" : "automatic",
  labelLv,
  evidence: [],
  conflict: false,
});

const headings = (t: string) => splitRiskSections(t).map((s) => s.heading).filter(Boolean);
const sec = (h: string, body = `${h} šajā vecumā un nobraukumā var būt sagaidāms nolietojums, kas var novest pie dārga remonta.`) => `${h}\n${body}`;
const join = (...xs: string[]) => xs.join("\n\n");

/** Viena pamatota «enkura» sadaļa, lai sargs strādātu pilnā režīmā. */
const ANCHOR = sec("Turbokompresors");
const BASE: RiskGroundSignals = { fuel: "diesel", engineIdentified: true, gearbox: gb("unknown", "nav zināma") };

describe("29.12 pamatojuma sargs: tabula (paliek ar pamatu, pretrunīgais ārā ar iemeslu)", () => {
  const cases: Array<{ name: string; heading: string; signals: RiskGroundSignals; keep: boolean; reason?: RegExp }> = [
    { name: "(a) KB fakts šai ģimenei", heading: "Ūdens sūknis", signals: { ...BASE, engineIdentified: false, kbComponents: ["ūdens sūknis (pārslēdzamais)"] }, keep: true },
    { name: "(b) kontrolsaraksts: zobsiksna", heading: "Zobsiksna un ūdens sūknis", signals: { ...BASE, timingDrive: "belt" }, keep: true },
    { name: "(b) kontrolsaraksts: otrā siksna", heading: "Eļļas sūkņa piedziņas zobsiksna", signals: { ...BASE, timingDrive: "belt", secondaryDrive: true }, keep: true },
    { name: "(b) kontrolsaraksts: divmasu spararats manuālajai", heading: "Divmasu spararats un sajūgs", signals: { ...BASE, gearbox: gb("manual", "manuālā") }, keep: true },
    { name: "(b) kontrolsaraksts: DPF dīzelim", heading: "Daļiņu filtrs (DPF)", signals: BASE, keep: true },
    { name: "(b) kontrolsaraksts: garie eļļas intervāli", heading: "Eļļas maiņas intervāli", signals: { ...BASE, engineIdentified: false, longOilIntervals: true }, keep: true },
    { name: "(c) dati: rūsa reģionā", heading: "Rūsa", signals: { ...BASE, rustExposure: true }, keep: true },
    { name: "(c) dati: mezgls minēts avotos", heading: "Panorāmas jumta drenāža", signals: { ...BASE, dataText: "Aprīkojums: panorāmas jumts" }, keep: true },
    { name: "(d) identificēts agregāts: kārba", heading: "DSG DQ381 mehatronika", signals: { ...BASE, gearbox: gb("dct", "divsajūgu"), gearboxCode: "DQ381" }, keep: true },
    { name: "(d) identificēts agregāts: pilnpiedziņa", heading: "Haldex pilnpiedziņas sajūgs", signals: { ...BASE, awd: true }, keep: true },
    { name: "(d) identificēts dzinējs bez koda", heading: "Iesmidzinātāji", signals: BASE, keep: true },
    { name: "pretruna: ķēde dzinējam ar siksnu", heading: "Sadales ķēde", signals: { ...BASE, timingDrive: "belt" }, keep: false, reason: /zobsiksna/ },
    { name: "pretruna: DPF benzīnam", heading: "Daļiņu filtrs (DPF)", signals: { ...BASE, fuel: "petrol" }, keep: false, reason: /benzīna/ },
    { name: "pretruna: sajūgs hidrotransformatora automātam bez pamata", heading: "Divmasu spararats un sajūgs", signals: { ...BASE, gearbox: gb("torque_converter", "hidrotransformatora automāts") }, keep: false, reason: /hidrotransformatora/ },
    { name: "pretruna: DSG manuālajai kārbai", heading: "DSG mehatronika", signals: { ...BASE, gearbox: gb("manual", "manuālā") }, keep: false, reason: /kārbas tipam/ },
    { name: "pretruna: pilnpiedziņa vienas ass auto", heading: "Haldex sajūgs", signals: { ...BASE, awd: false }, keep: false, reason: /vienas ass/ },
    { name: "pretruna: plēve bez datiem", heading: "Aizsargplēve", signals: BASE, keep: false, reason: /aplīmējums/ },
    { name: "nav pamata: lūka bez datiem", heading: "Panorāmas lūkas drenāža", signals: BASE, keep: false, reason: /nav pamata/ },
  ];
  for (const c of cases) {
    it(c.name, () => {
      const r = groundRiskSections(join(ANCHOR, sec(c.heading)), { signals: c.signals });
      expect(headings(r.text).includes(c.heading)).toBe(c.keep);
      if (!c.keep) {
        const d = r.dropped.find((x) => x.heading === c.heading);
        expect(d?.reason).toMatch(c.reason!);
        expect(groundingDropFlags(r.dropped).join("\n")).toContain(`«${c.heading}»`);
      }
    });
  }

  it("dīlera ieraksts ir stiprāks par pretrunu (sajūgs mainīts dīlerī)", () => {
    const r = groundRiskSections(join(ANCHOR, sec("Divmasu spararats un sajūgs")), {
      signals: { ...BASE, gearbox: gb("torque_converter", "automāts") },
      dealerComponents: new Set(["dual_mass_flywheel"]),
    });
    expect(headings(r.text)).toContain("Divmasu spararats un sajūgs");
  });

  it("dublikāts: tas pats mezgls otrreiz ārā ar iemeslu", () => {
    const r = groundRiskSections(join(ANCHOR, sec("Divmasu spararats"), sec("Spararats un sajūgs")), { signals: { ...BASE, gearbox: gb("manual", "manuālā") } });
    expect(headings(r.text)).toEqual(["Turbokompresors", "Divmasu spararats"]);
    expect(r.dropped[0]?.reason).toMatch(/dublikāts/);
  });

  it("apgalvota pārbaude un dīlera ieraksts bez dīlera datiem - teikums ārā, sadaļa paliek", () => {
    const text = join(
      ANCHOR,
      sec("Divmasu spararats", "Šajā nobraukumā var būt sagaidāms spararata nolietojums. Pēc dīlera datiem spararats jau mainīts. Pārbaudījām atsauksmes, tās neliecina par risku."),
    );
    const r = groundRiskSections(text, { signals: { ...BASE, gearbox: gb("manual", "manuālā"), hasDealerData: false } });
    expect(r.text).toContain("var būt sagaidāms spararata nolietojums");
    expect(r.text).not.toMatch(/Pēc dīlera datiem|Pārbaudījām/);
    expect(r.dropped.filter((d) => /teikums izmests/.test(d.reason))).toHaveLength(2);
  });

  it("vāja koda kaite nenoņem kontrolsaraksta sadaļu (spararats manuālajai kārbai)", () => {
    const weak: TechnicalRiskCodeKnownIssue[] = [
      { code: "X1", component_lv: "divmasu spararats", issue: "nolietojums", typical_km_range: null, confidence: "medium", sources: [{ type: "forum", ref: "f", accessed: "2026-12-29" }] },
    ];
    const r = groundRiskSections(join(ANCHOR, sec("Divmasu spararats")), { codeKnownIssues: weak, signals: { ...BASE, gearbox: gb("manual", "manuālā") } });
    expect(headings(r.text)).toContain("Divmasu spararats");
    expect(r.text).toContain("var būt sagaidāms nolietojums");
  });

  it("bez signāliem - 17.12 kārtība nemainās (ģenērisks spararats bez pamata ārā)", () => {
    const ki: TechnicalRiskCodeKnownIssue[] = [
      { code: "X1", component_lv: "turbokompresors", issue: "ass brīvkustība", typical_km_range: null, confidence: "high", sources: [{ type: "tsb", ref: "t", accessed: "2026-12-29" }] },
    ];
    const r = groundRiskSections(join(ANCHOR, sec("Divmasu spararats un sajūgs")), { codeKnownIssues: ki });
    expect(headings(r.text)).toEqual(["Turbokompresors"]);
  });

  it("ja neviena sadaļa nav pamatota - nepamatotās netiek izmestas (izmet tikai pretrunas)", () => {
    const r = groundRiskSections(join(sec("Panorāmas lūkas drenāža"), sec("Sadales ķēde")), { signals: { timingDrive: "belt" } });
    expect(headings(r.text)).toEqual(["Panorāmas lūkas drenāža"]);
    expect(r.dropped.map((d) => d.heading)).toEqual(["Sadales ķēde"]);
  });

  it("obligātā sadaļa ir aizsargāta pret noraidītas koda kaites sargu", () => {
    const signals: RiskGroundSignals = { ...BASE, gearbox: gb("manual", "manuālā") };
    expect(isObligatoryRiskHeading("Divmasu spararats un sajūgs", signals)).toBe(true);
    expect(isObligatoryRiskHeading("Panorāmas lūkas drenāža", signals)).toBe(false);
    const rejected: TechnicalRiskCodeKnownIssue[] = [
      { code: "X1", component_lv: "divmasu spararats", issue: "nav šī koda", typical_km_range: null, confidence: "low", sources: [], verification: "rejected" },
    ];
    const text = join(ANCHOR, sec("Divmasu spararats un sajūgs"));
    expect(headings(postprocessTechnicalRiskText(text, { codeKnownIssues: rejected }))).not.toContain("Divmasu spararats un sajūgs");
    expect(
      headings(postprocessTechnicalRiskText(text, { codeKnownIssues: rejected, protectHeading: (h) => isObligatoryRiskHeading(h, signals) })),
    ).toContain("Divmasu spararats un sajūgs");
  });
});

describe("DFHA paraugs (DQ381, pilnpiedziņa, 166 303 km, ārvalsts apskate)", () => {
  const knowledge = lookupPowertrainKnowledge({ engineCode: "DFHA", gearboxCode: "DQ381" });
  const oilKm = [31_508, 65_856, 97_227, 127_439, 159_126];
  const intervals = oilKm.slice(1).map((km, i) => km - oilKm[i]!);
  const signals: RiskGroundSignals = {
    fuel: "diesel",
    gearbox: gb("dct", "divsajūgu (DQ381)"),
    gearboxCode: "DQ381",
    timingDrive: "belt",
    secondaryDrive: Boolean(knowledge.engineKb?.entry.raw.timing_secondary),
    awd: true,
    engineIdentified: true,
    kbComponents: kbComponentsOf(knowledge),
    latestKm: 166_303,
    oilIntervalData: true,
    longOilIntervals: Math.max(...intervals) >= GROUND_OIL_KM,
    dpfForeignInspection: true,
    hasDealerData: true,
  };
  const TEXT = join(
    sec("Zobsiksna, spriegotājs un ūdens sūknis", "DFHA dzinējam ir zobsiksna. Pie 166 000 km var būt sagaidāms siksnas un spriegotāja nolietojums."),
    sec("Eļļas sūkņa piedziņas zobsiksna", "Otrā zobsiksna darbojas eļļā, un garie eļļas intervāli var paātrināt tās nolietojumu."),
    sec("Divmasu spararats un sajūgs", "Pie 166 000 km var būt sagaidāms spararata nolietojums."),
    sec("Eļļas maiņas intervāli", "Intervāli starp eļļas maiņām bija ap 31 000-34 000 km, kas var paātrināt turbīnas un otrās siksnas nolietojumu."),
    sec("Daļiņu filtrs (DPF) un EGR", "Pēdējā apskate ir ārvalstī, Latvijā daļiņu mērījuma nav, tāpēc filtra stāvoklis nav zināms."),
    sec("DSG DQ381 ātrumkārba", "Mitrā divsajūgu ātrumkārba ir jutīga pret eļļas maiņas regularitāti."),
    sec("Haldex pilnpiedziņas sajūgs", "Haldex sajūga eļļa un sūknis var nolietoties."),
    sec("Sadales ķēde", "Ķēde var izstiepties."),
    sec("Panorāmas lūkas drenāža", "Drenāža var aizsērēt."),
  );

  it("zināšanu bāze atrasta pēc precīza aliasa (DFHA -> EA288), otrā siksna zināma", () => {
    expect(knowledge.engineKb?.entry.code).toBe("EA288");
    expect(knowledge.engineKb?.match).toBe("alias");
    expect(signals.secondaryDrive).toBe(true);
    expect(signals.longOilIntervals).toBe(true);
    expect(formatPowertrainKnowledgeForPrompt(knowledge, {})).toBe("");
  });

  it("spararats, abas siksnas, eļļas intervāli, DPF, kārba un pilnpiedziņa paliek; ķēde un lūka ārā ar iemeslu", () => {
    const r = groundRiskSections(TEXT, { signals });
    expect(headings(r.text)).toEqual([
      "Zobsiksna, spriegotājs un ūdens sūknis",
      "Eļļas sūkņa piedziņas zobsiksna",
      "Divmasu spararats un sajūgs",
      "Eļļas maiņas intervāli",
      "Daļiņu filtrs (DPF) un EGR",
      "DSG DQ381 ātrumkārba",
      "Haldex pilnpiedziņas sajūgs",
    ]);
    expect(r.dropped.map((d) => d.heading)).toEqual(["Sadales ķēde", "Panorāmas lūkas drenāža"]);
    expect(groundingDropFlags(r.dropped)).toHaveLength(2);
  });
});

describe("paraugs bez dzinēja koda (2.0 dīzelis 110 kW, manuālā, 2014)", () => {
  const input = { makeModel: "TESTA MARKA X", fuel: "diesel" as const, displacementCm3: 1968, powerKw: 110, year: 2014 };

  it("kods nav nevienā bāzē - promptā ir IDENTIFIKĀCIJAS LAPA ar uzdevumu nosaukt ticamāko dzinēju", () => {
    const k = lookupPowertrainKnowledge(input);
    expect(k.engineKb).toBeNull();
    const block = formatPowertrainKnowledgeForPrompt(k, {
      makeModel: "TESTA MARKA X",
      year: 2014,
      displacementCm3: 1968,
      powerKw: 110,
      fuelLv: "dīzelis",
      gearboxLabel: "manuālā",
      latestKm: 210_000,
    });
    expect(block).toContain("IDENTIFIKĀCIJAS LAPA");
    expect(block).toMatch(/1968 cm³/);
    expect(block).toMatch(/110 kW/);
    expect(block).toMatch(/manuālā/);
    expect(block).toMatch(/210 000 km/);
    expect(block).toMatch(/ticamāko dzinēju/);
    expect(block).toMatch(/NEIZLAID/);
  });

  it("risku sadaļa nav tukša: dzinēja un kārbas riski paliek pēc identificēta agregāta", () => {
    const signals: RiskGroundSignals = { fuel: "diesel", engineIdentified: true, gearbox: gb("manual", "manuālā"), latestKm: 210_000 };
    const text = join(sec("Turbokompresors"), sec("Iesmidzinātāji"), sec("Divmasu spararats un sajūgs"), sec("DPF un EGR vārsts"));
    const r = groundRiskSections(text, { signals });
    expect(headings(r.text)).toHaveLength(4);
    expect(r.dropped).toEqual([]);
  });

  it("tā pati marka no KB ģimenes: tilpums + jauda + gadi -> EA288 «atrasts pēc tilpuma / jaudas / gadiem»", () => {
    const k = lookupPowertrainKnowledge({ ...input, makeModel: "VOLKSWAGEN", year: 2017 });
    expect(k.engineKb?.entry.code).toBe("EA288");
    expect(k.engineKb?.match).toBe("proxy");
    const block = formatPowertrainKnowledgeForPrompt(k, { makeModel: "VOLKSWAGEN" });
    expect(block).toMatch(/ATRASTS PĒC TILPUMA \/ JAUDAS \/ GADIEM/);
    expect(block).toContain("IDENTIFIKĀCIJAS LAPA");
  });

  it("meklēšanas secība ir viena un skaidra", () => {
    expect(POWERTRAIN_LOOKUP_ORDER[0]).toBe("kb_code");
    expect(POWERTRAIN_LOOKUP_ORDER).toContain("family_timing_table");
    expect(POWERTRAIN_LOOKUP_ORDER).toContain("family_unit_facts");
    expect(POWERTRAIN_LOOKUP_ORDER.at(-1)).toBe("aggregate_packs");
  });
});

describe("ražotāja atsaukumi tikai ar attiecināmību šim auto", () => {
  const text = join(ANCHOR, "Ražotāja atsaukumi\nŠim modelim ir bijuši atsaukumi par EGR dzesētāju.");
  const officialModelLevel = [{ id_or_title: "EGR dzesētājs", source: "https://www.nhtsa.gov/recalls?x=1", status_known: false }];

  it("konstants ieslēgts", () => {
    expect(RECALLS_ONLY_WHEN_VEHICLE_SPECIFIC).toBe(true);
  });
  it("modeļa līmeņa atsaukums ar oficiālu URL - sadaļas nav", () => {
    const out = postprocessTechnicalRiskText(text, { recalls: officialModelLevel, recallEvidence: { sourceText: "", dealerCampaign: false } });
    expect(out).not.toMatch(/atsaukum/i);
  });
  it("modeļa līmeņa avota rinda - sadaļas nav", () => {
    const out = postprocessTechnicalRiskText(text, {
      recalls: officialModelLevel,
      recallEvidence: { sourceText: "ES Safety Gate: 1 modeļa līmeņa brīdinājums - recall par EGR", dealerCampaign: false },
    });
    expect(out).not.toMatch(/atsaukum/i);
  });
  it("dīlera kampaņa vai avota ieraksts šim VIN - sadaļa paliek", () => {
    expect(postprocessTechnicalRiskText(text, { recalls: officialModelLevel, recallEvidence: { sourceText: "", dealerCampaign: true } })).toMatch(/Ražotāja atsaukumi/);
    expect(
      postprocessTechnicalRiskText(text, { recalls: officialModelLevel, recallEvidence: { sourceText: "Ražotāja atsaukumi pēc VIN: 1 kampaņa (EGR dzesētājs)", dealerCampaign: false } }),
    ).toMatch(/Ražotāja atsaukumi/);
  });
});

describe("prompti: pretrunas izņemtas, valodas etalons ir", () => {
  const legacy = readFileSync(path.join(process.cwd(), "lib/admin-ai-technical-risks.ts"), "utf8");

  it("aizliegtās frāzes vairs nav", () => {
    for (const p of [AI_TECH_RISK_V2_TEXT_SYSTEM, AI_MILEAGE_BAND_RISK_RULES, AI_TECHNICAL_RISKS_FLAGSHIP_RULES, legacy]) {
      expect(p).not.toMatch(/outlook \(mandatory/);
      expect(p).not.toMatch(/Sadaļu izlaiž|sadaļu izlaiž/);
      expect(p).not.toMatch(/max 2\.|maksimāli 1[-–]2/);
    }
    expect(AI_TECH_RISK_V2_TEXT_SYSTEM).not.toMatch(/Ģenērisku nodiluma mezglu \(spararats, sajūgs/);
    expect(AI_TECH_RISK_V2_TEXT_SYSTEM).not.toMatch(/KBA un NHTSA meklēšanā šim VIN kampaņa nav atrasta/);
  });

  it("jaunie noteikumi ir promptos", () => {
    expect(AI_TECH_RISK_V2_TEXT_SYSTEM).toContain(AI_RISK_LANGUAGE_ETALON_RULES);
    expect(legacy).toContain("${AI_RISK_LANGUAGE_ETALON_RULES}");
    expect(AI_RISK_LANGUAGE_ETALON_RULES).toMatch(/var būt sagaidāms/);
    expect(AI_RISK_LANGUAGE_ETALON_RULES).toMatch(/ātrumkārba/);
    expect(AI_RISK_LANGUAGE_ETALON_RULES).toMatch(/semikol/);
    expect(AI_TECH_RISK_V2_TEXT_SYSTEM).toMatch(/sadaļu neizlaid/);
    expect(AI_TECH_RISK_V2_TEXT_SYSTEM).toMatch(/divmasu spararats un sajūgs manuālajai/);
    expect(AI_TECH_RISK_V2_MAP_SYSTEM).toMatch(/KODS NAV ZINĀŠANU BĀZĒ/);
    expect(AI_TECH_RISK_V2_QA_SYSTEM).toMatch(/NEizmet tikai tāpēc, ka tā nav kartē/);
  });

  it("«pārnesumkārba» -> «ātrumkārba» risku tekstā", () => {
    expect(gearboxTermLv("Pārnesumkārba un pārnesumkārbas eļļa; pārnesumkārbu")).toBe("Ātrumkārba un ātrumkārbas eļļa; ātrumkārbu");
    expect(AI_TECH_RISK_V2_TEXT_SYSTEM.replace(AI_RISK_LANGUAGE_ETALON_RULES, "")).not.toMatch(/pārnesumkārb/i);
  });
});

describe("pilnā pēcapstrāde (applyTechRiskFinalGuards): DFHA paraugs", () => {
  it("visi sargi kopā patur kontrolsaraksta sadaļas, izmet pretrunu un vispārīgo atsaukumu, karogi ar iemesliem", async () => {
    const { applyTechRiskFinalGuards } = await import("@/lib/admin-ai-technical-risks");
    const knowledge = lookupPowertrainKnowledge({ engineCode: "DFHA" });
    const gearbox = gb("dct", "divsajūgu (DQ381)");
    const signals: RiskGroundSignals = {
      fuel: "diesel",
      gearbox,
      gearboxCode: "DQ381",
      timingDrive: "belt",
      secondaryDrive: true,
      awd: true,
      engineIdentified: true,
      kbComponents: kbComponentsOf(knowledge),
      latestKm: 166_303,
      oilIntervalData: true,
      longOilIntervals: true,
      dpfForeignInspection: true,
      hasDealerData: true,
    };
    const text = join(
      sec("Zobsiksna un ūdens sūknis", "DFHA dzinējam ir zobsiksna. Pie 166 000 km var būt sagaidāms siksnas un spriegotāja nolietojums."),
      sec("Divmasu spararats un sajūgs", "Pie 166 000 km var būt sagaidāms spararata nolietojums. Ātrumkārbas eļļa pēc dīlera ierakstiem mainīta vienu reizi."),
      sec("Eļļas maiņas intervāli", "Intervāli starp eļļas maiņām bija ap 31 000-34 000 km, kas var paātrināt otrās siksnas nolietojumu."),
      sec("Daļiņu filtrs (DPF) un EGR", "Latvijā daļiņu mērījuma nav, tāpēc filtra stāvoklis nav zināms un var būt sagaidāms tā aizsērējums."),
      sec("Sadales ķēde", "Ķēde var izstiepties."),
      "Ražotāja atsaukumi\nŠim modelim ir bijuši atsaukumi.",
    );
    const map = {
      identification: {
        engine: { value: "DFHA", confidence: "A" as const, evidence: "", candidates: [] },
        gearbox: { value: "DQ381", confidence: "A" as const, evidence: "", candidates: [] },
        platform: { value: "", confidence: "C" as const, evidence: "", candidates: [] },
      },
      risks: [],
      code_known_issues: [],
      damage_interpretation: [],
      recalls: [{ id_or_title: "atsaukums", source: "https://www.nhtsa.gov/x", status_known: false }],
      strengths: [],
      unknowns: [],
    };
    const r = applyTechRiskFinalGuards(
      { text, technicalRiskMap: map as never, operatorFlags: [] },
      gearbox,
      "CSDD: …",
      false,
      { timing: null, engineCode: "DFHA" },
      { rows: [] },
      signals,
    );
    const h = headings(r.text);
    expect(h).toEqual(["Zobsiksna un ūdens sūknis", "Divmasu spararats un sajūgs", "Eļļas maiņas intervāli", "Daļiņu filtrs (DPF) un EGR"]);
    expect(r.text).not.toMatch(/atsaukum/i);
    expect((r.operatorFlags ?? []).join("\n")).toMatch(/«Sadales ķēde» - izmesta: pretrunā sadales piedziņai/);
  });
});
