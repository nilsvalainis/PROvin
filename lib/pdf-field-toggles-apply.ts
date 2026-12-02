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
  pdfRowKey,
  type PdfFieldToggles,
} from "@/lib/pdf-field-toggles";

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

/** Izslēgtās TheCarApi sadaļas / rindas vienam ierakstam (klienta PDF modelim). */
function tcaHides(t: PdfFieldToggles, site: string, id: string): ThecarapiPdfHide | null {
  const base = `cc_vin:tca:${site}:${id}:`;
  const sections: string[] = [];
  const rows: string[] = [];
  for (const [k, v] of Object.entries(t)) {
    if (v !== false || !k.startsWith(base)) continue;
    const rest = k.slice(base.length);
    if (rest.startsWith("sec.")) sections.push(rest.slice(4));
    else if (rest.startsWith("kv.")) rows.push(rest.slice(3));
  }
  return sections.length || rows.length ? { sections, rows } : null;
}

/** Citi avoti - sadaļas bloka nosaukums atslēgām (`citi_avoti.0`). */
export function citiSectionPdfBlock(index: number): string {
  return `citi_avoti.${index}`;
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
      ? { previousSearches: pdfFieldOn(t, `${block}:previousSearches`) ? out.previousSearches : [] }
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
      const vi = { ...report.vehicleInfo };
      for (const k of Object.keys(vi) as (keyof typeof vi)[]) {
        if (!pdfFieldOn(t, `auto_records:vi.${k}`)) vi[k] = "" as (typeof vi)[typeof k];
      }
      report = {
        ...report,
        vehicleInfo: vi,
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
    if (hasPdfTogglesFor(t, "cc_vin") || servicesOn || specsOn) {
      const c = blankPdfFields(t, "cc_vin", c0, ["reportDate", "attentionMarks", "ownersCount", "comments"]);
      const records = (c.thecarapiRecords ?? [])
        .filter((r) => pdfFieldOn(t, pdfTcaRecordKey(r.site, r.id)))
        .map((r) => {
          const pdfHide = tcaHides(t, r.site, r.id);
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

  if (hasPdfTogglesFor(t, "carfax")) {
    const c = blankPdfFields(t, "carfax", blocks.carfax, ["comments"]);
    set("carfax", {
      ...c,
      serviceHistory: filterPdfRows(t, pdfRowsPrefix("carfax", "mileage"), c.serviceHistory) ?? [],
      incidents: filterPdfRows(t, pdfRowsPrefix("carfax", "incidents"), c.incidents) ?? [],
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

  if (hasPdfTogglesFor(t, "tirgus")) {
    const g = blankPdfFields(t, "tirgus", blocks.tirgus, ["listedForSale", "listingCreated", "priceDrop", "comments"]);
    const odoOff = !pdfFieldOn(t, "tirgus:listingMileage");
    set("tirgus", {
      ...g,
      priceHistory: filterPdfRows(t, PDF_FIELD_ROWS.tirgusPrice, g.priceHistory) ?? [],
      ...(odoOff ? { listingMileageOdometer: "", listingMileageDate: "", listingMileageCountry: "" } : {}),
    });
  }

  if (hasPdfTogglesFor(t, "listing_analysis")) {
    set(
      "listing_analysis",
      blankPdfFields(t, "listing_analysis", blocks.listing_analysis, ["sellerPortrait", "photoAnalysis", "listingSalesContext"]),
    );
  }

  if (Object.keys(t).some((k) => k.startsWith("citi_avoti."))) {
    const sections = blocks.citi_avoti.sections
      .map((s, i) => {
        const b = citiSectionPdfBlock(i);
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
  const n = Math.max(
    rowsOf("sections")(prevBlock)?.length ?? 0,
    rowsOf("sections")(nextBlock)?.length ?? 0,
  );
  const out: [string, RowsGetter][] = [];
  for (let i = 0; i < n; i++) {
    for (const [prefix, get] of vendorTables(citiSectionPdfBlock(i))) {
      out.push([prefix, (b) => get(rowsOf("sections")(b)?.[i])]);
    }
  }
  return out;
}
