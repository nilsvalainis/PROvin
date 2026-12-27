/**
 * Katrs README lauks joprojām raksta to pašu ieraksta vērtību. Lauku komponentes aizstātas ar reģistratoru:
 * tests «ieraksta» katrā laukā un pārbauda ierakstu tā, kā to pieņem servera PATCH.
 */
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Opt = { value: string; label: string; on: boolean };
type P = { label: string; name?: string; onChange?: (v: string) => void; onFrom?: (v: string) => void; onTo?: (v: string) => void; onPick?: (o: Opt) => void; options?: Opt[]; checked?: boolean; tt?: ReactNode; onClick?: () => void };
const seen = vi.hoisted(() => new Map<string, unknown>());

vi.mock("server-only", () => ({}));
vi.mock("@/components/admin/iriss-order/fields", () => {
  const reg = (p: P) => {
    seen.set(p.label, p);
    if (p.name) seen.set(`${p.name} no-līdz`, p);
    return null;
  };
  return { TextField: reg, AreaField: reg, RangeField: reg, ChoiceField: reg };
});
vi.mock("@/components/admin/ios/ui", async (orig) => ({
  ...(await orig<typeof import("@/components/admin/ios/ui")>()),
  SwitchRow: (p: P) => (seen.set(p.label, p), null),
  Row: (p: P) => (seen.set(String(p.tt), p), null),
}));

import { AdvanceFields, AutoFields, BudgetFields, ClientFields, NeedsFields, NotesFields, TechFields, type IrissOrderFormProps } from "@/components/admin/iriss-order/sections";
import { DzintarzemeTameSection } from "@/components/admin/DzintarzemeTameSection";
import { applyIrissFieldEdit } from "@/lib/iriss-pasutijumi-audit-fields";
import { irissSaveWirePayload } from "@/lib/iriss-pasutijumi-autosave-wire";
import { parseIrissPasutijumsPatchBody } from "@/lib/iriss-pasutijumi-body";
import { applyIrissOrderRangeEdit, applyIrissOrderSpecTextEdit, irissOrderRangeView, isIrissOrderSpecTextKey, type IrissOrderSpecTextKey } from "@/lib/iriss-order-range-fields";
import { emptyIrissPasutijums, type IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";

const ID = "00000000-0000-4000-8000-000000000001";
let rec: IrissPasutijumsRecord;
let now = 1;
/** Tāmei ir savi «Marka un modelis» un «Gads», tāpēc to zīmē atsevišķi. */
let tame = false;

function draw() {
  seen.clear();
  const form: IrissOrderFormProps = {
    rec,
    phoneWarning: null,
    onPatch: (key, value) => {
      rec = isIrissOrderSpecTextKey(String(key)) ? applyIrissOrderSpecTextEdit(rec, key as IrissOrderSpecTextKey, String(value), ++now) : applyIrissFieldEdit(rec, { [key]: value }, ++now);
    },
    onPatchRange: (field, raw) => {
      rec = applyIrissOrderRangeEdit(rec, field, raw, ++now);
    },
    onPatchRecord: (patch) => {
      rec = applyIrissFieldEdit(rec, patch, ++now);
    },
  };
  renderToStaticMarkup(
    tame ? (
      <DzintarzemeTameSection orderId={ID} draft={rec.dzintarzemeTameDraft} orderBrandModel={rec.brandModel} onDraftChange={(next) => form.onPatchRecord({ dzintarzemeTameDraft: next })} />
    ) : (
    <>
      {[AutoFields, BudgetFields, TechFields, NeedsFields, ClientFields, AdvanceFields, NotesFields].map((C, i) => createElement(C as (p: IrissOrderFormProps) => ReactNode, { ...form, key: i }))}
    </>
    ),
  );
}
const get = (label: string) => {
  draw();
  const p = seen.get(label) as P | undefined;
  if (!p) throw new Error(`Nav lauka «${label}»`);
  return p;
};
const type = (label: string, v: string) => get(label).onChange!(v);
const range = (name: string, from: string, to: string) => (get(`${name} no-līdz`).onFrom!(from), get(`${name} no-līdz`).onTo!(to));
const pick = (label: string, option: string) => {
  const p = get(label);
  const o = p.options!.find((x) => x.label === option);
  if (!o) throw new Error(`«${label}» nav izvēles «${option}»`);
  p.onPick!(o);
};
const toggle = (label: string) => (get(label).onChange as unknown as (v: boolean) => void)(true);
/** Ieraksts pēc autosaglabāšanas ķermeņa un servera pārbaudes. */
const saved = () => parseIrissPasutijumsPatchBody(ID, JSON.parse(JSON.stringify(irissSaveWirePayload(rec))))!;

beforeEach(() => {
  tame = false;
  rec = emptyIrissPasutijums(ID, "2026-12-23T08:00:00.000Z");
});

describe("Sadaļu lauki saglabājas tajā pašā ieraksta struktūrā", () => {
  it("auto, budžets un tehniskie dati", () => {
    type("Marka un modelis", "VW Sharan");
    type("Komplektācija", "Highline");
    range("Gads", "2011", "2012");
    range("Nobraukums", "150000", "300000");
    range("Cena", "5000", "9000");
    pick("Budžetā iekļauts", "Viss ar piegādi");
    toggle("Ar PVN atskaitīšanu");
    pick("Degviela", "Dīzelis");
    pick("Degviela", "Hibrīds");
    pick("Ātrumkārba", "Automātiskā");
    pick("Virsbūve", "Minivens");
    pick("Piedziņa", "4×4");
    range("Sēdvietas", "5", "7");
    range("Jauda", "103", "135");
    range("Tilpums", "1600", "2000");
    type("Durvis", "5");
    const out = saved();
    expect(out).toMatchObject({
      brandModel: "VW Sharan", modelExtension: "Highline", productionYears: "2011-2012", maxMileage: "150000-300000", totalBudget: "5000-9000", budgetIncludes: "all",
      dealVat21Required: true, engineType: "Dīzelis, Hibrīds", transmission: "Automāts", bodyType: "Minivens", driveType: "4x4", seatCount: "5-7", powerKw: "103-135", doors: "5",
    });
    expect(irissOrderRangeView(out)).toMatchObject({ budgetFrom: "5000", budgetTo: "9000", yearFrom: "2011", yearTo: "2012", mileageTo: "300000", kwFrom: "103", ccFrom: "1600", ccTo: "2000" });
  });

  it("prasības, krāsas, stāvoklis", () => {
    type("Obligāti", "7 sēdvietas");
    pick("Obligāti: biežākās", "Āķis");
    pick("Vēlams: biežākās", "Webasto");
    pick("Stāvoklis", "Kosmētiski");
    type("Maks. remonts izsolēm, €", "800");
    pick("Pārdevējs", "Dīleri");
    type("Vēlamās krāsas", "Melna");
    type("Nevēlamās krāsas", "Zila");
    type("Salona apdare", "Āda");
    expect(saved()).toMatchObject({
      equipmentRequired: "7 sēdvietas, Āķis", equipmentDesired: "Webasto", damageTolerance: "Kosmētiski", maxRepairCostEur: "800", sellerType: "dealer",
      preferredColors: "Melna", nonPreferredColors: "Zila", interiorFinish: "Āda",
    });
    pick("Stāvoklis", "Kosmētiski");
    expect(rec.damageTolerance).toBe("");
  });

  it("klients, avanss, finansējums, piezīmes", () => {
    type("Vārds, uzvārds", "Jānis Paraugs");
    type("Tālrunis", "+37120000000");
    type("E-pasts", "janis@example.test");
    type("Pasūtījuma datums", "2026-06-09");
    pick("Ātrā summa", "500 €");
    type("Saņemts", "2026-06-10");
    pick("Apmaksas veids", "Skaidra nauda");
    type("Rēķina numurs", "P-1");
    pick("Klienta finansējums", "20 %");
    for (const l of ["Līzings, kredīts", "Obligāta cena ar PVN 21%", "Depozīts (pakalpojuma uzsākšanai)", "EKKI"]) toggle(l);
    rec = { ...rec, internalNotes: "vecā" };
    type("Redzamas līgumā", "Kontakti WhatsApp.");
    type("Iekšējās, līgumā nav", "Zvanīt pēc 17");
    expect(saved()).toMatchObject({
      clientFirstName: "Jānis", clientLastName: "Paraugs", phone: "+37120000000", email: "janis@example.test", orderDate: "2026-06-09",
      advance: { amount: "500", paidAt: "2026-06-10", method: "cash", invoiceNo: "P-1" },
      clientFinancingPercent: 20, dealClientFinancing20: true, dealClientFinancing100: false,
      dealLeasingOrCredit: true, dealVat21Required: true, dealServiceStartDeposit: true, dealEkki: true,
      notes: "Kontakti WhatsApp.", agentNotes: "Zvanīt pēc 17", internalNotes: "",
    });
    type("Cits finansējuma procents", "35");
    expect(saved()).toMatchObject({ clientFinancingPercent: 35, dealClientFinancing20: false });
    pick("Ātrā summa", "Cita summa");
    expect(rec.advance).toMatchObject({ amount: "", invoiceNo: "P-1" });
  });

  it("izmaksu tāme", () => {
    tame = true;
    type("Marka un modelis", "VW Sharan 2.0");
    type("Gads", "2012");
    type("Nobraukums, km", "160 000");
    type("VIN", "PARAUGA-VIN");
    type("Automašīnas cena, €", "8500");
    pick("PVN režīms", "+ PVN 21 %");
    get("Ar roku").onClick!();
    type("Priekšapmaksa, %", "30");
    type("Komisija, €", "900");
    type("No atlikuma, %", "2,5");
    pick("Pievienot", "+ Riepas");
    type("Riepas, €", "120");
    const out = saved().dzintarzemeTameDraft;
    expect(out).toMatchObject({
      tameBrandModel: "VW Sharan 2.0", tameYearStr: "2012", tameMileageStr: "160 000", tameVin: "PARAUGA-VIN", tameAutoPriceStr: "8500", tameApplyVatAuto: true, tameCommissionVariant: "C", tameDepositPercent: 30, tameCommissionManualEurStr: "900", tameCommissionManualPercentStr: "2,5",
    });
    expect(out.tameExtras).toMatchObject([{ label: "Riepas", netStr: "120" }]);
  });

  it("neaiztikts pasūtījums, tikai atverot sadaļas, nemainās", () => {
    const before = JSON.stringify(rec);
    draw();
    expect(JSON.stringify(rec)).toBe(before);
  });
});
