import { describe, expect, it } from "vitest";
import { autoparksNewCarErrors } from "@/lib/iriss-autoparks-new-car";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { applyIrissOrderRangeEdit, irissOrderRangeErrorFor } from "@/lib/iriss-order-range-fields";

describe("Autoparks «Jauns auto»", () => {
  it("tukši lauki drīkst, nepareizi - kļūda pie lauka", () => {
    expect(autoparksNewCarErrors({ vin: "", year: "" })).toEqual({});
    expect(autoparksNewCarErrors({ vin: "wvw zzz1jz xw000001", year: " 2018 " })).toEqual({});
    expect(autoparksNewCarErrors({ vin: "ABCD", year: "Zaļa" })).toEqual({ vin: "VIN: 17 zīmes, bez I, O, Q", year: "Gads: 4 cipari, piem., 2018" });
  });
});

describe("IRISS pasūtījuma cena un gadi", () => {
  const rec = emptyIrissPasutijums("t", "2026-12-26T10:00:00.000Z");
  it("teksts skaitļa vietā un apgriezti gadi - kļūda pie lauka", () => {
    expect(irissOrderRangeErrorFor(applyIrissOrderRangeEdit(rec, "budgetTo", "abc", 1), "budget")).toBe("Cena: jābūt skaitlim.");
    expect(irissOrderRangeErrorFor(applyIrissOrderRangeEdit(rec, "yearFrom", "20", 1), "year")).toContain("jābūt gadam");
    const inverted = applyIrissOrderRangeEdit(applyIrissOrderRangeEdit(rec, "yearFrom", "2022", 1), "yearTo", "2015", 2);
    expect(irissOrderRangeErrorFor(inverted, "year")).toMatch(/nedrīkst būt lielāks/);
    expect(irissOrderRangeErrorFor(applyIrissOrderRangeEdit(rec, "yearFrom", "2018", 1), "year")).toBeNull();
  });
});
