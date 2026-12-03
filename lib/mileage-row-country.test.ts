import { describe, expect, it } from "vitest";
import { mileageRowDisplayCountry, singleCountrySourceIso } from "@/lib/mileage-row-country";

const r = (country: string, sourceLabel: string, sourceLabels?: string[]) => ({ country, sourceLabel, sourceLabels });

describe("nobraukuma rindas valsts PDF (03.12)", () => {
  it("valsts laukā - kā ir", () => {
    expect(mileageRowDisplayCountry(r("Austrija", "CarVertical"))).toBe("Austrija");
  });

  it("apvienota rinda ar vienu valsti vairākkārt", () => {
    expect(mileageRowDisplayCountry(r("Dānija / Dānija", "AutoDNA"))).toBe("Dānija");
  });

  it("Saab: DK + SE reģistri vienā rindā - galvenais avots DĀNIJAS REĢISTRI -> Dānija", () => {
    expect(
      mileageRowDisplayCountry(r("Dānija / Zviedrija / Dānija", "DĀNIJAS REĢISTRI", ["DĀNIJAS REĢISTRI", "ZVIEDRIJAS REĢISTRI"])),
    ).toBe("Dānija");
  });

  it("valsts nav laukā - no vienas valsts reģistra avota", () => {
    expect(mileageRowDisplayCountry(r("", "CSDD"))).toBe("Latvija");
    expect(mileageRowDisplayCountry(r("Nezināmā", "DĀNIJAS REĢISTRI"))).toBe("Dānija");
    expect(mileageRowDisplayCountry(r("", "MNT.EE - Igaunijas reģistrs"))).toBe("Igaunija");
    expect(mileageRowDisplayCountry(r("", "CITI AVOTI - nummerplade.net"))).toBe("Dānija");
    expect(mileageRowDisplayCountry(r("", "ZVIEDRIJAS REĢISTRI"))).toBe("Zviedrija");
  });

  it("daudzvalstu avots bez valsts - neizdomā", () => {
    for (const s of ["AutoDNA", "CarVertical", "OFICIĀLĀ DĪLERA DATI", "CARFAX", "ss.lv"]) {
      expect(mileageRowDisplayCountry(r("", s)), s).toBe("");
      expect(mileageRowDisplayCountry(r("Nezināmā", s)), s).toBe("");
    }
    expect(singleCountrySourceIso("AutoDNA")).toBeNull();
  });

  it("reģistra valsts pretrunā ar laukā minētajām - nerāda", () => {
    expect(mileageRowDisplayCountry(r("Vācija / Austrija", "DĀNIJAS REĢISTRI"))).toBe("");
  });

  it("daudzvalstu galvenais avots + divu valstu reģistri - neviennozīmīgi, nerāda", () => {
    expect(mileageRowDisplayCountry(r("", "AutoDNA", ["AutoDNA", "CSDD", "DĀNIJAS REĢISTRI"]))).toBe("");
    expect(mileageRowDisplayCountry(r("", "AutoDNA", ["AutoDNA", "CSDD"]))).toBe("Latvija");
  });
});
