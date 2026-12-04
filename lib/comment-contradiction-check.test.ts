import { describe, expect, it } from "vitest";
import { createDefaultSourceBlocks } from "@/lib/admin-source-blocks";
import { buildCanonicalFacts } from "@/lib/canonical-facts-sheet";
import {
  checkCommentContradictions,
  extractCanonicalFactsFromPrompt,
  extractComputedDistanceKms,
  extractOdometerReadingKms,
  mergeFactCheckFlags,
} from "@/lib/comment-contradiction-check";
import { emptyCsddFields } from "@/lib/admin-source-blocks";

function rollbackFacts() {
  const blocks = createDefaultSourceBlocks();
  blocks.csdd = {
    ...blocks.csdd,
    makeModel: "VW Passat",
    firstRegistration: "01.03.2015",
    previousRegistrationCountry: "Vācija",
    ownerCountLatvia: "4",
    mileageHistory: [
      { date: "01.01.2019", odometer: "210000", country: "Vācija" },
      { date: "01.08.2019", odometer: "120000", country: "Latvija" },
    ],
  };
  blocks.carvertical = {
    ...blocks.carvertical,
    comments: "Mileage discrepancy flagged in CarVertical odometer journal.",
  };
  return buildCanonicalFacts({ sourceBlocks: blocks, notes: "serviss 12.05.2018" });
}

describe("comment contradiction check", () => {
  it("flags omitted rollback in mileage-related comments and minimising words on a large drop", () => {
    const facts = rollbackFacts();
    const omitted = checkCommentContradictions({
      text: "Nobraukuma līkne izskatās lineāra un ticama.",
      field: "mileage",
      facts,
    });
    expect(omitted.some((f) => f.kind === "rollback_omitted" && f.level === "E")).toBe(true);

    const minimised = checkCommentContradictions({
      text: "Odometra žurnālā ir nelielas nobīdes pret citiem avotiem.",
      field: "carvertical",
      facts,
    });
    expect(minimised.some((f) => f.kind === "rollback_minimised")).toBe(true);
  });

  it("flags owner-count vs change-count mismatches and DE vs LV first registration", () => {
    const facts = rollbackFacts();
    expect(facts.owners.totalCount).toBe(4);
    expect(facts.owners.changeCount).toBe(3);
    const owners = checkCommentContradictions({
      text: "Latvijā fiksēti 4 īpašnieki un 4 īpašnieku maiņas. Pirmā reģistrācija: Latvija.",
      field: "source",
      facts,
    });
    expect(owners.some((f) => f.kind === "owner_changes")).toBe(true);
    expect(owners.some((f) => f.kind === "first_reg_country")).toBe(true);

    // 21.11: „Pirmā reģistrācija Latvijā” importētam auto ir patiess fakts, ne pretruna.
    const lvLabel = checkCommentContradictions({
      text: "Pirmā reģistrācija Latvijā 2021. gadā, pirms tam auto bija Vācijā.",
      field: "csdd",
      facts,
    });
    expect(lvLabel.some((f) => f.kind === "first_reg_country")).toBe(false);

    const lvOrigin = buildCanonicalFacts({
      sourceBlocks: {
        ...createDefaultSourceBlocks(),
        csdd: {
          ...createDefaultSourceBlocks().csdd,
          firstRegistration: "10.03.2018",
          previousRegistrationCountry: "",
          ownerCountLatvia: "2",
        },
      },
    });
    const deClaim = checkCommentContradictions({
      text: "Pirmā reģistrācija Vācijā 2018. gadā.",
      field: "csdd",
      facts: lvOrigin,
    });
    expect(deClaim.some((f) => f.kind === "first_reg_country")).toBe(true);
  });

  it("flags leak phrases, unsourced atsavināšanai and invented dates", () => {
    const facts = rollbackFacts();
    const leaks = checkCommentContradictions({
      text: "Pēc operatora norādes šajā auditā auto gatavota atsavināšanai 03.11.2021. Skat. 1. Tehnisko risku analīzē jau.",
      field: "summary",
      facts,
    });
    expect(leaks.some((f) => f.kind === "leak_phrase")).toBe(true);
    expect(leaks.some((f) => f.kind === "atsavinasanai")).toBe(true);
    expect(leaks.some((f) => f.kind === "unsourced_date" && f.message.includes("03.11.2021"))).toBe(true);
  });

  it("does not flag a date that is in source notes", () => {
    const facts = rollbackFacts();
    const ok = checkCommentContradictions({
      text: "Serviss fiksēts 12.05.2018. Odometra kritums pret 210000 km ir jāmin.",
      field: "mileage",
      facts,
    });
    expect(ok.some((f) => f.kind === "unsourced_date")).toBe(false);
  });

  it("parses KANONISKIE FAKTI from a user prompt for post-generation check", () => {
    const facts = rollbackFacts();
    const parsed = extractCanonicalFactsFromPrompt(`cits teksts\n${facts.sheet}\n`);
    expect(parsed).not.toBeNull();
    expect(parsed?.owners.totalCount).toBe(facts.owners.totalCount);
    expect(parsed?.owners.changeCount).toBe(facts.owners.changeCount);
    expect(parsed?.rollbacks.length).toBeGreaterThan(0);
  });

  it("does not treat interval / range / pēc / vairāk nekā km as odometer readings", () => {
    const facts = rollbackFacts();
    expect(facts.latestKm).toBeGreaterThan(100000);
    const sentences = [
      "intervals līdz 30 000 km",
      "intervali no 26 500 līdz 31 425 km",
      "apkope veikta pēc 31 443 km",
      "veikti vairāk nekā 71 000 km",
    ];
    for (const sentence of sentences) {
      expect(extractOdometerReadingKms(sentence)).toEqual([]);
      const flags = checkCommentContradictions({
        text: sentence,
        field: "mileage",
        facts,
      });
      expect(flags.filter((f) => f.id === "km_mismatch")).toEqual([]);
    }
  });

  it("still compares pie / nobraukums / dated km against the latest page reading", () => {
    const facts = rollbackFacts();
    expect(extractOdometerReadingKms("Serviss pie 146 068 km.")).toEqual([146068]);
    expect(extractOdometerReadingKms("Aktuālais nobraukums 80 000 km.")).toEqual([80000]);
    expect(extractOdometerReadingKms("01.06.2024 80 000 km CSDD.")).toEqual([80000]);
    const far = checkCommentContradictions({
      text: "Aktuālais nobraukums 80 000 km.",
      field: "summary",
      facts,
    });
    expect(far.some((f) => f.id === "km_mismatch")).toBe(true);
    const close = checkCommentContradictions({
      text: `Pie ${facts.latestKm} km auto ir CSDD.`,
      field: "summary",
      facts,
    });
    expect(close.some((f) => f.id === "km_mismatch")).toBe(false);
  });

  it("01.12 A10: aprēķināts noskrējiens (posms / starpība / kritums) nav rādījums - bez km_mismatch", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = {
      ...blocks.csdd,
      makeModel: "BMW 530d",
      firstRegistration: "01.03.2011",
      mileageHistory: [
        { date: "10.04.2021", odometer: "237699", country: "Latvija" },
        { date: "15.05.2025", odometer: "253429", country: "Latvija" },
      ],
    };
    const facts = buildCanonicalFacts({ sourceBlocks: blocks, notes: "" });
    expect(facts.latestKm).toBe(253429);
    const computed = [
      "Ekspluatācija Latvijā no 10.04.2021 līdz 15.05.2025: vietējā ekspluatācijas posmā nobraukti aptuveni 15 730 km.",
      "Starp 2021. un 2025. gada rādījumiem odometrs pieaudzis par 15 730 km.",
      "Zviedrijas pēdējais rādījums bija par 4 135 km lielāks - Latvijā rādījums ir par 4 135 km mazāks.",
      "Rādījumu kritums 4 135 km starp Zviedrijas un Latvijas reģistriem.",
      "Δ 15 730 km četros gados.",
      "Kopējais ārvalstu posms - 120 000 km.",
      "Kopš 10.04.2021 noskrēti tikai 15 730 km.",
    ];
    for (const sentence of computed) {
      expect(extractOdometerReadingKms(sentence)).toEqual([]);
      const flags = checkCommentContradictions({ text: sentence, field: "mileage", facts });
      expect(flags.filter((f) => f.id === "km_mismatch" || f.id === "km_at_date")).toEqual([]);
    }
    expect(extractComputedDistanceKms(computed[0]!)).toEqual([15730]);
    // Negatīvais: īsts rādījums, kas neatbilst avotiem, joprojām tiek atzīmēts.
    const wrongReading = checkCommentContradictions({
      text: "Aktuālais nobraukums 180 000 km.",
      field: "summary",
      facts,
    });
    expect(wrongReading.some((f) => f.id === "km_mismatch")).toBe(true);
    // Pareizs rādījums blakus aprēķinam - bez karoga.
    const mixed = checkCommentContradictions({
      text: "Pie 253 429 km (15.05.2025) Latvijā nobraukti aptuveni 15 730 km.",
      field: "mileage",
      facts,
    });
    expect(mixed.filter((f) => f.id === "km_mismatch")).toEqual([]);
    // Aprēķins nevar pārsniegt lielāko rādījumu.
    const impossible = checkCommentContradictions({
      text: "Latvijā nobraukti aptuveni 400 000 km.",
      field: "mileage",
      facts,
    });
    expect(impossible.some((f) => f.id === "computed_km_exceeds_total")).toBe(true);
  });

  it("01.12 #20: neliels kritums Zviedrija -> Latvija - piesardzīgs formulējums; kategorisks „norāda uz manipulāciju” tiek atzīmēts", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = {
      ...blocks.csdd,
      makeModel: "Volvo V70",
      firstRegistration: "01.03.2012",
      previousRegistrationCountry: "Zviedrija",
      mileageHistory: [
        { date: "01.03.2019", odometer: "140000", country: "Zviedrija" },
        { date: "01.03.2020", odometer: "150000", country: "Zviedrija" },
        { date: "01.08.2020", odometer: "145865", country: "Latvija" },
        { date: "01.08.2021", odometer: "149000", country: "Latvija" },
      ],
    };
    const facts = buildCanonicalFacts({ sourceBlocks: blocks, notes: "" });
    expect(facts.rollbacks.length).toBeGreaterThan(0);
    expect(facts.rollbacks.every((r) => r.crossCountryCautious)).toBe(true);
    expect(facts.sheet).toContain("starp dažādu valstu reģistriem, neliels");
    expect(extractCanonicalFactsFromPrompt(facts.sheet)?.rollbacks.every((r) => r.crossCountryCautious)).toBe(true);
    const bad = checkCommentContradictions({
      text: "Pēc ievešanas Latvijā odometra rādījums samazinājies par 4 135 km, kas norāda uz odometra manipulāciju.",
      field: "mileage",
      facts,
    });
    expect(bad.some((f) => f.id === "manipulation_overclaim")).toBe(true);
    const ok = checkCommentContradictions({
      text: "Starp Zviedrijas un Latvijas reģistru rādījumiem ir kritums 4 135 km - iespējama odometra korekcija vai datu neatbilstība starp reģistriem; jāpārbauda.",
      field: "mileage",
      facts,
    });
    expect(ok.filter((f) => f.id === "manipulation_overclaim" || f.kind === "rollback_omitted")).toEqual([]);
  });

  it("01.12 #20: liels kritums vienas valsts ietvaros paliek manipulācija (bez piesardzības atzīmes)", () => {
    const facts = rollbackFacts();
    expect(facts.rollbacks.some((r) => r.crossCountryCautious)).toBe(false);
    const flags = checkCommentContradictions({
      text: "Odometra rādījums samazinājies par 90 000 km, kas norāda uz odometra manipulāciju.",
      field: "mileage",
      facts,
    });
    expect(flags.some((f) => f.id === "manipulation_overclaim")).toBe(false);
  });

  it("merges unit-fact flags with sheet flags without duplicating the same sentence", () => {
    const facts = rollbackFacts();
    const extra = checkCommentContradictions({
      text: "Nobraukums izskatās kārtībā.",
      field: "mileage",
      facts,
    });
    const merged = mergeFactCheckFlags(extra, extra);
    expect(merged.length).toBe(extra.length);
  });

  it("flags a diesel comment when OE VIN Lookup fuel is petrol", () => {
    const blocks = createDefaultSourceBlocks();
    blocks.csdd = { ...emptyCsddFields(), makeModel: "Audi A5 35 TFSI", fuelType: "" };
    blocks.auto_records = {
      ...blocks.auto_records,
      outvinReport: {
        vehicleInfo: {
          vinCode: "WAUZZZF57KAZ00084",
          model: "A5 35 TFSI",
          modelSeries: "",
          vehicleType: "",
          transmission: "",
          steeringSide: "",
          engineCode: "DLVB",
          engineNumber: "",
          body: "",
          drive: "",
          power: "",
          integrationLevel: "",
          currentILevel: "",
          developmentCode: "",
          modelCode: "",
          productionDate: "",
          firstRegistration: "",
          warrantyStartDate: "",
          countryRegion: "",
          color: "",
          colorCode: "",
          interior: "",
          interiorCode: "",
          fuel: "Benzin",
          displacement: "",
        },
        accidentCheck: "",
        stolenCheck: "",
        equipment: [],
      },
      oneautoIngest: {
        vinOverride: "",
        lastFetchedVin: "WAUZZZF57KAZ00084",
        fetchedAt: "2026-10-21T00:00:00.000Z",
        selectedProducts: ["oe_vin_lookup"],
        lastCostEur: "0.36",
        results: { oe_vin_lookup: { ok: true, payload: { fuel: "Benzin", engine: "DLVB" } } },
      },
    };
    const facts = buildCanonicalFacts({ sourceBlocks: blocks });
    const flags = checkCommentContradictions({
      text: "Dīzeļa motors ar DPF šajā nobraukumā ir ierasts.",
      field: "technical_risks",
      facts,
      sourceBlocks: blocks,
      vin: "WAUZZZF57KAZ00084",
    });
    expect(flags.some((f) => f.kind === "powertrain_fuel" && f.level === "E")).toBe(true);
  });
});
