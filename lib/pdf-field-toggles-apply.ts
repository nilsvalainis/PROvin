/**
 * Lauku / rindu PDF slēdžu pielietošana avotu blokiem klienta PDF būvē (`lib/pdf-field-toggles.ts`).
 * Atslēgu nosaukumi (`PDF_FIELD_ROWS`, `PDF_FIELD_GROUPS`) ir vienīgais avots gan admin UI, gan šim failam.
 */
import type { WorkspaceSourceBlocks, VendorAvotuBlockState, VinRegistryBlockState } from "@/lib/admin-source-blocks";
import { emptyCsddPreviousInspectionBlock } from "@/lib/csdd-extended-parse";
import type { ThecarapiPdfHide } from "@/lib/vin-scan/thecarapi-fields";
import {
  blankPdfFields,
  filterPdfRows,
  hasPdfTogglesFor,
  pdfFieldOn,
  pdfFieldValuesWithPrefix,
  pdfRowKey,
  type PdfFieldToggles,
  type PdfFieldValues,
} from "@/lib/pdf-field-toggles";
import type { CarfaxReport } from "@/lib/carfax-report";
import type { TirgusPriceHistoryRow } from "@/lib/adify-listing-history";

/** Tabulu rindu prefiksi (`<prefikss>#<paraksts>`). */
export const PDF_FIELD_ROWS = {
  csddMileage: "csdd:mileage",
  csddTa: "csdd:ta",
  csddOwners: "csdd:owners",
  arMileage: "auto_records:mileage",
  arWorks: "auto_records:works",
  arEquipment: "auto_records:equipment",
  ccChecks: "cc_vin:checks",
  ccMileage: "cc_vin:mileage",
  ccDamages: "cc_vin:damages",
  ccInsurance: "cc_vin:insurance",
  ccBrands: "cc_vin:brands",
  ccTitles: "cc_vin:titles",
  ccSales: "cc_vin:sales",
  ccServices: "cc_vin:services",
  ccSpecs: "cc_vin:specs",
  /** TheCarApi izsoles ieraksts: `cc_vin:tca#<site>:<id>` (paraksts = ieraksta atslēga, ne saturs). */
  ccTca: "cc_vin:tca",
  ltabRows: "ltab:rows",
  tirgusPrice: "tirgus:price",
} as const;

/** Vendoru / reģistru / ASV rindu prefikss: `<bloks>:<tabula>`. */
export function pdfRowsPrefix(block: string, table: string): string {
  return `${block}:${table}`;
}

/** Grupas (apakšsadaļas) atslēgas. */
export const PDF_FIELD_GROUPS = {
  csddPrevInspection: "csdd:prevInspection",
  csddTaHistory: "csdd:taHistory",
  csddOwners: "csdd:ownersHistory",
  ccServices: "cc_vin:services",
  ccSpecs: "cc_vin:specs",
} as const;

/** TheCarApi ieraksta (izsoles) atslēga. */
export function pdfTcaRecordKey(site: string, id: string): string {
  return `${PDF_FIELD_ROWS.ccTca}#${site}:${id}`;
}

/**
 * TheCarApi ieraksta sadaļas atslēga klienta PDF kartītē: `sale`, `condition`, `prices` (faktu saraksti),
 * `damages`, `photos` (+ modeļa sadaļas `THECARAPI_PDF_SECTIONS`).
 */
export function pdfTcaSectionKey(site: string, id: string, section: string): string {
  return `cc_vin:tca:${site}:${id}:sec.${section}`;
}

/** TheCarApi ieraksta vienas faktu rindas atslēga sadaļā (`sale|Pārdevējs`). */
export function pdfTcaRowKey(site: string, id: string, section: string, label: string): string {
  return `cc_vin:tca:${site}:${id}:kv.${section}|${label}`;
}

/** Izslēgtās TheCarApi sadaļas / rindas un labotās vērtības vienam ierakstam (klienta PDF modelim). */
function tcaHides(
  t: PdfFieldToggles,
  values: PdfFieldValues | null | undefined,
  site: string,
  id: string,
): ThecarapiPdfHide | null {
  const base = `cc_vin:tca:${site}:${id}:`;
  const sections: string[] = [];
  const rows: string[] = [];
  for (const [k, v] of Object.entries(t)) {
    if (v !== false || !k.startsWith(base)) continue;
    const rest = k.slice(base.length);
    if (rest.startsWith("sec.")) sections.push(rest.slice(4));
    else if (rest.startsWith("kv.")) rows.push(rest.slice(3));
  }
  const edited = pdfFieldValuesWithPrefix(values, `${base}kv.`);
  if (!sections.length && !rows.length && edited.size === 0) return null;
  return { sections, rows, ...(edited.size > 0 ? { values: Object.fromEntries(edited) } : {}) };
}

/* ---------- CARFAX atskaites paneļa lauki ---------- */

/** Kura CARFAX atskaite: Eiropas (`report`) vai ASV (`usReport`). */
export type CarfaxReportSlot = "report" | "usReport";

/** CARFAX atskaites lauka atslēga (gan PDF ķeksim, gan labojumam): `carfax:report:quick|Accident`. */
export function pdfCarfaxKey(slot: CarfaxReportSlot, group: "quick" | "tech" | "owner" | "mileage", label: string): string {
  return `carfax:${slot}:${group}|${label}`;
}

/** «Ātrā pārbaude» - nobraukuma pārbaudes rindas etiķete, ja tā nav starp `quickChecks`. */
export const CARFAX_MILEAGE_CHECK_LABEL = "__mileageCheck";

function applyCarfaxReport(
  t: PdfFieldToggles,
  values: PdfFieldValues | null | undefined,
  slot: CarfaxReportSlot,
  r: CarfaxReport | undefined,
): CarfaxReport | undefined {
  if (!r) return r;
  const prefix = `carfax:${slot}:`;
  const touched =
    Object.keys(t).some((k) => k.startsWith(prefix)) || Object.keys(values ?? {}).some((k) => k.startsWith(prefix));
  if (!touched) return r;
  const on = (g: "quick" | "tech" | "owner" | "mileage", label: string) => pdfFieldOn(t, pdfCarfaxKey(slot, g, label));
  const val = (g: "quick" | "tech" | "owner" | "mileage", label: string, orig: string) => {
    const v = values?.[pdfCarfaxKey(slot, g, label)];
    return typeof v === "string" ? v : orig;
  };
  const kv = (g: "tech", list: CarfaxReport["vehicle"]) =>
    list.filter((x) => on(g, x.label)).map((x) => ({ ...x, value: val(g, x.label, x.value) }));
  const mcOn = on("quick", CARFAX_MILEAGE_CHECK_LABEL);
  return {
    ...r,
    quickChecks: r.quickChecks.filter((q) => on("quick", q.title)).map((q) => ({ ...q, textLv: val("quick", q.title, q.textLv) })),
    mileageCheck: {
      ...r.mileageCheck,
      statusLv: mcOn ? val("quick", CARFAX_MILEAGE_CHECK_LABEL, r.mileageCheck.statusLv) : "",
    },
    vehicle: kv("tech", r.vehicle),
    technical: kv("tech", r.technical),
    owners: r.owners.filter((o) => on("owner", String(o.index))),
    ownersNote: on("owner", "note") ? val("owner", "note", r.ownersNote) : "",
  };
}

/* ---------- Sludinājuma cenu vēsture ---------- */

/** Cenu vēstures rindas kolonnas labojuma atslēga: `tirgus:price#<paraksts>.price`. */
export function pdfPriceRowValueKey(row: TirgusPriceHistoryRow, col: "price" | "mileage" | "date"): string {
  return `${pdfRowKey(PDF_FIELD_ROWS.tirgusPrice, row)}.${col}`;
}

function parseIntLoose(s: string): number | null {
  const d = s.replace(/[^\d-]/g, "");
  if (!d || d === "-") return null;
  const n = Number.parseInt(d, 10);
  return Number.isFinite(n) ? n : null;
}

/** Labotās cenu vēstures rindas (delta pārrēķina pret nākamo vecāko rindu). */
export function applyPriceHistoryValues(
  rows: TirgusPriceHistoryRow[],
  values: PdfFieldValues | null | undefined,
): TirgusPriceHistoryRow[] {
  if (!values || !rows.length) return rows;
  if (!Object.keys(values).some((k) => k.startsWith(`${PDF_FIELD_ROWS.tirgusPrice}#`))) return rows;
  let changed = false;
  const next = rows.map((row) => {
    const p = values[pdfPriceRowValueKey(row, "price")];
    const m = values[pdfPriceRowValueKey(row, "mileage")];
    const d = values[pdfPriceRowValueKey(row, "date")];
    if (p === undefined && m === undefined && d === undefined) return row;
    changed = true;
    const price = p !== undefined ? (parseIntLoose(p) ?? row.price) : row.price;
    const mileage = m !== undefined ? (m.trim() ? parseIntLoose(m) : null) : row.mileage;
    return { ...row, price, mileage, date: d !== undefined ? d.trim() : row.date };
  });
  if (!changed) return rows;
  return next.map((row, i) => {
    const older = next[i + 1];
    return { ...row, delta: older ? row.price - older.price : 0 };
  });
}

/** Admin attēlojumam: labotās vērtības teksts kolonnai. */
export function priceRowOriginalText(row: TirgusPriceHistoryRow, col: "price" | "mileage" | "date"): string {
  if (col === "price") return String(row.price);
  if (col === "mileage") return row.mileage != null ? String(row.mileage) : "";
  return row.date;
}


/**
 * Citi avoti - sadaļas bloka nosaukums atslēgām: `citi_avoti.<pdfId>` (stabils, 02.12), vecām sadaļām bez id
 * `citi_avoti.<numurs>` (tās pašas atslēgas kā līdz šim - saglabātie ķekši paliek spēkā).
 */
export function citiSectionPdfBlock(section: { pdfId?: string } | null | undefined, index: number): string {
  return `citi_avoti.${section?.pdfId || index}`;
}

const CSDD_SCALAR_FIELDS = [
  "makeModel",
  "vehicleType",
  "registrationNumber",
  "vin",
  "modelYear",
  "firstRegistration",
  "firstRegistrationLatvia",
  "nextInspectionDate",
  "prevInspectionDate",
  "insuranceValidUntil",
  "color",
  "engineDisplacementCm3",
  "enginePowerKw",
  "electricPowerKw",
  "electricPowerKw2",
  "fuelType",
  "cocCategory",
  "cocType",
  "cocApprovalNumber",
  "cocVariant",
  "cocVersion",
  "emissionStandard",
  "grossMassKg",
  "seatCount",
  "curbMassKg",
  "roadTaxEur",
  "registrationStatus",
  "opacityCoefficient",
  "particulateMatter",
  "previousRegistrationCountry",
  "ownerCountLatvia",
  "comments",
] as const;

function applyVendor(t: PdfFieldToggles, block: string, b: VendorAvotuBlockState): VendorAvotuBlockState {
  const out = blankPdfFields(t, block, b, ["comments"]);
  return {
    ...out,
    serviceHistory: filterPdfRows(t, pdfRowsPrefix(block, "mileage"), out.serviceHistory) ?? [],
    incidents: filterPdfRows(t, pdfRowsPrefix(block, "incidents"), out.incidents) ?? [],
    ...(out.damageDetails ? { damageDetails: filterPdfRows(t, pdfRowsPrefix(block, "damages"), out.damageDetails) } : {}),
    ...(out.previousSearches
      ? {
          previousSearches: pdfFieldOn(t, `${block}:previousSearches`)
            ? (filterPdfRows(t, pdfRowsPrefix(block, "prevSearch"), out.previousSearches) ?? [])
            : [],
        }
      : {}),
  };
}

function applyRegistry(t: PdfFieldToggles, block: string, b: VinRegistryBlockState): VinRegistryBlockState {
  const out = blankPdfFields(t, block, b, ["ownersSummary", "statusRecords", "autoNotes", "comments"]);
  return {
    ...out,
    mileage: filterPdfRows(t, pdfRowsPrefix(block, "mileage"), out.mileage) ?? [],
    incidents: filterPdfRows(t, pdfRowsPrefix(block, "incidents"), out.incidents) ?? [],
    timeline: filterPdfRows(t, pdfRowsPrefix(block, "timeline"), out.timeline) ?? [],
  };
}

const REGISTRY_KEYS = ["tjekbil", "finnik", "mnt_ee", "lkf_ee", "carinfo", "traficom_fi"] as const;

/**
 * Atgriež blokus klienta PDF: izslēgtie lauki tukši, izslēgtās rindas izņemtas.
 * Bez izmaiņām (un bez noklusējumā izslēgtām grupām) atgriež to pašu objektu.
 */
export function applyPdfFieldToggles(
  blocks: WorkspaceSourceBlocks,
  toggles: PdfFieldToggles | null | undefined,
  values?: PdfFieldValues | null,
): WorkspaceSourceBlocks {
  const t: PdfFieldToggles = toggles ?? {};
  let next: WorkspaceSourceBlocks = blocks;
  const set = <K extends keyof WorkspaceSourceBlocks>(k: K, v: WorkspaceSourceBlocks[K]) => {
    if (next === blocks) next = { ...blocks };
    next[k] = v;
  };

  if (hasPdfTogglesFor(t, "csdd")) {
    const c = blankPdfFields(t, "csdd", blocks.csdd, CSDD_SCALAR_FIELDS);
    set("csdd", {
      ...c,
      mileageHistory: filterPdfRows(t, PDF_FIELD_ROWS.csddMileage, c.mileageHistory) ?? [],
      technicalInspectionHistory: pdfFieldOn(t, PDF_FIELD_GROUPS.csddTaHistory)
        ? (filterPdfRows(t, PDF_FIELD_ROWS.csddTa, c.technicalInspectionHistory) ?? [])
        : [],
      ownerRegistrationEvents: pdfFieldOn(t, PDF_FIELD_GROUPS.csddOwners)
        ? (filterPdfRows(t, PDF_FIELD_ROWS.csddOwners, c.ownerRegistrationEvents) ?? [])
        : [],
      ...(pdfFieldOn(t, PDF_FIELD_GROUPS.csddOwners) ? {} : { pdfHideOwnerBlock: true }),
      prevInspectionBlock: pdfFieldOn(t, PDF_FIELD_GROUPS.csddPrevInspection)
        ? c.prevInspectionBlock
        : emptyCsddPreviousInspectionBlock(),
      ...(pdfFieldOn(t, PDF_FIELD_GROUPS.csddPrevInspection) ? {} : { prevInspectionWarnings: [] }),
      ...(pdfFieldOn(t, PDF_FIELD_GROUPS.csddTaHistory) ? {} : { technicalInspectionWarnings: [] }),
    });
  }

  if (hasPdfTogglesFor(t, "auto_records")) {
    const a = blankPdfFields(t, "auto_records", blocks.auto_records, [
      "comments",
      "serviceHistoryNotes",
      "oilChangeIntervalNotes",
    ]);
    let report = a.outvinReport;
    if (report) {
      // 03.12 (Nils): transporta informācijas laukiem PDF ķekšu nav - tukšs lauks netiek drukāts, aizpildīts drukājas
      // (agrāk saglabātie `auto_records:vi.*` slēdži tiek ignorēti).
      report = {
        ...report,
        accidentCheck: pdfFieldOn(t, "auto_records:accidentCheck") ? report.accidentCheck : "",
        stolenCheck: pdfFieldOn(t, "auto_records:stolenCheck") ? report.stolenCheck : "",
        equipment: filterPdfRows(t, PDF_FIELD_ROWS.arEquipment, report.equipment) ?? [],
      };
    }
    set("auto_records", {
      ...a,
      serviceHistory: filterPdfRows(t, PDF_FIELD_ROWS.arMileage, a.serviceHistory) ?? [],
      serviceWorks: filterPdfRows(t, PDF_FIELD_ROWS.arWorks, a.serviceWorks) ?? [],
      ...(report ? { outvinReport: report } : {}),
    });
  }

  {
    // cc_vin: grupas `services` / `specs` ir noklusējumā izslēgtas - jāapstrādā vienmēr.
    const c0 = blocks.cc_vin;
    const servicesOn = pdfFieldOn(t, PDF_FIELD_GROUPS.ccServices);
    const specsOn = pdfFieldOn(t, PDF_FIELD_GROUPS.ccSpecs);
    const tcaEdited = Object.keys(values ?? {}).some((k) => k.startsWith("cc_vin:tca:"));
    if (hasPdfTogglesFor(t, "cc_vin") || servicesOn || specsOn || tcaEdited) {
      const c = blankPdfFields(t, "cc_vin", c0, ["reportDate", "attentionMarks", "ownersCount", "comments"]);
      const records = (c.thecarapiRecords ?? [])
        .filter((r) => pdfFieldOn(t, pdfTcaRecordKey(r.site, r.id)))
        .map((r) => {
          const pdfHide = tcaHides(t, values, r.site, r.id);
          if (!pdfHide) return r;
          return { ...r, pdfHide, ...(pdfHide.sections.includes("photos") ? { photos: [] } : {}) };
        });
      set("cc_vin", {
        ...c,
        checks: filterPdfRows(t, PDF_FIELD_ROWS.ccChecks, c.checks) ?? [],
        mileage: filterPdfRows(t, PDF_FIELD_ROWS.ccMileage, c.mileage) ?? [],
        damages: filterPdfRows(t, PDF_FIELD_ROWS.ccDamages, c.damages) ?? [],
        insurance: filterPdfRows(t, PDF_FIELD_ROWS.ccInsurance, c.insurance) ?? [],
        brands: filterPdfRows(t, PDF_FIELD_ROWS.ccBrands, c.brands) ?? [],
        titles: filterPdfRows(t, PDF_FIELD_ROWS.ccTitles, c.titles) ?? [],
        sales: filterPdfRows(t, PDF_FIELD_ROWS.ccSales, c.sales) ?? [],
        services: servicesOn ? filterPdfRows(t, PDF_FIELD_ROWS.ccServices, c.services) : [],
        specs: specsOn ? filterPdfRows(t, PDF_FIELD_ROWS.ccSpecs, c.specs) : [],
        ...(c.thecarapiRecords ? { thecarapiRecords: records } : {}),
        ...(servicesOn || specsOn
          ? { pdfExtraGroups: { ...(servicesOn ? { services: true } : {}), ...(specsOn ? { specs: true } : {}) } }
          : {}),
      });
    }
  }

  for (const k of ["autodna", "carvertical"] as const) {
    if (hasPdfTogglesFor(t, k)) set(k, applyVendor(t, k, blocks[k]));
  }

  if (hasPdfTogglesFor(t, "carfax") || Object.keys(values ?? {}).some((k) => k.startsWith("carfax:"))) {
    const c = blankPdfFields(t, "carfax", blocks.carfax, ["comments"]);
    const report = applyCarfaxReport(t, values, "report", c.report);
    const usReport = applyCarfaxReport(t, values, "usReport", c.usReport);
    set("carfax", {
      ...c,
      serviceHistory: filterPdfRows(t, pdfRowsPrefix("carfax", "mileage"), c.serviceHistory) ?? [],
      incidents: filterPdfRows(t, pdfRowsPrefix("carfax", "incidents"), c.incidents) ?? [],
      ...(report !== c.report ? { report } : {}),
      ...(usReport !== c.usReport ? { usReport } : {}),
    });
  }

  if (hasPdfTogglesFor(t, "ltab")) {
    const l = blankPdfFields(t, "ltab", blocks.ltab, ["comments"]);
    set("ltab", { ...l, rows: filterPdfRows(t, PDF_FIELD_ROWS.ltabRows, l.rows) ?? [] });
  }

  if (hasPdfTogglesFor(t, "asv")) {
    const a = blankPdfFields(t, "asv", blocks.asv, ["reportDate", "attentionMarks", "ownersCount", "comments"]);
    set("asv", {
      ...a,
      checks: filterPdfRows(t, pdfRowsPrefix("asv", "checks"), a.checks) ?? [],
      mileage: filterPdfRows(t, pdfRowsPrefix("asv", "mileage"), a.mileage) ?? [],
      damages: filterPdfRows(t, pdfRowsPrefix("asv", "damages"), a.damages) ?? [],
      brands: filterPdfRows(t, pdfRowsPrefix("asv", "brands"), a.brands) ?? [],
      titles: filterPdfRows(t, pdfRowsPrefix("asv", "titles"), a.titles) ?? [],
      sales: filterPdfRows(t, pdfRowsPrefix("asv", "sales"), a.sales) ?? [],
      liens: filterPdfRows(t, pdfRowsPrefix("asv", "liens"), a.liens) ?? [],
      thefts: filterPdfRows(t, pdfRowsPrefix("asv", "thefts"), a.thefts) ?? [],
    });
  }

  for (const k of REGISTRY_KEYS) {
    if (hasPdfTogglesFor(t, k)) set(k, applyRegistry(t, k, blocks[k]));
  }

  if (hasPdfTogglesFor(t, "tirgus") || Object.keys(values ?? {}).some((k) => k.startsWith("tirgus:"))) {
    const g = blankPdfFields(t, "tirgus", blocks.tirgus, ["listedForSale", "listingCreated", "priceDrop", "comments"]);
    const odoOff = !pdfFieldOn(t, "tirgus:listingMileage");
    set("tirgus", {
      ...g,
      priceHistory: applyPriceHistoryValues(filterPdfRows(t, PDF_FIELD_ROWS.tirgusPrice, g.priceHistory) ?? [], values),
      ...(odoOff ? { listingMileageOdometer: "", listingMileageDate: "", listingMileageCountry: "" } : {}),
    });
  }

  if (hasPdfTogglesFor(t, "listing_analysis")) {
    set(
      "listing_analysis",
      blankPdfFields(t, "listing_analysis", blocks.listing_analysis, ["sellerPortrait", "photoAnalysis", "listingSalesContext"]),
    );
    if (!pdfFieldOn(t, "listing_analysis:sellerRecords")) {
      set("listing_analysis", { ...next.listing_analysis, sellerRecords: [], sellerRecordsNote: "" });
    }
  }

  if (Object.keys(t).some((k) => k.startsWith("citi_avoti."))) {
    const sections = blocks.citi_avoti.sections
      .map((s, i) => {
        const b = citiSectionPdfBlock(s, i);
        if (!pdfFieldOn(t, `${b}:section`)) return null;
        return hasPdfTogglesFor(t, b) ? { ...s, ...applyVendor(t, b, s) } : s;
      })
      .filter((s): s is NonNullable<typeof s> => s != null);
    set("citi_avoti", { ...blocks.citi_avoti, sections });
  }

  return next;
}

type RowsGetter = (b: unknown) => readonly unknown[] | undefined;
const rowsOf =
  (...path: string[]): RowsGetter =>
  (b) => {
    let cur: unknown = b;
    for (const p of path) {
      if (!cur || typeof cur !== "object") return undefined;
      cur = (cur as Record<string, unknown>)[p];
    }
    return Array.isArray(cur) ? cur : undefined;
  };

function vendorTables(block: string): [string, RowsGetter][] {
  return [
    [pdfRowsPrefix(block, "mileage"), rowsOf("serviceHistory")],
    [pdfRowsPrefix(block, "incidents"), rowsOf("incidents")],
    [pdfRowsPrefix(block, "damages"), rowsOf("damageDetails")],
  ];
}

/** Bloku tabulas ar rindu slēdžiem (rindu labošanai: slēdzis pāriet uz labotās rindas jauno parakstu). */
export const PDF_ROW_TABLES: Partial<Record<keyof WorkspaceSourceBlocks, [string, RowsGetter][]>> = {
  csdd: [
    [PDF_FIELD_ROWS.csddMileage, rowsOf("mileageHistory")],
    [PDF_FIELD_ROWS.csddTa, rowsOf("technicalInspectionHistory")],
    [PDF_FIELD_ROWS.csddOwners, rowsOf("ownerRegistrationEvents")],
  ],
  auto_records: [
    [PDF_FIELD_ROWS.arMileage, rowsOf("serviceHistory")],
    [PDF_FIELD_ROWS.arWorks, rowsOf("serviceWorks")],
    [PDF_FIELD_ROWS.arEquipment, rowsOf("outvinReport", "equipment")],
  ],
  cc_vin: [
    [PDF_FIELD_ROWS.ccChecks, rowsOf("checks")],
    [PDF_FIELD_ROWS.ccMileage, rowsOf("mileage")],
    [PDF_FIELD_ROWS.ccDamages, rowsOf("damages")],
    [PDF_FIELD_ROWS.ccInsurance, rowsOf("insurance")],
    [PDF_FIELD_ROWS.ccBrands, rowsOf("brands")],
    [PDF_FIELD_ROWS.ccTitles, rowsOf("titles")],
    [PDF_FIELD_ROWS.ccSales, rowsOf("sales")],
    [PDF_FIELD_ROWS.ccServices, rowsOf("services")],
    [PDF_FIELD_ROWS.ccSpecs, rowsOf("specs")],
  ],
  autodna: vendorTables("autodna"),
  carvertical: vendorTables("carvertical"),
  carfax: [
    [pdfRowsPrefix("carfax", "mileage"), rowsOf("serviceHistory")],
    [pdfRowsPrefix("carfax", "incidents"), rowsOf("incidents")],
  ],
  ltab: [[PDF_FIELD_ROWS.ltabRows, rowsOf("rows")]],
  tirgus: [[PDF_FIELD_ROWS.tirgusPrice, rowsOf("priceHistory")]],
  asv: ["checks", "mileage", "damages", "brands", "titles", "sales", "liens", "thefts"].map(
    (t) => [pdfRowsPrefix("asv", t), rowsOf(t)] as [string, RowsGetter],
  ),
  ...Object.fromEntries(
    REGISTRY_KEYS.map((k) => [
      k,
      ["mileage", "incidents", "timeline"].map((t) => [pdfRowsPrefix(k, t), rowsOf(t)] as [string, RowsGetter]),
    ]),
  ),
};

/**
 * Rindas labošana maina tās parakstu - izslēgtā rinda paliek izslēgta: ja tabulas garums nav mainījies,
 * izslēgtās rindas slēdzis pāriet uz tās pašas pozīcijas jauno parakstu. Atgriež `null`, ja nekas nemainās.
 */
export function migratePdfRowTogglesOnEdit(
  toggles: PdfFieldToggles | null | undefined,
  blockKey: keyof WorkspaceSourceBlocks,
  prevBlock: unknown,
  nextBlock: unknown,
): PdfFieldToggles | null {
  if (!toggles || prevBlock === nextBlock) return null;
  const tables = blockKey === "citi_avoti" ? citiTables(prevBlock, nextBlock) : PDF_ROW_TABLES[blockKey];
  if (!tables) return null;
  let out: PdfFieldToggles | null = null;
  for (const [prefix, get] of tables) {
    if (!Object.keys(toggles).some((k) => k.startsWith(`${prefix}#`))) continue;
    const a = get(prevBlock);
    const b = get(nextBlock);
    if (!a || !b || a === b || a.length !== b.length) continue;
    for (let i = 0; i < a.length; i++) {
      const ka = pdfRowKey(prefix, a[i]);
      if (toggles[ka] !== false) continue;
      const kb = pdfRowKey(prefix, b[i]);
      if (ka === kb) continue;
      out ??= { ...toggles };
      delete out[ka];
      out[kb] = false;
    }
  }
  return out;
}

function citiTables(prevBlock: unknown, nextBlock: unknown): [string, RowsGetter][] {
  // Sadaļu pāro pēc PDF bloka nosaukuma (id), ne pēc numura - dzēšot sadaļu, rindu ķekši nepārlec.
  type Sec = { pdfId?: string };
  const prev = (rowsOf("sections")(prevBlock) ?? []) as Sec[];
  const next = (rowsOf("sections")(nextBlock) ?? []) as Sec[];
  const prevIdx = new Map(prev.map((s, i) => [citiSectionPdfBlock(s, i), i]));
  const out: [string, RowsGetter][] = [];
  next.forEach((s, j) => {
    const name = citiSectionPdfBlock(s, j);
    const i = prevIdx.get(name);
    if (i == null) return;
    for (const [prefix, get] of vendorTables(name)) {
      out.push([prefix, (b) => get(rowsOf("sections")(b)?.[b === prevBlock ? i : j])]);
    }
  });
  return out;
}
