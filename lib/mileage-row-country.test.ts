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
    expect(mileageRowDisplayCountry(r("", "CITI AVOTI - transportstyrelsen.se"))).toBe("Zviedrija");
  });

  it("daudzvalstu avots bez valsts - neizdomā", () => {
    for (const s of ["AutoDNA", "CarVertical", "OFICIĀLĀ DĪLERA DATI", "CARFAX", "ss.lv"]) {
      expect(mileageRowDisplayCountry(r("", s)), s).toBe("");
      expect(mileageRowDisplayCountry(r("Nezināmā", s)), s).toBe("");
    }
    expect(singleCountrySourceIso("AutoDNA")).toBeNull();
  });

  it("car.info (ZVIEDRIJAS REĢISTRI bloks) nav vienas valsts avots - valsts tikai no rindas lauka (#1485)", () => {
    for (const s of ["ZVIEDRIJAS REĢISTRI", "DĀNIJAS REĢISTRI (car.info)", "car.info", "biluppgifter.se"]) {
      expect(singleCountrySourceIso(s), s).toBeNull();
      expect(mileageRowDisplayCountry(r("", s)), s).toBe("");
    }
    // Rindas lauks (car.info tirgus pēc lapas) noteicošais.
    expect(mileageRowDisplayCountry(r("Dānija", "ZVIEDRIJAS REĢISTRI"))).toBe("Dānija");
    expect(mileageRowDisplayCountry(r("Norvēģija", "ZVIEDRIJAS REĢISTRI"))).toBe("Norvēģija");
    // Apvienota DK reģistra + car.info rinda - DK no DĀNIJAS REĢISTRI, car.info netraucē.
    expect(mileageRowDisplayCountry(r("Dānija / Zviedrija", "DĀNIJAS REĢISTRI", ["DĀNIJAS REĢISTRI", "ZVIEDRIJAS REĢISTRI"]))).toBe("Dānija");
    // Tikai car.info ar divām valstīm laukā - neizdomā.
    expect(mileageRowDisplayCountry(r("Dānija / Zviedrija", "ZVIEDRIJAS REĢISTRI"))).toBe("");
  });

  it("reģistra valsts pretrunā ar laukā minētajām - nerāda", () => {
    expect(mileageRowDisplayCountry(r("Vācija / Austrija", "DĀNIJAS REĢISTRI"))).toBe("");
  });

  it("daudzvalstu galvenais avots + divu valstu reģistri - neviennozīmīgi, nerāda", () => {
    expect(mileageRowDisplayCountry(r("", "AutoDNA", ["AutoDNA", "CSDD", "DĀNIJAS REĢISTRI"]))).toBe("");
    expect(mileageRowDisplayCountry(r("", "AutoDNA", ["AutoDNA", "CSDD"]))).toBe("Latvija");
  });
});
