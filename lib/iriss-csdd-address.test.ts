import { describe, expect, it } from "vitest";
import {
  addressTextMatches,
  isHouseNode,
  parseWaybillAddress,
  parseWaybillOffice,
  waybillAddressText,
} from "@/scripts/iriss-ttr/csdd-address-core.mjs";

const riga = { kavId: "700", path: ["RĪGA", "BRĪVĪBAS GATVE"], houseName: "", houseNo: "275" };
const tukums = { kavId: "3001", path: ["TUKUMA NOVADS", "TUKUMS", "RĪGAS IELA"], houseName: "", houseNo: "75" };
const farm = { kavId: "500", path: ["TUKUMA NOVADS", "SMĀRDES PAGASTS"], houseName: "Hermaņi", houseNo: "1" };

describe("CSDD adrese kā struktūra", () => {
  it("pieņem tikai pilnu mezglu ar derīgu māju", () => {
    expect(parseWaybillAddress(riga)).toEqual(riga);
    expect(parseWaybillAddress({ ...farm, houseName: '"Hermaņi"' })?.houseName).toBe("Hermaņi");
    for (const no of ["2A", "12/14", "3 k-2", "10-3"]) expect(parseWaybillAddress({ ...riga, houseNo: no })?.houseNo).toBe(no);
    for (const bad of [
      null,
      "Rīga",
      { ...riga, kavId: "" },
      { ...riga, kavId: "7&a=1" },
      { ...riga, path: [] },
      { ...riga, path: ["<b>"] },
      { ...riga, houseNo: "75; anulē" },
      { ...riga, houseName: "x=<y>" },
    ]) {
      expect(parseWaybillAddress(bad)).toBeNull();
    }
  });

  it("CSDD nodaļa: izvēlēta vai tukša; pusizvēle nav derīga", () => {
    expect(parseWaybillOffice({ id: "24", name: "TUKUMS, Vilkājas iela 9A" })).toEqual({ id: "24", name: "TUKUMS, Vilkājas iela 9A" });
    expect(parseWaybillOffice({ id: "", name: "" })).toEqual({ id: "", name: "" });
    expect(parseWaybillOffice({ id: "24", name: "" })).toBeNull();
    expect(parseWaybillOffice(null)).toBeNull();
  });

  it("teksts cilvēkam", () => {
    expect(waybillAddressText(riga)).toBe("RĪGA, BRĪVĪBAS GATVE 275");
    expect(waybillAddressText(farm)).toBe('TUKUMA NOVADS, SMĀRDES PAGASTS, "Hermaņi" 1');
    expect(waybillAddressText({ ...riga, houseNo: "" })).toBe("RĪGA, BRĪVĪBAS GATVE");
  });

  it("CSDD formas teksts atbilst tikai šim mezglam", () => {
    expect(addressTextMatches("RĪGA, BRĪVĪBAS GATVE", riga)).toBe(true);
    expect(addressTextMatches("TUKUMA NOVADS, TUKUMS, RĪGAS IELA", tukums)).toBe(true);
    expect(addressTextMatches("TUKUMA NOV., TUKUMS, RĪGAS IELA 75", tukums, true)).toBe(true);
    expect(addressTextMatches("TUKUMS, RĪGAS IELA, 75", tukums, true)).toBe(true);
    for (const wrong of [
      "",
      "RĪGA",
      "RĪGA, BRĪVĪBAS IELA",
      "JŪRMALA, BRĪVĪBAS GATVE",
      "RĪGA, BRĪVĪBAS GATVE, KAUT KAS",
    ]) {
      expect(addressTextMatches(wrong, riga), wrong).toBe(false);
    }
    expect(addressTextMatches('TUKUMA NOVADS, SMĀRDES PAGASTS, "HERMAŅI 1"', farm, true)).toBe(true);
    // Tāda pati pilsēta un iela, bet cits novads vai cita māja.
    expect(addressTextMatches("TALSU NOVADS, TUKUMS, RĪGAS IELA", tukums)).toBe(false);
    expect(addressTextMatches("TUKUMA NOVADS, TUKUMS, RĪGAS IELA 77", tukums, true)).toBe(false);
    expect(addressTextMatches("TUKUMA NOVADS, TUKUMS, RĪGAS IELA", tukums, true)).toBe(false);
  });

  it("mājas mezgls: numurs vai nosaukums ar numuru, nekad daļēji", () => {
    expect(isHouseNode("75", tukums)).toBe(true);
    expect(isHouseNode("75A", tukums)).toBe(false);
    expect(isHouseNode('"HERMAŅI 1"', farm)).toBe(true);
    expect(isHouseNode("HERMAŅI", farm)).toBe(false);
    expect(isHouseNode("", { ...riga, houseNo: "" })).toBe(false);
  });
});
