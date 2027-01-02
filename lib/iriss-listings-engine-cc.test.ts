import { describe, expect, it } from "vitest";
import { engineCcFromCardText, engineFromRelayDetail, euroClassOf, hasEuro6Evidence, parseEngineCc, parseEngineClassLiters, titleEngineLiters } from "@/lib/iriss-listings-engine-cc";

describe("tilpuma nolasīšana", () => {
  it("auto lapas teksti un skaitļi", () => {
    expect(parseEngineCc("1,984 ccm")).toBe(1984);
    expect(parseEngineCc("Engine size 1.969 cc")).toBe(1969);
    expect(parseEngineCc("1969 CC")).toBe(1969);
    expect(parseEngineCc(1984)).toBe(1984);
    expect(parseEngineCc("150 Hp (110 kW)")).toBeNull();
    expect(parseEngineCc("")).toBeNull();
  });
  it("eCarsTrade kartīte, Autobid klase, virsraksts", () => {
    expect(engineCcFromCardText("Diesel, 1969 cc 150 Hp (110 kW)")).toBe(1969);
    expect(engineCcFromCardText("150 Hp (110 kW)")).toBeNull();
    expect(parseEngineClassLiters("2.0")).toBe(20);
    expect(parseEngineClassLiters("2,4")).toBe(24);
    expect(titleEngineLiters("V70 2.4 D5")).toBe(24);
    expect(titleEngineLiters("XC60 B5 AWD")).toBeNull();
  });
  it("Euro klase", () => {
    expect(euroClassOf("EURO6")).toBe(6);
    expect(euroClassOf("Euro 5")).toBe(5);
    expect(hasEuro6Evidence("", "V40 D3 Euro 6d-TEMP")).toBe(true);
    expect(hasEuro6Evidence("EURO5", "V40 D3")).toBe(false);
  });
  it("detaļu lapas atbilde: Auto1 ccm un Openlane CylinderCapacity", () => {
    expect(engineFromRelayDetail({ fields: [["Cylinder capacity", "1,984 ccm"]], jsonFields: [] })).toEqual({ engineCc: 1984, emissionStandard: "" });
    expect(engineFromRelayDetail({ jsonFields: [["car.CylinderCapacity", "1969"], ["car.EffluentStandardGroupSearch", "EU6"]] })).toEqual({ engineCc: 1969, emissionStandard: "EU6" });
    expect(engineFromRelayDetail({ item: { ccm: 2400, emissionStandard: "EURO5" } })).toEqual({ engineCc: 2400, emissionStandard: "EURO5" });
  });
});
