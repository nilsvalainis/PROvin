import { describe, expect, it } from "vitest";
import {
  ensureOilNotSkippedNote,
  findOdometerCorrectionMismatches,
  findOemOilIntervalClaims,
  findOilExceededClaims,
  findUncheckedNegativeClaims,
  odometerCorrectionHint,
  stripOemOilIntervalClaims,
  summaryMissesRiskParagraph,
  type OdometerLawFacts,
} from "@/lib/law-order-guards";
import { OIL_NOT_SKIPPED_NOTE } from "@/lib/oil-interval-dealer-notes";

describe("eļļas intervāls «nav droši zināms» (06.12) un piebilde (26.11)", () => {
  it("ražotāja intervāla skaitlis vai pārsniegums - atrasts un izņemts, pārējais paliek", () => {
    const text = "Auto apkopts regulāri. Ražotāja eļļas maiņas intervāls ir 30 000 km / 24 mēn. Turbīnai svarīga tīra eļļa.";
    expect(findOemOilIntervalClaims(text)).toEqual(["Ražotāja eļļas maiņas intervāls ir 30 000 km / 24 mēn."]);
    expect(stripOemOilIntervalClaims(text)).toBe("Auto apkopts regulāri. Turbīnai svarīga tīra eļļa.");
    expect(findOemOilIntervalClaims("Eļļas maiņas solis pārsniedz ražotāja intervālu.")).toHaveLength(1);
  });

  it("nav OEM intervāls: citi mezgli, fiksēta apkope, godīgs «nav droši zināms», PROVIN ieteikums", () => {
    for (const s of [
      "Ražotāja intervāls zobsiksnai ir 210 000 km.",
      "Ātrumkārbas eļļu ražotājs iesaka mainīt ik pēc 60 000 km.",
      "Apkope pēc ražotāja programmas veikta pie 60 000 km.",
      "Ražotāja intervāls nav droši zināms; starp eļļas maiņām nobraukti līdz 32 000 km.",
      "Eļļu ieteicams mainīt ik pēc 10 000 km.",
      "Eļļas maiņa fiksēta 2021. gadā pie 45 000 km.",
    ]) {
      expect(findOemOilIntervalClaims(s), s).toEqual([]);
    }
  });

  it("ar roku rakstītu teikumu kods neizņem", () => {
    const manual = "Ražotāja eļļas maiņas intervāls ir 30 000 km.";
    expect(stripOemOilIntervalClaims(`${manual} Papildināts.`, manual)).toBe(`${manual} Papildināts.`);
    const exceeded = "Eļļas maiņas intervāls ir pārsniegts.";
    expect(ensureOilNotSkippedNote(exceeded, exceeded)).toBe(exceeded);
  });

  it("pārsniegums -> piebilde tieši aiz teikuma, vienreiz; nobraukums virs sliekšņa nav eļļas pārsniegums", () => {
    const out = ensureOilNotSkippedNote("Eļļas maiņas intervāls 2021. gadā ir pārsniegts. Virsbūve jāmēra.");
    expect(out).toBe(`Eļļas maiņas intervāls 2021. gadā ir pārsniegts. ${OIL_NOT_SKIPPED_NOTE.lv} Virsbūve jāmēra.`);
    expect(ensureOilNotSkippedNote(out)).toBe(out);
    expect(findOilExceededClaims("Nobraukums pārsniedz 300 000 km.")).toEqual([]);
    expect(findOilExceededClaims("Neviens eļļas maiņas intervāls nepārsniedz ražotāja noteikto.")).toEqual([]);
  });
});

const correction = {
  high: { date: "01.05.2019", km: 210_000, source: "A" },
  firstAfter: { date: "01.05.2020", km: 120_000, source: "B" },
  last: { date: "01.05.2024", km: 170_000, source: "B" },
  provableKm: 90_000,
  estimate: { skippedReason: null, ratePerYearKm: 14_200, rateFrom: null, rateYears: 3, rateReadings: 4, gapYears: 1, countedGapYears: 1, estimatedKm: 14_000 },
  estimatedActualKm: 274_000,
  multipleDrops: false,
};
const odo = (over: Partial<OdometerLawFacts> = {}): OdometerLawFacts => ({
  odometerCorrection: correction,
  rollbacks: [],
  odometerLowReadings: [],
  mileageKms: [150_000, 210_000, 120_000, 170_000],
  mileageReadings: [],
  latestKm: 170_000,
  listingMileage: null,
  ...over,
});

describe("odometra korekcijas km = faktu lapa (03.12)", () => {
  it("faktu lapas skaitļi un noapaļojums - bez trauksmes", () => {
    for (const s of [
      "Pierādāmā odometra korekcija: vismaz 90 000 km, aprēķinātā vēl ~14 000 km.",
      "Aplēstais faktiskais nobraukums ir ~274 000 km.",
      "Provizoriskā korekcija ir ap 104 000 km.",
      "Pirms korekcijas fiksēti 210 000 km, auto vidēji nobrauca 14 000 km gadā.",
      "Nobraukums 2016. gadā bija 33 000 km.",
    ]) {
      expect(findOdometerCorrectionMismatches(s, odo()), s).toEqual([]);
    }
  });

  it("cits skaitlis korekcijas teikumā - trauksme ar pareizajiem skaitļiem", () => {
    expect(findOdometerCorrectionMismatches("Odometra korekcija ir aptuveni 130 000 km.", odo())).toEqual([
      { sentence: "Odometra korekcija ir aptuveni 130 000 km.", km: 130_000 },
    ]);
    expect(odometerCorrectionHint(odo())).toContain("pierādāmā 90 000 km, aprēķinātā ~14 000 km, aplēstais faktiskais 274 000 km");
  });

  it("bez rādījumiem datos nespriež", () => {
    expect(findOdometerCorrectionMismatches("Korekcija 50 000 km.", odo({ odometerCorrection: null, mileageKms: [], latestKm: null }))).toEqual([]);
  });
});

describe("«nav» bez pārbaudes datiem", () => {
  const ids = (t: string, ev: string | null) => findUncheckedNegativeClaims(t, ev).map((x) => x.topic.id);

  it("zādzība, norakstīšana, atsaukumi bez datiem - trauksme; ar datiem - nē", () => {
    expect(ids("Zādzības nav fiksētas.", "CSDD: reģistrēts")).toEqual(["theft"]);
    expect(ids("Norakstīšana netika konstatēta.", "CSDD: reģistrēts")).toEqual(["write_off"]);
    expect(ids("Neizpildītu atsaukumu nav.", "CSDD: reģistrēts")).toEqual(["recall"]);
    expect(ids("Neizpildītu atsaukumu nav.", "- NHTSA, US, atsaukumu pārbaude: pārbaudīts, ieraksta nav")).toEqual([]);
    expect(ids("Neizpildītu atsaukumu nav.", "Atsaukumi / kampaņu kodi datos: nav fiksētu kodu")).toEqual(["recall"]);
  });

  it("godīgi teikumi un citas teikuma daļas noliegums - bez trauksmes", () => {
    for (const s of [
      "Zādzību pārbaude nav veikta.",
      "Par atsaukumiem datu nav.",
      "Atsaukumi nav pārbaudīti.",
      "Atsaukumu izpilde jāpārbauda pie dīlera.",
      "Auto norakstīts 2019. gadā, bet ķīlas nav.",
      "Nav zināms, vai atsaukums ir izpildīts.",
    ]) {
      expect(ids(s, "CSDD: reģistrēts"), s).toEqual([]);
    }
    expect(ids("Zādzības nav fiksētas.", null)).toEqual([]);
  });
});

describe("privātam kopsavilkumā trūkst risku rindkopas (17.12)", () => {
  const RISKS = "Divmasu spararats\nŠajā nobraukuma posmā var parādīties vibrācija un troksnis, kas liecina par nolietojumu.";
  const OPEN = "Izvērtējot pieejamos datus, būtiski šķēršļi automašīnas iegādei netika konstatēti.";

  it("trauksme tikai, ja riska nav vispār", () => {
    expect(summaryMissesRiskParagraph(`${OPEN}\n\nAuto kopš 2016. gada ir Latvijā.`, RISKS)).toBe(true);
    expect(summaryMissesRiskParagraph(`${OPEN}\n\nAuto kopš 2016. gada ir Latvijā.\n\nSpararata stāvokli novērtē, uzsākot kustību.`, RISKS)).toBe(false);
    expect(summaryMissesRiskParagraph(`${OPEN}\n\nŠim auto raksturīga eļļas noplūde.`, RISKS)).toBe(false);
    expect(summaryMissesRiskParagraph(`${OPEN}\n\nAuto kopš 2016. gada ir Latvijā.`, "")).toBe(false);
  });
});
