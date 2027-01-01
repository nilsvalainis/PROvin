import { describe, expect, it } from "vitest";
import { collectEngineOilChangeRows } from "@/lib/oil-change-intervals";

/** Opel, 02.01.2027: «Sensor Motoröldruck ersetzen» tika skaitīts kā dzinēja eļļas maiņa. */
describe("eļļas spiediena devējs nav eļļas maiņa", () => {
  const rows = (works: string) => [{ date: "17.12.2019", odometer: "123841", location: "", works }];
  it.each(["Sensor Motoröldruck ersetzen", "Motoröldrucksensor ersetzen", "Motoröldruckschalter ersetzt", "Engine oil pressure sensor replaced", "Dzinēja eļļas spiediena devēja maiņa", "Sensor Motoröldruck ersetzen\nBremsflüssigkeitswechsel\n5.\nInspektion"])("%s", (w) => {
    expect(collectEngineOilChangeRows(rows(w))).toHaveLength(0);
  });
  it("īsta maiņa blakus devējam paliek", () => {
    expect(collectEngineOilChangeRows(rows("Sensor Motoröldruck ersetzen\nMotorölwechsel"))).toHaveLength(1);
    expect(collectEngineOilChangeRows(rows("Motoröl und Filter ersetzt"))).toHaveLength(1);
  });
});
