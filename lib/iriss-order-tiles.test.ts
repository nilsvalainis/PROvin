import { describe, expect, it } from "vitest";
import { irissOrderCarTiles, irissOrderListingsLabel, irissOrderMoneyTiles, irissTileRange, type IrissOrderTile } from "@/lib/iriss-order-tiles";
import { applyIrissOrderRangeEdit } from "@/lib/iriss-order-range-fields";
import { emptyIrissPasutijums, type IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

const AT = "2026-06-09T09:00:00.000Z";
const rec = (patch: Partial<IrissPasutijumsRecord> = {}): IrissPasutijumsRecord => ({ ...emptyIrissPasutijums("x", AT), ...patch });
const full = (patch: Partial<IrissPasutijumsRecord> = {}) =>
  rec({
    clientFirstName: "Jānis", clientLastName: "Paraugs", phone: "+37120000000", orderDate: "2026-06-09",
    brandModel: "VW Sharan", modelExtension: "Highline", productionYears: "2011-2012", totalBudget: "9000", maxMileage: "150000-300000", powerKw: "103-135",
    engineType: "Dīzelis", transmission: "Automāts", bodyType: "Minivens", nonPreferredColors: "Zila, balta", damageTolerance: "Bez bojājumiem",
    equipmentRequired: "7 sēdvietas", equipmentDesired: "Āķis", notes: "Kontakti WhatsApp.",
    advance: { amount: "200", paidAt: "2026-06-09", method: "cash", invoiceNo: "" },
    ...patch,
  });
const plain = (t: string) => t.replace(/\u00a0/g, " ").replace(/\u2060/g, "");
const by = (tiles: IrissOrderTile[]) => Object.fromEntries(tiles.map((t) => [t.id, { main: plain(t.main), sub: plain(t.sub), missing: t.missing }]));
const car = (r: IrissPasutijumsRecord) => by(irissOrderCarTiles(r));
const money = (r: IrissPasutijumsRecord) => by(irissOrderMoneyTiles(r));
const allMissing = (r: IrissPasutijumsRecord) => [...irissOrderCarTiles(r), ...irissOrderMoneyTiles(r)].flatMap((t) => t.missing);

describe("Pasūtījuma kartītes: vērtības", () => {
  it("auto kartītes rāda to pašu, ko makets", () => {
    const t = car(full());
    expect(t.auto).toEqual({ main: "VW Sharan", sub: "Highline, 2011-2012", missing: [] });
    expect(t.budget).toEqual({ main: "līdz 9 000 €", sub: "Nav norādīts, kas iekļauts", missing: [] });
    expect(t.mileage!.main).toBe("150 000-300 000 km");
    expect(t.tech).toEqual({ main: "Dīzelis", sub: "Automātiskā, Minivens, 103-135 kW", missing: [] });
    expect(t.needs).toEqual({ main: "7 sēdvietas", sub: "Vēlams: Āķis", missing: [] });
    expect(t.condition).toMatchObject({ main: "Bez bojājumiem", sub: "Ne zila, balta" });
  });

  it("klients un nauda", () => {
    const t = money(full());
    expect(t.client).toMatchObject({ main: "Jānis Paraugs", sub: "Pasūtīts 09.06.2026" });
    expect(t.advance).toMatchObject({ main: "200 €", sub: "Saņemts 09.06.2026" });
    expect(t.total).toMatchObject({ main: "1 439,90 €", sub: "Komisija 1 190,00 €, bez auto" });
    expect(t.notes!.main).toBe("Kontakti WhatsApp.");
  });

  it("iekšējās piezīmes atzīmētas kā iekšējas, PVN un finansējums redzami", () => {
    const r = full({ agentNotes: "Zvanīt pēc 17", dealVat21Required: true, budgetIncludes: "all", clientFinancingPercent: 20 });
    expect(money(r).notes!.sub).toBe("Iekšēji: Zvanīt pēc 17");
    expect(money(r).advance!.sub).toBe("Saņemts 09.06.2026, Finansējums 20 %");
    expect(car(r).budget!.sub).toBe("Viss ar piegādi, ar PVN");
  });

  it("nesaprotams vecais teksts nepazūd", () => {
    const t = car(full({ engineType: "Dīzelis, Petrol 184x", totalBudget: "pēc vienošanās", productionYears: "jauns" }));
    expect(`${t.tech!.main} ${t.tech!.sub}`).toContain("Dīzelis");
    expect(t.budget!.main).toContain("pēc vienošanās");
    expect(t.auto!.sub).toContain("jauns");
  });

  it("nepabeigts vai nederīgs skaitlis rādās, kā ierakstīts", () => {
    const r = applyIrissOrderRangeEdit(full({ productionYears: "" }), "yearFrom", "20", 1);
    expect(car(r).auto!.sub).toBe("Highline, no 20");
  });

  it("diapazoni un sludinājumu skaits latviski", () => {
    expect(plain(irissTileRange("", "9000", "€"))).toBe("līdz 9 000 €");
    expect(irissTileRange("2015", "", "", false)).toBe("no 2015");
    expect(irissTileRange("2015", "2015", "", false)).toBe("2015");
    expect(irissTileRange("", "")).toBe("");
    expect([0, 1, 2, 11, 21, 25].map(irissOrderListingsLabel)).toEqual([
      "Meklēt sludinājumus", "Skatīt 1 sludinājumu", "Skatīt 2 sludinājumus", "Skatīt 11 sludinājumus", "Skatīt 21 sludinājumu", "Skatīt 25 sludinājumus",
    ]);
  });
});

describe("Pasūtījuma kartītes: «Trūkst» tikai vajadzīgajam", () => {
  it("minivenam trūkst sēdvietu, sedanam nē", () => {
    expect(car(full()).seats!.missing).toEqual(["sēdvietas"]);
    expect(car(full({ bodyType: "Sedans" })).seats!.missing).toEqual([]);
    expect(car(full({ seatCount: "7" })).seats).toEqual({ main: "7", sub: "", missing: [] });
  });

  it("rēķins trūkst tikai, ja ir avanss", () => {
    expect(money(full()).invoice!.missing).toEqual(["rēķina numurs"]);
    expect(money(full({ advance: undefined })).invoice!.missing).toEqual([]);
    expect(money(full({ advance: { amount: "200", paidAt: "", method: "", invoiceNo: "P-1" } })).invoice).toMatchObject({ main: "P-1", missing: [] });
  });

  it("avanss vajadzīgs, kad rezervēts; meklējot - nē", () => {
    const none = { advance: undefined, seatCount: "7" };
    expect(allMissing(full(none))).toEqual([]);
    expect(allMissing(full({ ...none, listStatus: "reserved" }))).toEqual(["avanss"]);
  });

  it("daļējam nosauc tieši tos laukus, kuru nav", () => {
    const r = rec({ brandModel: "Volvo XC60", totalBudget: "25000", engineType: "Dīzelis", clientFirstName: "Anna" });
    expect(allMissing(r)).toEqual(["gads", "nobraukums", "ātrumkārba", "virsbūve", "tālrunis"]);
  });

  it("vēlmes, stāvoklis, piezīmes un e-pasts nekad nav «Trūkst»", () => {
    const lost = allMissing(rec());
    expect(lost).toEqual(["marka", "gads", "budžets", "nobraukums", "degviela", "ātrumkārba", "virsbūve", "vārds", "tālrunis"]);
  });

  it("pēc rezervācijas meklēšanas kritēriji vairs netrūkst; neaktīvam un miskastē netrūkst nekā", () => {
    expect(allMissing(rec({ listStatus: "completed", clientFirstName: "Anna", phone: "+37120000000" }))).toEqual([]);
    expect(allMissing(rec({ listStatus: "inactive" }))).toEqual([]);
    expect(allMissing(rec({ deletedAt: AT }))).toEqual([]);
  });
});
