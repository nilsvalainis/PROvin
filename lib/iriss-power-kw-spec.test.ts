import { describe, expect, it } from "vitest";
import { migrateIrissCriteria } from "@/lib/iriss-criteria-migrate";
import { irissListingFit, irissOrderFit } from "@/lib/iriss-order-fit";
import { applyIrissOrderRangeEdit, irissOrderRangeView } from "@/lib/iriss-order-range-fields";
import { formatIrissPowerKwSpec, irissPowerKwMatches, parseIrissPowerKwSpec } from "@/lib/iriss-power-kw-spec";
import { emptyIrissPasutijums } from "@/lib/iriss-pasutijumi-types";
import { listingPlatformSearchUrl } from "@/lib/iriss-listings-platform-search";

describe("jaudas parsētājs", () => {
  it.each([
    ["150", [[null, 150]], [null, 150]],
    ["=150", [[150, 150]], [150, 150]],
    ["150 kW", [[150, 150]], [150, 150]],
    ["150-150", [[150, 150]], [150, 150]],
    ["110-150", [[110, 150]], [110, 150]],
    ["110 – 150 kW", [[110, 150]], [110, 150]],
    ["no 150", [[150, null]], [150, null]],
    ["120, 129, 136, 147-149, 158, 162", [[120, 120], [129, 129], [136, 136], [147, 149], [158, 158], [162, 162]], [120, 162]],
    ["120; 129 136", [[120, 120], [129, 129], [136, 136]], [120, 136]],
  ])("«%s»", (raw, ranges, bounds) => expect(parseIrissPowerKwSpec(raw)).toEqual({ ranges, bounds }));

  it.each(["", "ap 150", "150 PS", "200-100", "5"])("«%s» nav šajās formās", (raw) => expect(parseIrissPowerKwSpec(raw)).toBeNull());

  it("atlase ±1 kW", () => {
    const { ranges } = parseIrissPowerKwSpec("120, 147-149")!;
    expect([119, 121, 122, 146, 150, 151, 136].map((kw) => irissPowerKwMatches(kw, ranges, 1))).toEqual([true, true, false, true, true, false, false]);
    expect(formatIrissPowerKwSpec(parseIrissPowerKwSpec("120 ,129;147 - 149")!)).toBe("120, 129, 147-149");
  });
});

describe("jaudas saraksts pasūtījumā", () => {
  const ORDER = { brandModel: "Volvo XC60", powerKw: "120, 129, 136, 147-149, 158" };
  const car = (powerKw: string) => ({ platform: "auto1", countryCode: "DE", title: "Volvo XC60", powerKw });

  it("rāda tikai norādītās jaudas, pārējās paslēpj ar iemeslu «jauda»", () => {
    const fit = irissOrderFit(ORDER);
    expect(fit.kw).toEqual([120, 158]);
    expect(["120", "148", "159"].map((kw) => irissListingFit(fit, car(kw)).states.kw)).toEqual(["ok", "ok", "ok"]);
    expect(irissListingFit(fit, car("140"))).toMatchObject({ kind: "hidden", reasons: ["140 kW"], states: { kw: "bad" } });
  });

  it("ielasei aptverošais diapazons", () => {
    expect(migrateIrissCriteria(ORDER).filters[0]!.kwFrom.value).toBe(120);
    expect(migrateIrissCriteria(ORDER).filters[0]!.kwTo.value).toBe(158);
    expect(new URL(listingPlatformSearchUrl("auto1", ORDER)!).searchParams.get("powerTo")).toBe("159");
  });

  const base = { ...emptyIrissPasutijums("o1", "2026-12-29T00:00:00.000Z"), brandModel: "Volvo XC60" };
  /** Kā formā: katrs taustiņš ir atsevišķa izmaiņa, un lauks rāda saglabāto. */
  const type = (rec: typeof base, field: "kwFrom" | "kwTo", text: string) => {
    let next = applyIrissOrderRangeEdit(rec, field, "", 0);
    for (const ch of text) next = applyIrissOrderRangeEdit(next, field, irissOrderRangeView(next)[field] + ch, 0);
    return next as typeof base;
  };

  it.each(["kwFrom", "kwTo"] as const)("sarakstu var ierakstīt pa burtam laukā %s", (field) => {
    const rec = type(base, field, "120, 129, 147-149");
    expect(irissOrderRangeView(rec)).toMatchObject({ kwFrom: "", kwTo: "", [field]: "120, 129, 147-149" });
    expect(rec.powerKw).toBe("120, 129, 147-149");
    expect(irissOrderFit(JSON.parse(JSON.stringify(rec))).kwList).toEqual([[120, 120], [129, 129], [147, 149]]);
    // Cita lauka labojums sarakstu nenodzēš.
    expect(applyIrissOrderRangeEdit(rec, "yearFrom", "2012", 0).powerKw).toBe("120, 129, 147-149");
    // Parasts skaitlis saraksta vietā.
    expect(applyIrissOrderRangeEdit(rec, field, "150", 0).powerKw).toBe(field === "kwFrom" ? "no 150" : "150");
  });

  it("līdz, no, abi vienādi un «=»", () => {
    expect(irissOrderFit(type(base, "kwTo", "150")).kw).toEqual([null, 150]);
    expect(irissOrderFit(type(base, "kwFrom", "150")).kw).toEqual([150, null]);
    expect(irissOrderFit(type(type(base, "kwFrom", "150"), "kwTo", "150")).kw).toEqual([150, 150]);
    const exact = type(base, "kwTo", "=150");
    expect(irissOrderFit(exact).kw).toEqual([150, 150]);
    expect(exact.powerKw).toBe("150-150");
  });
});
