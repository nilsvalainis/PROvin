import { describe, expect, it } from "vitest";
import { applyListingDismissPatch, normalizeDismissedView, parseDismissPatches, type IrissListingDismissedEntry } from "@/lib/iriss-listings-dismiss";
import { irissNederSuggestion } from "@/lib/iriss-neder-iemesli";

const AT = "2026-12-24T10:00:00.000Z";
const entry = (id: string, orderId: string | undefined, reason?: IrissListingDismissedEntry["reason"]): IrissListingDismissedEntry => ({
  id,
  at: AT,
  ...(orderId ? { orderId } : {}),
  ...(reason ? { reason } : {}),
});

describe("Neder iemesli: ieteikums pēc trim vienādiem", () => {
  it("pēc trim vienādiem iemesliem vienā pasūtījumā iesaka labot kritēriju", () => {
    const s = irissNederSuggestion([entry("a", "o1", "price"), entry("b", "o1", "price"), entry("c", "o1", "price")], "o1");
    expect(s).toMatchObject({ reason: "price", count: 3, text: "3 auto neder cenas dēļ", action: "Labot budžetu", section: "budget", field: "budget" });
  });

  it("diviem vienādiem vēl nav ieteikuma", () => {
    expect(irissNederSuggestion([entry("a", "o1", "km"), entry("b", "o1", "km")], "o1")).toBeNull();
  });

  it("citu pasūtījumu un vecie ieraksti bez iemesla neskaita", () => {
    const rows = [entry("a", "o1", "km"), entry("b", "o2", "km"), entry("c", "o2", "km"), entry("d", undefined), entry("e", "o1"), entry("f", "o1", "km")];
    expect(irissNederSuggestion(rows, "o1")).toBeNull();
    expect(irissNederSuggestion([...rows, entry("g", "o1", "km")], "o1")).toMatchObject({ reason: "km", count: 3, section: "auto", field: "mileage" });
  });

  it("dažādi iemesli neveido ieteikumu; uzvar biežākais", () => {
    expect(irissNederSuggestion([entry("a", "o1", "km"), entry("b", "o1", "price"), entry("c", "o1", "color")], "o1")).toBeNull();
    const rows = [...["a", "b", "c"].map((id) => entry(id, "o1", "color")), ...["d", "e", "f", "g"].map((id) => entry(id, "o1", "damage"))];
    expect(irissNederSuggestion(rows, "o1")).toMatchObject({ reason: "damage", count: 4 });
  });

  it.each([
    ["damage", "Labot stāvokli", "condition"],
    ["equipment", "Labot prasības", "required"],
    ["color", "Labot krāsas", "condition"],
  ] as const)("%s ved uz %s", (reason, action, field) => {
    const s = irissNederSuggestion(["a", "b", "c"].map((id) => entry(id, "o1", reason)), "o1");
    expect(s).toMatchObject({ action, section: "needs", field });
  });
});

describe("Neder iemesli: glabāšana saderīga ar esošajiem ierakstiem", () => {
  it("vecs ieraksts bez iemesla paliek tāds pats", () => {
    const old = { version: 1, updatedAt: AT, entries: [{ id: "x1", platform: "auto1", externalId: "9", at: AT }] };
    expect(normalizeDismissedView(old).entries).toEqual([{ id: "x1", platform: "auto1", externalId: "9", at: AT }]);
  });

  it("noraidīšana bez iemesla neraksta jaunus laukus", () => {
    const next = applyListingDismissPatch([], { hidden: true, id: "x1" }, AT);
    expect(next).toEqual([{ id: "x1", at: AT }]);
  });

  it("iemeslu un pasūtījumu saglabā, atkārtota noraidīšana bez iemesla to neizdzēš", () => {
    const a = applyListingDismissPatch([], { hidden: true, id: "x1", orderId: "o1", reason: "price" }, AT);
    expect(a).toEqual([{ id: "x1", at: AT, orderId: "o1", reason: "price" }]);
    expect(applyListingDismissPatch(a, { hidden: true, id: "x1" }, AT)).toEqual(a);
  });

  it("iemeslu var nomainīt un noņemt ar tukšu virkni, noraidījums paliek", () => {
    const a = applyListingDismissPatch([], { hidden: true, id: "x1", orderId: "o1", reason: "price" }, AT);
    expect(applyListingDismissPatch(a, { hidden: true, id: "x1", reason: "km" }, AT)[0]).toMatchObject({ reason: "km", orderId: "o1" });
    const cleared = applyListingDismissPatch(a, { hidden: true, id: "x1", reason: "" }, AT);
    expect(cleared).toEqual([{ id: "x1", at: AT, orderId: "o1" }]);
  });

  it("atsaukšana izņem ierakstu kopā ar iemeslu", () => {
    const a = applyListingDismissPatch([], { hidden: true, id: "x1", orderId: "o1", reason: "price" }, AT);
    expect(applyListingDismissPatch(a, { hidden: false, id: "x1" }, AT)).toEqual([]);
  });

  it("nezināms iemesls tiek ignorēts, ne saglabāts", () => {
    const [p] = parseDismissPatches({ id: "x1", hidden: true, reason: "nezinams", orderId: "o1" });
    expect(p).toEqual({ id: "x1", hidden: true, orderId: "o1" });
    expect(normalizeDismissedView({ entries: [{ id: "x1", reason: "nezinams", at: AT }] }).entries).toEqual([{ id: "x1", at: AT }]);
  });

  it("tukša iemesla virkne PATCH ķermenī paliek kā «noņemt»", () => {
    expect(parseDismissPatches({ id: "x1", hidden: true, reason: "" })[0]).toMatchObject({ reason: "" });
  });
});
