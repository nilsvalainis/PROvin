import { describe, expect, it } from "vitest";
import { factAppliesToVehicle, formatApplicableUnitFactsForPrompt } from "@/lib/unit-facts/check";
import { UNIT_FACTS } from "@/lib/unit-facts/facts";

const applied = (text: string, year: number | null) =>
  UNIT_FACTS.filter((f) => factAppliesToVehicle(f, text, year)).map((f) => f.id);

const EA189_ONLY = [
  "vag_ea189_20cr_oil_pump_hex_shaft",
  "vag_ea189_20cr_hp_pump_debris",
  "vag_ea189_20cr_injectors",
  "vag_ea189_20cr_egr_dpf_intake",
  "vag_ea189_20cr_vnt_turbo_dmf",
];

const TIGUAN_2011 =
  "Volkswagen Tiguan 2.0 TDI 4MOTION 103 kW, dzinējs CFFB, kārba MYB DQ500 (PR 0EX), 1X1 pilnpiedziņa, 3FU panorāmas lūka";

describe("EA189 2.0 TDI zināšanas (20.12, Tiguan WVGZZZ5NZBW101074)", () => {
  it("Tiguan 2011 CFFB 4MOTION DQ500 saņem visus jaunos faktus", () => {
    const ids = applied(TIGUAN_2011, 2011);
    for (const id of [
      ...EA189_ONLY,
      "vag_dq500_wet_dsg_known_issues",
      "vw_tiguan_5n_haldex4",
      "vw_tiguan_5n_panorama_drains",
      "vw_tiguan_20tdi_recall_27f9_starter",
    ]) {
      expect(ids).toContain(id);
    }
    const prompt = formatApplicableUnitFactsForPrompt({ contextText: TIGUAN_2011, year: 2011 });
    expect(prompt).toMatch(/sešstūra ass/);
    expect(prompt).toMatch(/Haldex/);
    // draft (tikai forumi) promptā nenonāk
    expect(prompt).not.toMatch(/leņķa pārvada sūces/);
  });

  it("EA288 (DFGA) nesaņem EA189-only faktus, arī ja tekstā 2.0 TDI", () => {
    const ids = applied("Volkswagen Tiguan 2.0 TDI 4MOTION 110 kW, dzinējs DFGA, EA288", 2018);
    for (const id of EA189_ONLY) expect(ids).not.toContain(id);
    expect(ids).not.toContain("vw_tiguan_5n_haldex4");
    expect(ids).not.toContain("vw_tiguan_20tdi_recall_27f9_starter");
  });

  it("1.6 TDI EA189 (CAYC) nesaņem 2.0 TDI faktus", () => {
    const ids = applied("Volkswagen Golf 1.6 TDI EA189 CAYC", 2011);
    for (const id of EA189_ONLY) expect(ids).not.toContain(id);
  });

  it("benzīna VW un cits zīmols nesaņem EA189 faktus", () => {
    const petrol = applied("Volkswagen Tiguan 2.0 TSI 4MOTION 125 kW, dzinējs CCZA, benzīns", 2011);
    for (const id of EA189_ONLY) expect(petrol).not.toContain(id);
    expect(petrol).not.toContain("vw_tiguan_20tdi_recall_27f9_starter");
    const bmw = applied("BMW X3 xDrive20d 2.0 dīzelis N47D20 4x4", 2011);
    for (const id of [...EA189_ONLY, "vag_dq500_wet_dsg_known_issues", "vag_haldex4_2009_2013_platforms"]) {
      expect(bmw).not.toContain(id);
    }
  });

  it("Haldex 4 un 27F9 ievēro gadus un pilnpiedziņu", () => {
    expect(applied("Volkswagen Tiguan 2.0 TDI 4MOTION CFFB", 2016)).not.toContain("vw_tiguan_5n_haldex4");
    expect(applied("Volkswagen Tiguan 2.0 TDI CFFB priekšpiedziņa", 2011)).not.toContain("vw_tiguan_5n_haldex4");
    expect(applied("Volkswagen Tiguan 2.0 TDI 4MOTION CFFB", 2012)).not.toContain(
      "vw_tiguan_20tdi_recall_27f9_starter",
    );
    expect(applied("Skoda Superb 2.0 TDI 4x4", 2011)).toContain("vag_haldex4_2009_2013_platforms");
    expect(applied("Volkswagen Golf VII 2.0 TDI 4MOTION 5G", 2015)).not.toContain("vag_haldex4_2008_2012_platforms");
  });

  it("DQ500 faktā nav neoficiāla eļļas intervāla skaitļa; teksti bez garās domuzīmes un EUR", () => {
    const dq = UNIT_FACTS.find((f) => f.id === "vag_dq500_wet_dsg_known_issues");
    expect(dq?.statementLv).not.toMatch(/\d{2}[\s ]?000\s*km/);
    for (const f of UNIT_FACTS.filter((x) => x.addedAt === "2026-12-20")) {
      expect(f.statementLv).not.toMatch(/[—–]|€|\bEUR\b/);
      expect(f.statementLv).not.toMatch(/Bosch|pirkt|nepirkt/i);
    }
  });

  it("balansvārpstu moduļa fakts CFFB neapgalvo kā apstiprinātu", () => {
    const f = UNIT_FACTS.find((x) => x.id === "vag_ea189_20cr_oil_pump_hex_shaft");
    expect(f?.codes).not.toContain("CFFB");
    expect(f?.statementLv).toMatch(/ar balansvārpstu moduli/);
  });
});
