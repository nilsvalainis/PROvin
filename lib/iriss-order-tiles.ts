/**
 * IRISS pasūtījuma pārskata kartītes (makets 23.12.2026): ko rāda katra kartīte, kas trūkst un kur ved pieskāriens.
 * Tīra loģika - tikai lasa ierakstu.
 */

import { computeDzintarzemeTame } from "@/lib/dzintarzeme-tame-calculator";
import { formatIrissAdvanceDateLv, irissAdvanceMethodLabel, parseIrissAdvanceAmount } from "@/lib/iriss-advance";
import { irissEffectiveClientFinancingPercent } from "@/lib/iriss-client-financing";
import { irissMergedInternalNotes } from "@/lib/iriss-order-completion";
import { irissOrderRangeView } from "@/lib/iriss-order-range-fields";
import { IRISS_SPEC_MULTI_OPTIONS, irissSpecMultiCustom, irissSpecMultiGroups, type IrissSpecMultiKind } from "@/lib/iriss-order-spec-selects";
import { irissOrderStage } from "@/lib/iriss-order-stage";
import { seatsRange } from "@/lib/iriss-order-steps";
import { formatIrissListPhoneText, irissListBudgetText } from "@/lib/iriss-pasutijumi-list-view";
import type { IrissOrderStageSignals, IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";
import type { IrissTameCommissionRates } from "@/lib/iriss-tame-commission";
import { formatTameEur, irissTameInputFromDraft } from "@/lib/iriss-tame-view";

/** Sadaļas, ko atver kartītes un rindas (telefonā apakšlapa, datorā panelis blakus). */
export const IRISS_ORDER_SECTION_TITLE = {
  auto: "Auto",
  budget: "Budžets",
  tech: "Tehniskie dati",
  needs: "Prasības un krāsas",
  client: "Klients",
  advance: "Avanss un finansējums",
  tame: "Izmaksu tāme",
  notes: "Piezīmes",
  links: "Sludinājumu saites",
  status: "Statuss un vēsture",
} as const;

export type IrissOrderSection = keyof typeof IRISS_ORDER_SECTION_TITLE;

export function isIrissOrderSection(v: unknown): v is IrissOrderSection {
  return typeof v === "string" && Object.hasOwn(IRISS_ORDER_SECTION_TITLE, v);
}

export type IrissOrderTile = {
  id: string;
  label: string;
  section: IrissOrderSection;
  /** Lauks sadaļā, līdz kuram aizritināt (`data-field`). */
  field: string;
  /** Galvenā vērtība; tukšs - rāda «Trūkst» vai `none`. */
  main: string;
  sub: string;
  /** Tiešām vajadzīgie lauki, kas nav aizpildīti. */
  missing: string[];
  /** Teksts, ja vērtības nav un tā nav obligāta. */
  none: string;
  wide?: boolean;
};

const NBSP = "\u00a0";
const clean = (v: string | undefined) => {
  const t = (v ?? "").trim();
  return t === "-" ? "" : t;
};
const lower = (v: string) => v.toLocaleLowerCase("lv");
const thousands = (v: string) => (/^\d+$/.test(v) ? v.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP) : v);
const nbsp = (v: string) => v.replace(/ (?=\d{3}(?!\d)|€|km|kW|%)/g, NBSP);

/** «150 000-300 000 km», «līdz 9 000 €», «no 2015». Nesaprotams teksts paliek, kā ierakstīts. */
export function irissTileRange(from: string, to: string, unit = "", group = true): string {
  const f = group ? thousands(from.trim()) : from.trim();
  const t = group ? thousands(to.trim()) : to.trim();
  const u = unit ? `${NBSP}${unit}` : "";
  // Īsu diapazonu («103-135 kW») pēc defises nepārnes jaunā rindā; garu drīkst.
  if (f && t) return f === t ? `${f}${u}` : `${f}-${f.length + t.length <= 8 ? "\u2060" : ""}${t}${u}`;
  if (t) return `līdz ${t}${u}`;
  if (f) return `no ${f}${u}`;
  return "";
}

export function irissTileDate(ymd: string | undefined): string {
  return formatIrissAdvanceDateLv(ymd ?? "");
}

/** «Automātiskā», «Dīzelis, Hibrīds»; čipiem nesaprotamais teksts paliek beigās. */
export function irissTileSpec(kind: IrissSpecMultiKind, raw: string): string {
  const groups = irissSpecMultiGroups(kind, raw);
  const labels = IRISS_SPEC_MULTI_OPTIONS[kind].filter((o) => groups.includes(o.group)).map((o) => o.label);
  return [...labels, irissSpecMultiCustom(kind, raw)].filter(Boolean).join(", ");
}

export function irissOrderClientName(rec: Pick<IrissPasutijumsRecord, "clientFirstName" | "clientLastName">): string {
  return [rec.clientFirstName, rec.clientLastName].map((x) => x.trim()).filter(Boolean).join(" ");
}

/** Rindas «Sludinājumi» vērtība: «25», «3 jauni no 25», «1 jauns». */
export function irissOrderListingsLabel(total: number, fresh: number): string {
  if (total <= 0) return "";
  if (fresh <= 0) return String(total);
  const word = fresh % 10 === 1 && fresh % 100 !== 11 ? "jauns" : "jauni";
  return fresh >= total ? `${fresh} ${word}` : `${fresh} ${word} no ${total}`;
}

/**
 * Kas vajadzīgs šajā posmā: meklēšanas kritēriji - kamēr meklē vai piedāvā; avanss - kad rezervēts vai ceļā;
 * rēķina numurs - tikai, ja ir avanss; klients - vienmēr. Neaktīvam pasūtījumam netrūkst nekā.
 */
export function irissOrderNeeds(rec: IrissPasutijumsRecord, signals?: IrissOrderStageSignals | null) {
  const stage = irissOrderStage(rec, signals);
  const active = stage !== "inactive" && !clean(rec.deletedAt);
  const hasAdvance = parseIrissAdvanceAmount(rec.advance?.amount ?? "") > 0 || Boolean(clean(rec.advance?.paidAt));
  const bodies = irissSpecMultiGroups("body", rec.bodyType);
  return {
    search: active && (stage === "searching" || stage === "offered"),
    /** Sēdvietu skaits izšķir tikai minivenam un mikroautobusam. */
    seats: active && (stage === "searching" || stage === "offered") && bodies.some((b) => b === "mpv" || b === "van_bus"),
    client: active,
    advance: active && (stage === "reserved" || stage === "transit"),
    invoice: active && hasAdvance,
  };
}

const need = (on: boolean, pairs: Array<[string, string]>) => (on ? pairs.filter(([, v]) => !v).map(([label]) => label) : []);

export function irissOrderCarTiles(rec: IrissPasutijumsRecord, signals?: IrissOrderStageSignals | null): IrissOrderTile[] {
  const r = irissOrderRangeView(rec);
  const needs = irissOrderNeeds(rec, signals);
  const years = irissTileRange(r.yearFrom, r.yearTo, "", false) || clean(rec.productionYears);
  const km = irissTileRange(r.mileageFrom, r.mileageTo, "km") || clean(rec.maxMileage);
  const budget = irissTileRange(r.budgetFrom, r.budgetTo, "€") || (clean(rec.totalBudget) ? nbsp(irissListBudgetText(rec.totalBudget)) : "");
  const seats = seatsRange(clean(rec.seatCount));
  const fuel = irissTileSpec("fuel", rec.engineType);
  const gearbox = irissTileSpec("gearbox", rec.transmission);
  const body = irissTileSpec("body", rec.bodyType);
  const tech = [
    fuel,
    gearbox,
    body,
    irissTileRange(r.kwFrom, r.kwTo, "kW") || clean(rec.powerKw),
    irissTileRange(r.ccFrom, r.ccTo, "cm³"),
    irissTileSpec("drive", rec.driveType),
    clean(rec.doors) ? `${clean(rec.doors)} durvis` : "",
  ].filter(Boolean);
  const includes = rec.budgetIncludes === "all" ? "Viss ar piegādi" : rec.budgetIncludes === "car" ? "Tikai auto" : "";
  const repair = clean(rec.maxRepairCostEur);
  return [
    {
      id: "auto", label: "Auto", section: "auto", field: "brand", none: "Nav norādīts",
      main: clean(rec.brandModel), sub: [clean(rec.modelExtension), years].filter(Boolean).join(", "),
      missing: need(needs.search, [["marka", clean(rec.brandModel)], ["gads", years]]),
    },
    {
      id: "budget", label: "Budžets", section: "budget", field: "budget", none: "Nav norādīts", main: budget,
      sub: [includes || (budget ? "Nav norādīts, kas iekļauts" : ""), rec.dealVat21Required ? "ar PVN" : ""].filter(Boolean).join(", "),
      missing: need(needs.search, [["budžets", budget]]),
    },
    { id: "mileage", label: "Nobraukums", section: "auto", field: "mileage", none: "Nav norādīts", main: km, sub: "", missing: need(needs.search, [["nobraukums", km]]) },
    {
      id: "tech", label: "Tehniski", section: "tech", field: "fuel", none: "Nav norādīts", main: tech[0] ?? "", sub: tech.slice(1).join(", "),
      missing: need(needs.search, [["degviela", fuel], ["ātrumkārba", gearbox], ["virsbūve", body]]),
    },
    {
      id: "needs", label: "Obligāti", section: "needs", field: "required", none: "Nav", wide: true, main: clean(rec.equipmentRequired),
      sub: clean(rec.equipmentDesired) ? `Vēlams: ${clean(rec.equipmentDesired)}` : "", missing: [],
    },
    {
      id: "condition", label: "Stāvoklis", section: "needs", field: "condition", none: "Nav norādīts", main: clean(rec.damageTolerance),
      sub: [
        clean(rec.preferredColors),
        clean(rec.nonPreferredColors) ? `Ne ${lower(clean(rec.nonPreferredColors))}` : "",
        clean(rec.interiorFinish) ? `Salons: ${lower(clean(rec.interiorFinish))}` : "",
        repair ? `Remonts līdz ${thousands(repair)}${NBSP}€` : "",
        rec.sellerType === "dealer" ? "Dīleri" : rec.sellerType === "any" ? "Arī privāti" : "",
      ].filter(Boolean).join(". "),
      missing: [],
    },
    { id: "seats", label: "Sēdvietas", section: "tech", field: "seats", none: "Nav norādīts", main: seats.to ? irissTileRange(seats.from, seats.to) : seats.from, sub: "", missing: need(needs.seats, [["sēdvietas", clean(rec.seatCount)]]) },
  ];
}

export function irissOrderMoneyTiles(
  rec: IrissPasutijumsRecord,
  signals?: IrissOrderStageSignals | null,
  rates?: IrissTameCommissionRates,
): IrissOrderTile[] {
  const needs = irissOrderNeeds(rec, signals);
  const name = irissOrderClientName(rec);
  const phone = formatIrissListPhoneText(rec.phone);
  const amountNum = parseIrissAdvanceAmount(rec.advance?.amount ?? "");
  const amount = amountNum > 0 ? nbsp(formatTameEur(amountNum).replace(",00", "")) : "";
  const paid = irissTileDate(rec.advance?.paidAt);
  const invoice = clean(rec.advance?.invoiceNo);
  const financing = irissEffectiveClientFinancingPercent(rec);
  const tame = computeDzintarzemeTame(irissTameInputFromDraft(rec.dzintarzemeTameDraft, rec.brandModel), rates);
  const notes = clean(rec.notes);
  const internal = irissMergedInternalNotes(rec).trim();
  const ordered = irissTileDate(rec.orderDate);
  return [
    {
      id: "client", label: "Klients", section: "client", field: name || !phone ? "name" : "phone", none: "Nav norādīts", main: name || phone, sub: ordered ? `Pasūtīts ${ordered}` : "",
      missing: need(needs.client, [["vārds", name], ["tālrunis", phone]]),
    },
    {
      id: "advance", label: "Avanss", section: "advance", field: "amount", none: "Nav", main: amount,
      sub: [paid ? `Saņemts ${paid}` : amount ? "Nav saņemts" : "", financing > 0 ? `Finansējums ${financing}${NBSP}%` : ""].filter(Boolean).join(", "),
      missing: need(needs.advance || Boolean(paid && needs.client), [["avanss", amount]]),
    },
    {
      id: "invoice", label: "Rēķins", section: "advance", field: "invoice", none: "Nav", main: invoice, sub: irissAdvanceMethodLabel(rec.advance?.method ?? ""),
      missing: need(needs.invoice, [["rēķina numurs", invoice]]),
    },
    {
      id: "total", label: "Kopā klientam", section: "tame", field: "", none: "Nav", main: nbsp(formatTameEur(tame.galaSumma)),
      sub: `Komisija ${nbsp(formatTameEur(tame.commissionNet))}${tame.autoCena > 0 ? "" : ", bez auto"}`, missing: [],
    },
    { id: "notes", label: "Piezīmes", section: "notes", field: "notes", none: "Nav", wide: true, main: notes, sub: internal ? `Iekšēji: ${internal}` : "", missing: [] },
  ];
}

/* ---- Pārskata rindas: tās pašas vērtības īsāk, tukšo nerāda, trūkstošais vienā rindā ---- */

export type IrissOrderLine = {
  id: string;
  /** Lasītājam un ekrāna lasītājam; `bare` rindā redzama tikai vērtība. */
  label: string;
  text: string;
  sub: string;
  section: IrissOrderSection;
  field: string;
  bare: boolean;
};
export type IrissOrderGap = { label: string; section: IrissOrderSection; field: string };

/** «Automātiskā» -> «automātiskā»; «103-135 kW», «4x4», «SUV» paliek. */
const lowerFirst = (v: string) => (/^\p{Lu}\p{Ll}/u.test(v) ? v.charAt(0).toLocaleLowerCase("lv") + v.slice(1) : v);
const upperFirst = (v: string) => v.charAt(0).toLocaleUpperCase("lv") + v.slice(1);
const list = (...parts: string[]) => parts.filter(Boolean).join(", ");

const GAP_FIELD: Record<string, string> = {
  marka: "brand", gads: "year", nobraukums: "mileage", budžets: "budget", degviela: "fuel", ātrumkārba: "gearbox", virsbūve: "body", sēdvietas: "seats", vārds: "name", tālrunis: "phone", avanss: "amount",
  "rēķina numurs": "invoice",
};
const EMPTY_LABEL: Record<string, string> = { needs: "Prasības", condition: "Stāvoklis un krāsas", seats: "Sēdvietas", advance: "Avanss un finansējums", notes: "Piezīmes", tech: "Tehniskie dati", mileage: "Nobraukums", budget: "Budžets" };

/** «150 000-300 000 km» -> «150-300 tūkst. km»: rindai jāietilpst vienā rindiņā. */
const shortKm = (v: string) => v.replace(/^(\d+)\u00a0000-\u2060?(\d+)\u00a0000\u00a0km$/, `$1-\u2060$2${NBSP}tūkst.${NBSP}km`);

/** Kritēriji 2-4 īsās rindās: «2018-2021, līdz 150 000 km», «Dīzelis, automātiskā, universālis», «Obligāti: āķis», «Bez bojājumiem». */
export function irissOrderCriteriaLines(tiles: readonly IrissOrderTile[]): IrissOrderLine[] {
  const t = Object.fromEntries(tiles.map((x) => [x.id, x])) as Record<string, IrissOrderTile>;
  const line = (id: string, text: string, sub = ""): IrissOrderLine => ({ id, label: t[id]!.label, text, sub, section: t[id]!.section, field: t[id]!.field, bare: true });
  const tech = [t.tech!.main, ...t.tech!.sub.split(", ")].filter(Boolean).map((x) => x.replace("Automātiskā", "Automāts"));
  const seats = t.seats!.main ? `${t.seats!.main}${NBSP}sēdvietas` : "";
  const condition = [t.condition!.main, ...t.condition!.sub.split(". ")].filter(Boolean);
  return [
    // Auto rinda ir vienmēr - pa to labo marku un gadus.
    line("auto", upperFirst(list(t.auto!.sub, shortKm(t.mileage!.main))) || t.auto!.main || "Auto nav norādīts"),
    ...(tech.length || seats ? [line("tech", upperFirst(list(...tech.map((x, i) => (i ? lowerFirst(x) : x)), seats)))] : []),
    ...(t.needs!.main || t.needs!.sub ? [line("needs", t.needs!.main ? `Obligāti: ${lowerFirst(t.needs!.main)}` : t.needs!.sub, t.needs!.main ? t.needs!.sub : "")] : []),
    ...(condition.length ? [line("condition", upperFirst(list(...condition.map((x, i) => (i ? lowerFirst(x) : x)))))] : []),
  ];
}

/** Klients un nauda: nosaukums pa kreisi, vērtība pa labi. Avanss un rēķins ir vienā rindā. */
export function irissOrderMoneyLines(tiles: readonly IrissOrderTile[], hasCarPrice: boolean): IrissOrderLine[] {
  const t = Object.fromEntries(tiles.map((x) => [x.id, x])) as Record<string, IrissOrderTile>;
  const line = (id: string, label: string, text: string, sub = ""): IrissOrderLine => ({ id, label, text, sub, section: t[id]!.section, field: t[id]!.field, bare: false });
  const inc = t.budget!.sub.replace("Nav norādīts, kas iekļauts", "").replace(/^, /, "");
  const advance = t.advance!;
  return [
    line("client", "Klients", t.client!.main || "Nav norādīts"),
    ...(t.budget!.main ? [line("budget", "Budžets", t.budget!.main, inc)] : []),
    ...(advance.main || advance.sub || t.invoice!.main ? [line("advance", "Avanss", advance.main || "Nav", list(advance.sub, t.invoice!.main ? `rēķins ${t.invoice!.main}` : "", lowerFirst(t.invoice!.sub)))] : []),
    hasCarPrice ? line("total", "Kopā klientam", t.total!.main, t.total!.sub) : line("total", "Izmaksu tāme", "Nav"),
    ...(t.notes!.main || t.notes!.sub ? [{ ...line("notes", "Piezīmes", [t.notes!.main, t.notes!.sub].filter(Boolean).join(" ")), bare: true }] : []),
  ];
}

/** Rinda «Trūkst: ...» un lapa «Papildināt»: vispirms vajadzīgais, tad tukšie lauki, kuriem savas rindas pārskatā nav. */
export function irissOrderGaps(tiles: readonly IrissOrderTile[]): { missing: IrissOrderGap[]; empty: IrissOrderGap[] } {
  const missing = tiles.flatMap((t) => t.missing.map((label) => ({ label: upperFirst(label), section: t.section, field: GAP_FIELD[label] ?? t.field })));
  const empty = tiles.filter((t) => EMPTY_LABEL[t.id] && !t.main && !t.sub && t.missing.length === 0).map((t) => ({ label: EMPTY_LABEL[t.id]!, section: t.section, field: t.field }));
  return { missing, empty };
}
