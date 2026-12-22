import { classifyNicbText } from "@/lib/vin-scan/parse-extra";
import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  oemBrandForVin,
  parseAuctionArchive,
  parseBiluppgifter,
  parseNicbHtml,
  parseNhtsaRecalls,
  parseTraficom,
  parseVegvesen,
  parseVpicMakeModelYear,
  parseRdwOpenData,
  rdwMakeMatchesVin,
  rdwNapLv,
} from "@/lib/vin-scan/parse-extra";
import { detectVinScanMileageRollback } from "@/lib/vin-scan/summary";

/** RDW atvērto datu fikstūra (reālā forma, izdomātas vērtības) - tikai `body`. */
function rdwFixture(name: string): unknown {
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), "lib/vin-scan/__fixtures__/rdw", name), "utf8")) as {
    body: unknown;
  };
  return raw.body;
}

describe("OEM WMI", () => {
  it("atpazīst marku pēc pirmajām 3 zīmēm", () => {
    expect(oemBrandForVin("WVWZZZ7NZEV015204")).toBe("vw");
    expect(oemBrandForVin("WBA5R1C0XLFH42873")).toBe("bmw");
    expect(oemBrandForVin("YV1DZ31A1F2705364")).toBe("volvo");
    expect(oemBrandForVin("TMBJH9NP9N7043581")).toBe("vw");
    expect(oemBrandForVin("VF12RFL1H49621453")).toBeNull();
  });
});

describe("NHTSA atsaukumi un RDW", () => {
  it("skaita atsaukumus", () => {
    expect(parseNhtsaRecalls(200, JSON.stringify({ results: [] })).status).toBe("none");
    expect(parseNhtsaRecalls(400, JSON.stringify({ Count: 0, Message: "Results returned successfully", results: [] })).status).toBe(
      "none",
    );
    expect(
      parseVpicMakeModelYear(
        200,
        JSON.stringify({ Results: [{ Make: "VOLKSWAGEN", Model: "SHARAN", ModelYear: "2013" }] }),
      ),
    ).toEqual({ make: "VOLKSWAGEN", model: "SHARAN", year: "2013" });
    expect(
      parseVpicMakeModelYear(200, JSON.stringify({ Results: [{ Make: "VOLVO", Model: "XC60", ModelYear: "" }] })),
    ).toEqual({ make: "VOLVO", model: "XC60", year: "" });
    const nhtsa = parseNhtsaRecalls(200, JSON.stringify({ results: [{ Component: "AIR BAGS" }, { Component: "FUEL" }] }));
    expect(nhtsa.summary).toContain("2");
    expect(nhtsa.recalls).toEqual([
      { title: "AIR BAGS", date: "" },
      { title: "FUEL", date: "" },
    ]);
  });

  it("RDW NAP un APK", () => {
    const parsed = parseRdwOpenData({
      vehicle: [{ kenteken: "G123BB", merk: "VOLKSWAGEN", handelsbenaming: "GOLF", datum_eerste_toelating: "20120101", vervaldatum_apk: "20260101", tellerstandoordeel: "logisch", tellerstand: "145000" }],
      keuring: [],
      recalls: [{ referentiecode: "R1" }],
    });
    expect(parsed.status).toBe("found");
    expect(parsed.summary).toContain("NAP");
    expect(parsed.flags?.recallCount).toBe(1);
    expect(parsed.flags?.registrationCountry).toBe("NL");
  });

  /** Reāla m9d7-ebf2 rindas forma (lauki kā RDW Open Data atbildē, vērtības izdomātas). */
  const rdwVehicleRow = {
    kenteken: "G123BB",
    voertuigsoort: "Personenauto",
    merk: "VOLKSWAGEN",
    handelsbenaming: "GOLF",
    vervaldatum_apk: "20270315",
    datum_tenaamstelling: "20210610",
    datum_eerste_toelating: "20120101",
    datum_eerste_tenaamstelling_in_nederland: "20120101",
    tellerstandoordeel: "Logisch",
    code_toelichting_tellerstandoordeel: "00",
    tenaamstellen_mogelijk: "Ja",
    vervaldatum_apk_dt: "2027-03-15T00:00:00.000",
    datum_eerste_toelating_dt: "2012-01-01T00:00:00.000",
  };

  it("nobraukuma rinda datēta ar pēdējās reģistrācijas gadu, nevis APK beigām", () => {
    const parsed = parseRdwOpenData({
      vehicle: [{ ...rdwVehicleRow, tellerstand: "145000", jaar_laatste_registratie_tellerstand: "2024" }],
      keuring: [],
      recalls: [],
    });
    expect(parsed.mileage).toEqual([{ date: "2024-01-01", odometer: expect.stringMatching(/^145.000 km$/) }]);
    expect(parsed.mileage?.some((m) => m.date.startsWith("2027"))).toBe(false);
  });

  it("bez jaar_laatste_registratie_tellerstand nav nobraukuma rindas, bet km paliek kopsavilkumā", () => {
    const parsed = parseRdwOpenData({
      vehicle: [{ ...rdwVehicleRow, tellerstand: "145000" }],
      keuring: [],
      recalls: [],
    });
    expect(parsed.mileage).toEqual([]);
    expect(parsed.summary).toMatch(/145.000 km/);
    expect(parsed.summary).toContain("APK līdz 15.03.2027");
  });

  it("apskates rindas rāda DD.MM.YYYY un nobraukumu datē ar faktisko apskates datumu", () => {
    const parsed = parseRdwOpenData({
      vehicle: [rdwVehicleRow],
      keuring: [
        {
          kenteken: "G123BB",
          meld_datum_door_keuringsinstantie: "20240312",
          vervaldatum_keuring: "20250312",
          tellerstand: "132000",
        },
      ],
      recalls: [],
    });
    expect(parsed.detail).toContain("12.03.2024");
    expect(parsed.detail).not.toMatch(/\b20240312\b/);
    expect(parsed.mileage).toEqual([{ date: "2024-03-12", odometer: expect.stringMatching(/^132.000 km$/) }]);
  });

  it("RDW fikstūras: visi noderīgie lauki, APK defekti pa datumiem, atsaukumi ar aprakstu", () => {
    const parsed = parseRdwOpenData({
      vehicle: rdwFixture("m9d7-ebf2.json"),
      keuring: rdwFixture("a34c-vvps.json"),
      recalls: rdwFixture("t49b-isb7.json"),
      defectDefs: rdwFixture("hx2c-gt7k.json"),
      recallDetails: rdwFixture("j9yg-7rg9.json"),
      fuel: rdwFixture("8ys7-d773.json"),
      vinMake: "Volkswagen",
    });
    expect(parsed.status).toBe("found");
    expect(parsed.summary).toBe(
      "VOLKSWAGEN ID.3 PRO 150 KW, 2020, GX441K, APK līdz 23.12.2026, NAP: loģisks, eksportēts, taksometrs, atvērts atsaukums",
    );
    const detail = parsed.detail ?? "";
    expect(detail).toContain("1. reģistrācija: 04.12.2020");
    expect(detail).toContain("Imports uz NL (1. reģ. NL): 15.01.2021");
    expect(detail).toContain("NAP nobraukuma vērtējums: loģisks (kods 00, pēdējais rādījums reģistrēts 2026)");
    expect(detail).toContain("Eksportēts no NL: jā");
    expect(detail).toContain("OCTA (WAM) NL: nē");
    expect(detail).toContain("Pārreģistrēt NL: nav iespējams");
    expect(detail).toContain("Degviela: Elektriciteit 150 kW");
    expect(detail).toContain(
      "APK 23.12.2024 - 3 defekti: Ruitensproeierinstallatie werkt niet goed; Band onvoldoende profiel (oriģināls NL)",
    );
    expect(detail).toContain("APK 20.12.2023 - 1 defekts: Mechanische delen van het remsysteem vertonen slijtage");
    expect(detail).toContain("Atsaukums MGP260229 26.06.2026 [atvērts]: De batterijmodules");
    expect(detail).toContain("Atsaukums MGP240051 20.02.2024 [ražotājs ziņojis par novēršanu]");
    expect(parsed.inspections?.map((row) => row.date)).toEqual(["2024-12-23", "2023-12-20"]);
    expect(parsed.inspections?.[0]?.result).toMatch(/^3 defekti: /);
    expect(parsed.recalls).toHaveLength(2);
    expect(parsed.recalls?.[0]).toEqual({
      title: "MGP240051 - Er kan een afwijking optreden in celmodules van de hoogvoltaccu.",
      date: "2024-02-20",
    });
    // RDW atvērtajos datos nav km - nobraukuma rindu neizdomājam.
    expect(parsed.mileage).toEqual([]);
    expect(parsed.flags).toMatchObject({ registrationCountry: "NL", napJudgement: "loģisks", recallCount: 2 });
    expect(parsed.vehicle).toEqual({ make: "VOLKSWAGEN", model: "ID.3 PRO 150 KW", year: "2020" });
  });

  it("RDW marka nesakrīt ar VIN marku - numurs pieder citam auto", () => {
    const parsed = parseRdwOpenData({ vehicle: rdwFixture("m9d7-ebf2.json"), keuring: [], recalls: [], vinMake: "BMW" });
    expect(parsed.status).toBe("unknown");
    expect(parsed.summary).toContain("pieder citam auto");
    expect(rdwMakeMatchesVin("MERCEDES-BENZ", "Mercedes-Benz")).toBe(true);
    expect(rdwMakeMatchesVin("SKODA", "Škoda")).toBe(true);
    expect(rdwMakeMatchesVin("VOLKSWAGEN", "")).toBe(true);
    expect(rdwMakeMatchesVin("OPEL", "Audi")).toBe(false);
  });

  it("NAP vērtējums latviski", () => {
    expect(rdwNapLv("Logisch")).toBe("loģisks");
    expect(rdwNapLv("Onlogisch")).toBe("neloģisks");
    expect(rdwNapLv("Geen oordeel")).toBe("nav vērtējuma");
    expect(rdwNapLv("Niet geregistreerd")).toBe("nav reģistrēts");
  });
});

describe("Traficom", () => {
  it("found ar marku un modeli ir FI", () => {
    const parsed = parseTraficom(200, "<html>Make VOLVO Model V70 Year 2008</html>");
    expect(parsed).toMatchObject({
      status: "found",
      vehicle: { make: "VOLVO", model: "V70", year: "2008" },
      flags: { registrationCountry: "FI" },
    });
  });

  it("ei löytynyt bez auto ir none", () => {
    expect(parseTraficom(200, "<html>Ajoneuvoa ei löytynyt</html>")).toMatchObject({
      status: "none",
      summary: "Traficom šo VIN neatpazina",
    });
  });

  it("Suomi.fi / captcha bez auto ir unknown, ne none", () => {
    expect(parseTraficom(200, "<html>Identify yourself Suomi.fi kirjaudu</html>").status).toBe("unknown");
    expect(parseTraficom(200, "<html>Just a moment Cloudflare captcha</html>").status).toBe("unknown");
    expect(parseTraficom(403, "").summary).toMatch(/atver pārlūkā/);
    expect(parseTraficom(404, "").summary).toMatch(/HTTP 404/);
    expect(parseTraficom(200, "<html>Model year: 2008</html>").status).toBe("unknown");
  });
});

describe("NICB un vegvesen", () => {
  it("NICB: viens saraksts tīrs, otrā ieraksts - nav «sarakstā nav»; skaits 0 paliek tīrs", () => {
    const v = "1FTEX1EP5KFA00001";
    expect(classifyNicbText(`VIN ${v} 1 theft record found. No total loss records found.`, v)?.flags).toEqual({ stolen: true });
    expect(classifyNicbText(`VIN ${v} No theft records found. 1 total loss record was found.`, v)?.status).toBe("found");
    expect(classifyNicbText(`VIN ${v} 0 theft records found. No total loss records found.`, v)?.status).toBe("none");
    expect(classifyNicbText(`VIN ${v} No theft records found. No total loss records found.`, v)?.status).toBe("none");
  });
  it("NICB forma / captcha ir atver pārlūkā, ne lapa nav atpazīta", () => {
    expect(parseNicbHtml("<html>VINCheck Check a VIN g-recaptcha form_build_id</html>", "WBA5R1C0XLFH42873").summary).toMatch(
      /atver pārlūkā/,
    );
    expect(parseNicbHtml("<html>This VIN is not listed as stolen</html>", "WBA5R1C0XLFH42873").status).toBe("none");
    expect(parseNicbHtml("<html>random landing</html>", "WBA5R1C0XLFH42873").summary).not.toMatch(/nav atpazīta/);
  });

  it("vegvesen 401 ir pilnvara, ne kļūdas kods", () => {
    expect(parseVegvesen(401, "Unauthorized").summary).toMatch(/pilnvaru/);
    expect(parseVegvesen(403, "").summary).toMatch(/atver pārlūkā/);
  });

  it("biluppgifter 403 ir atver pārlūkā", () => {
    expect(parseBiluppgifter(403, "", "WBA5R1C0XLFH42873").summary).toMatch(/atver pārlūkā/);
  });
});

describe("izsoles arhīvs un nobraukuma rollback", () => {
  it("BidFax found ar VIN un lot", () => {
    expect(parseAuctionArchive(200, `<html>VIN WBA5R1C0XLFH42873 copart lot sold 12 photos</html>`, "WBA5R1C0XLFH42873", "BidFax").status).toBe(
      "found",
    );
    expect(parseAuctionArchive(404, "", "WBA5R1C0XLFH42873", "Poctra")).toMatchObject({
      status: "unknown",
      summary: "Poctra: lapa nav pieejama (HTTP 404)",
    });
    expect(parseAuctionArchive(404, "", "WBA5R1C0XLFH42873", "BidFax").status).toBe("none");
    expect(parseAuctionArchive(403, "", "WBA5R1C0XLFH42873", "Poctra").summary).toMatch(/atver pārlūkā/);
    expect(parseAuctionArchive(403, "", "WBA5R1C0XLFH42873", "BidFax").summary).toMatch(/atver pārlūkā/);
  });

  it("vēlāks datums ar mazāku km ir rollback", () => {
    expect(
      detectVinScanMileageRollback([
        { date: "2024-01-01", odometer: "100000 km", source: "a" },
        { date: "2025-01-01", odometer: "40000 km", source: "b" },
      ]),
    ).toBe(true);
    expect(
      detectVinScanMileageRollback([
        { date: "2024-01-01", odometer: "40000 km", source: "a" },
        { date: "2025-01-01", odometer: "80000 km", source: "b" },
      ]),
    ).toBe(false);
  });
});
