import { describe, expect, it } from "vitest";
import { emptyCsddFields, emptyVinRegistryBlock, mergeSourceBlocksWithDefaults } from "@/lib/admin-source-blocks";
import {
  analyzeWinterSaltRust,
  buildSouthernEuropeVisualCautionBrief,
  stripNegatedCountryMentions,
  buildWinterSaltRustBrief,
  inferTailgateRustMaterial,
  winterSaltRustRequiredInPrompt,
  winterSaltTailgateMaterialFromPrompt,
} from "@/lib/admin-ai-winter-salt-rust";

const NOW = Date.parse("2026-08-24T00:00:00Z");

describe("analyzeWinterSaltRust", () => {
  it("requires rust advice for an Audi Q7 after ~10 years in Latvia", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI Q7";
    csdd.firstRegistration = "2016-03-12";
    csdd.ownerRegistrationEvents = [{ date: "2016-04-01", label: "Reģistrācija" }];
    csdd.mileageHistory = [{ date: "2016-05-10", odometer: "85 000", country: "Latvija" }];
    const c = analyzeWinterSaltRust({ csdd, nowMs: NOW });
    expect(c.required).toBe(true);
    expect(c.isSuvCrossoverWagon).toBe(true);
    expect(c.yearsInRegion).toBeGreaterThanOrEqual(10);
    expect(c.vehicleAgeYears).toBeGreaterThanOrEqual(10);
    const brief = buildWinterSaltRustBrief({ csdd, nowMs: NOW });
    expect(brief).toMatch(/Statuss: OBLIGĀTI/);
    expect(brief).toMatch(/riteņu arkas/);
    expect(brief).toMatch(/sliekšņu/);
    expect(brief).toMatch(/numura zīmes/);
    expect(winterSaltRustRequiredInPrompt(brief)).toBe(true);
  });

  it("does not require rust advice without CSDD or regional signal", () => {
    const c = analyzeWinterSaltRust({ csdd: emptyCsddFields(), nowMs: NOW });
    expect(c.required).toBe(false);
    expect(buildWinterSaltRustBrief({ csdd: emptyCsddFields(), nowMs: NOW })).toBe("");
  });

  it("requires rust for a sedan after many years in Latvia even without SUV tokens", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW 320d";
    csdd.firstRegistration = "2014-06-01";
    csdd.ownerRegistrationEvents = [{ date: "2014-07-01", label: "Reģistrācija" }];
    const c = analyzeWinterSaltRust({ csdd, nowMs: NOW });
    expect(c.isSuvCrossoverWagon).toBe(false);
    expect(c.required).toBe(true);
    expect(c.yearsInRegion).toBeGreaterThanOrEqual(12);
  });

  it("does not treat a young non-SUV with a short Latvia history as mandatory", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW 320d";
    csdd.firstRegistration = "2024-03-01";
    csdd.ownerRegistrationEvents = [{ date: "2024-04-01", label: "Reģistrācija" }];
    const c = analyzeWinterSaltRust({ csdd, nowMs: NOW });
    expect(c.required).toBe(false);
  });

  it("reads years-in-Latvia from listing text when dates are thin", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI Q7";
    csdd.comments = "Auto 10 gadus Latvijā, SUV.";
    // 04.12 (A11): CSDD komentārs ir AI / aģenta teksts - valstīm un gadiem neskaitās; sludinājuma teksts - jā.
    expect(analyzeWinterSaltRust({ csdd, nowMs: NOW }).yearsInRegion).toBeNull();
    const sourceBlocks = mergeSourceBlocksWithDefaults({ listing_analysis: { listingPasteRaw: "Auto 10 gadus Latvijā, SUV." } } as unknown);
    const c = analyzeWinterSaltRust({ csdd, sourceBlocks, nowMs: NOW });
    expect(c.required).toBe(true);
    expect(c.yearsInRegion).toBe(10);
  });

  it("does not require rust advice for a German-only SUV with no Baltic use", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI Q7";
    csdd.firstRegistration = "2018-03-12";
    csdd.previousRegistrationCountry = "Vācija";
    csdd.mileageHistory = [
      { date: "2020-05-10", odometer: "85 000", country: "Vācija" },
    ];
    const c = analyzeWinterSaltRust({ csdd, nowMs: NOW });
    expect(c.required).toBe(false);
    expect(c.evidencedCountries).toEqual([]);
    expect(buildWinterSaltRustBrief({ csdd, nowMs: NOW })).toBe("");
  });

  it("names the tailgate rust spot only for a known steel lid (Audi Q7)", () => {
    expect(inferTailgateRustMaterial("AUDI Q7")).toBe("steel");
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI Q7";
    csdd.firstRegistration = "2016-03-12";
    csdd.ownerRegistrationEvents = [{ date: "2016-04-01", label: "Reģistrācija" }];
    const brief = buildWinterSaltRustBrief({ csdd, nowMs: NOW });
    expect(brief).toMatch(/Bagāžnieka vāks: tērauds/);
    expect(brief).toMatch(/numura zīmes/);
    expect(winterSaltTailgateMaterialFromPrompt(brief)).toBe("steel");
  });

  it("does not name the tailgate as a rust spot on a plastic / composite lid", () => {
    expect(inferTailgateRustMaterial("PEUGEOT 3008")).toBe("non_steel");
    expect(inferTailgateRustMaterial("CITROEN C4 PICASSO")).toBe("non_steel");
    expect(inferTailgateRustMaterial("BMW I3")).toBe("non_steel");
    const csdd = emptyCsddFields();
    csdd.makeModel = "PEUGEOT 3008";
    csdd.firstRegistration = "2016-03-12";
    csdd.ownerRegistrationEvents = [{ date: "2016-04-01", label: "Reģistrācija" }];
    const c = analyzeWinterSaltRust({ csdd, nowMs: NOW });
    expect(c.required).toBe(true);
    expect(c.tailgateMaterial).toBe("non_steel");
    expect(c.typicalSpots.join(" ")).not.toMatch(/bagāžniek|numura zīm/);
    const brief = buildWinterSaltRustBrief({ csdd, nowMs: NOW });
    expect(brief).toMatch(/Bagāžnieka vāks: plastmasa/);
    expect(brief).toMatch(/NENOSAUKT bagāžnieka vāka malu/);
    expect(winterSaltTailgateMaterialFromPrompt(brief)).toBe("non_steel");
  });

  it("requires rust advice after long use in Sweden via car.info, not generic Germany", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI Q7";
    csdd.firstRegistration = "2016-03-12";
    const blocks = mergeSourceBlocksWithDefaults({
      csdd,
      carinfo: { ...emptyVinRegistryBlock(), ownersSummary: "2 īpašnieki, Zviedrijas reģistrs" },
    });
    const c = analyzeWinterSaltRust({ csdd, sourceBlocks: blocks, nowMs: NOW });
    expect(c.required).toBe(true);
    expect(c.evidencedCountries).toContain("Zviedrija");
    expect(c.evidencedCountries.join(" ")).not.toMatch(/Vācija(?!s)/);
    expect(buildWinterSaltRustBrief({ csdd, sourceBlocks: blocks, nowMs: NOW })).toMatch(/Zviedrija/);
  });

  it("treats Bavaria as rust belt and leaves generic Germany out", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI Q7";
    csdd.firstRegistration = "2016-03-12";
    const c = analyzeWinterSaltRust({
      csdd,
      extraHaystack: "Dīleris: München, Bayern",
      nowMs: NOW,
    });
    expect(c.required).toBe(true);
    expect(c.evidencedCountries).toContain("Vācijas lejasdaļa");
    expect(c.evidencedCountries).not.toContain("Vācija");
  });

  it("adds Italy/France visual caution without inventing rust-belt countries", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "FIAT 500X";
    csdd.previousRegistrationCountry = "Itālija";
    const brief = buildSouthernEuropeVisualCautionBrief({ csdd });
    expect(brief).toMatch(/VIZUĀLA PIESARDZĪBA/);
    expect(brief).toMatch(/Ekspluatācija fiksēta: Itālija\./);
    expect(brief).not.toMatch(/Ekspluatācija fiksēta: Itālija, Francija/);
    expect(buildWinterSaltRustBrief({ csdd, nowMs: NOW })).toBe("");
    expect(buildSouthernEuropeVisualCautionBrief({ csdd: emptyCsddFields() })).toBe("");
  });

  it("omits the canned tailgate sentence when the lid material is unknown", () => {
    expect(inferTailgateRustMaterial("BMW 320d")).toBe("unknown");
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW 320d";
    csdd.firstRegistration = "2014-06-01";
    csdd.ownerRegistrationEvents = [{ date: "2014-07-01", label: "Reģistrācija" }];
    const brief = buildWinterSaltRustBrief({ csdd, nowMs: NOW });
    expect(brief).toMatch(/Bagāžnieka vāks: materiāls nav droši zināms/);
    expect(brief).not.toMatch(/nosauc vietas vārdā —[^\n]*bagāžniek/);
    expect(winterSaltTailgateMaterialFromPrompt(brief)).toBe("unknown");
  });
});

describe("01.12 A11: valstis rūsas brīfā tikai no faktiem", () => {
  it("noliegums („Latvijā nav reģistrēts”, „neatrada (… Somija)”) nav pierādījums", () => {
    expect(stripNegatedCountryMentions("Auto Latvijā nav reģistrēts. Pārdod Rīgā.")).not.toMatch(/latvij/i);
    expect(
      stripNegatedCountryMentions("car.info šo VIN neatrada (Zviedrija, Dānija, Norvēģija, Somija)"),
    ).not.toMatch(/somij|zviedrij/i);
    // Pozitīvs: noliegums citā teikuma daļā neizdzēš valsti.
    expect(stripNegatedCountryMentions("Auto 8 gadus Latvijā, negadījumu nav.")).toMatch(/Latvijā/);
  });

  it("NL auto ar AI komentāru par Somiju/Latviju noliegumā - brīfa nav, valstis netiek izdomātas", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW X5";
    csdd.firstRegistration = "2020-05-01";
    csdd.comments =
      "Auto Latvijā nav reģistrēts. Somijas reģistrā dati netika atrasti. Iepriekšējā valsts - Nīderlande.";
    const c = analyzeWinterSaltRust({ csdd, nowMs: NOW });
    expect(c.evidencedCountries).toEqual([]);
    expect(c.required).toBe(false);
    expect(buildWinterSaltRustBrief({ csdd, nowMs: NOW })).toBe("");
  });

  it("ievests no Nīderlandes, Latvija tikai tekstā - auto vecums netiek pieņemts kā gadi Latvijā", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "BMW X5";
    csdd.firstRegistration = "2021-05-01";
    csdd.previousRegistrationCountry = "Nīderlande";
    const blocks = mergeSourceBlocksWithDefaults({});
    blocks.listing_analysis = { ...blocks.listing_analysis, listingPasteRaw: "Pārdod Rīgā, Latvija." };
    const c = analyzeWinterSaltRust({ csdd, sourceBlocks: blocks, nowMs: NOW });
    expect(c.evidencedCountries).toEqual(["Latvija"]);
    expect(c.yearsInRegion).toBeNull();
    expect(c.required).toBe(false);
  });

  it("Latvijas reģistrs bez datumiem, bez importa - vecums joprojām der kā gadi reģionā", () => {
    const csdd = emptyCsddFields();
    csdd.makeModel = "AUDI Q7";
    csdd.firstRegistration = "2016-03-12";
    csdd.mileageHistory = [{ date: "", odometer: "85 000", country: "Latvija" }];
    const c = analyzeWinterSaltRust({ csdd, nowMs: NOW });
    expect(c.yearsInRegion).toBeGreaterThanOrEqual(10);
    expect(c.required).toBe(true);
  });
});
