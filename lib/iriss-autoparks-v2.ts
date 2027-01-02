/**
 * Autoparks v2 dati: atsevišķs fails `autoparks-v2.json` (nevis `autoparks.json`), lai v1 normalizators
 * nekad neizmestu v2 laukus un atgriešanās uz v1 būtu droša. v1 laukus v2 tikai lasa.
 * Saite ar v1: `cars[carId]` = v1 `AutoparksCar.id`. Faili paliek v1 `files` sarakstā, v2 glabā tikai `fileId`.
 */

import {
  AUTOPARKS_OWNER_LV,
  AUTOPARKS_STATUS_LV,
  autoparksCarArchived,
  autoparksOwner,
  isAutoparksOwner,
  type AutoparksCar,
  type AutoparksOwner,
  type AutoparksStatus,
} from "@/lib/iriss-autoparks";
import { hasTradeAct, registryStatusInTrade } from "@/lib/iriss-autoparks-registry";

export const AUTOPARKS_V2_FILE = "autoparks-v2.json";

/** Statusu secība v2 (saraksta sadaļas un statusa lapa, T6). */
export const AUTOPARKS_V2_STATUS_ORDER: readonly AutoparksStatus[] = [
  "in_transit",
  "prep_waiting",
  "in_service",
  "for_sale",
  "reserved",
  "sold",
];

export const AUTOPARKS_V2_STATUS_COLOR: Record<AutoparksStatus, string> = {
  in_transit: "#0d9488",
  prep_waiting: "#d97706",
  in_service: "#6366f1",
  for_sale: "#2563eb",
  reserved: "#16a34a",
  sold: "#8e8e93",
};

export const V2_SOURCES = ["csdd", "csdd_reg", "vin", "invoice", "listing", "manual", "ai"] as const;
export type V2Source = (typeof V2_SOURCES)[number];

export const V2_VAT_MODES = ["margin", "net", "gross", ""] as const;
export type V2VatMode = (typeof V2_VAT_MODES)[number];

/** 19:31-14: PVN / margin / neto. */
export const V2_VAT_MODE_LV: Record<V2VatMode, string> = {
  margin: "Margin",
  net: "Neto",
  gross: "PVN",
  "": "",
};

export type V2Tech = {
  firstRegDate: string;
  displacementCm3: number | null;
  powerKw: number | null;
  tyreSize: string;
  /** Ar roku ievadīta ātrumkārba (J30): "" = ņem CSDD tirdzniecības reģistra `registry.gearbox`. */
  gearbox: string;
  /** Ar roku ievadīts dzinēja apraksts (J30), piem. "2.0 TDI": "" = cenu lapā ņem aprēķināto no tilpuma+jaudas. */
  engine: string;
  /** Ar roku labots nobraukums (J29 B papildus): null = ņem CSDD reģistra odometru, tad v1 `mileageKm`. */
  mileageKm: number | null;
  /** Kad pēdējo reizi jautāts CSDD tehniskajiem datiem (lai nejautātu katrā atvēršanā). */
  csddCheckedAt: string;
  /** IRISS 18.11 (Nils 30.10): atslēgu skaits no izsoles; null = nav zināms. */
  keysCount: number | null;
  /** Īpašnieku skaits (piem. izsolē «3 Vorbesitzer»); null = nav zināms. */
  ownersCount: number | null;
  /** Otrs disku/riepu komplekts, brīvs teksts (piem. «Ziemas 17" uz diskiem», «Nav»). */
  secondWheels: string;
  /** TA/HU derīga līdz: «MM.GGGG» vai «DD.MM.GGGG» (tikai informācija, termiņu atgādinājumu nav). */
  inspectionUntil: string;
  /**
   * Cenu lapas obligātie lauki (Nils 20.11, vecais DZA paraugs): ar roku vai no CSDD tehniskajiem datiem.
   * Tukšs/null = ņem CSDD tirdzniecības reģistra vērtību (`registry.*`).
   */
  vehicleType?: string;
  fuel?: string;
  seats?: number | null;
  grossMassKg?: number | null;
  co2GKm?: number | null;
  /** Akta par pieņemšanu tirdzniecībā numurs (ar roku), ja reģistra nolasījumā nav. */
  tradeActNo?: string;
};

/** Cenu lapas skaitlisko lauku robežas (ārpus tām - nav ticams). */
export const V2_SALE_NUM_RANGE = { seats: [1, 60], grossMassKg: [300, 60000], co2GKm: [0, 1000] } as const;
export type V2SaleNumKey = keyof typeof V2_SALE_NUM_RANGE;

/** Ticams vesels skaitlis robežās vai null (arī "", null, nederīgs). */
export function v2SaleNum(key: V2SaleNumKey, raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw.replace(/\s/g, "").replace(",", ".")) : NaN;
  if (!Number.isFinite(n)) return null;
  const [min, max] = V2_SALE_NUM_RANGE[key];
  const r = Math.round(n);
  return r >= min && r <= max ? r : null;
}

/** Atslēgu/īpašnieku skaita robežas (ievade ārpus tām - kļūda, lauks netiek mainīts). */
export const V2_COUNT_MAX = { keysCount: 20, ownersCount: 99 } as const;

/** Vesels skaitlis 0..max; "" / null = notīrīt (null); citādi "invalid". */
export function v2CountInput(raw: unknown, max: number): number | null | "invalid" {
  if (raw === null || raw === undefined) return null;
  const t = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (typeof raw !== "number" && typeof raw !== "string") return "invalid";
  if (!t) return null;
  if (!/^\d{1,3}$/.test(t)) return "invalid";
  const n = Number(t);
  return n <= max ? n : "invalid";
}

/**
 * TA/HU termiņš: «04.2028», «4/2028», «2028-04» -> «04.2028»; «15.04.2028», «2028-04-15» -> «15.04.2028».
 * "" = notīrīt; nesaprotams vai neticams gads - "invalid".
 */
export function normalizeInspectionUntil(raw: string): string | "invalid" {
  const t = raw.trim().replace(/\s+/g, "");
  if (!t) return "";
  const pad = (n: string) => n.padStart(2, "0");
  const okYear = (y: string) => Number(y) >= 1990 && Number(y) <= 2100;
  const okMonth = (m: string) => Number(m) >= 1 && Number(m) <= 12;
  const okDay = (d: string) => Number(d) >= 1 && Number(d) <= 31;
  let m = t.match(/^(\d{1,2})[./-](\d{4})$/);
  if (m && okMonth(m[1]!) && okYear(m[2]!)) return `${pad(m[1]!)}.${m[2]}`;
  m = t.match(/^(\d{4})-(\d{1,2})$/);
  if (m && okMonth(m[2]!) && okYear(m[1]!)) return `${pad(m[2]!)}.${m[1]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m && okDay(m[1]!) && okMonth(m[2]!) && okYear(m[3]!)) return `${pad(m[1]!)}.${pad(m[2]!)}.${m[3]}`;
  m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m && okDay(m[3]!) && okMonth(m[2]!) && okYear(m[1]!)) return `${pad(m[3]!)}.${pad(m[2]!)}.${m[1]}`;
  return "invalid";
}

export type V2Purchase = {
  auction: string;
  auctionNo: string;
  purchaseDate: string;
  /** null = ņem v1 `purchasePriceEur`. */
  purchasePriceEur: number | null;
  transportEur: number | null;
  vat: { mode: V2VatMode; source: string; at: string };
};

export type V2Problem = {
  id: string;
  text: string;
  fixedByService: boolean;
  confirmedByUs: boolean;
  confirmedBy: string;
  at: string;
  /** Foto pie problēmas (Nils 27.10: «reizēm vajag foto»). Autoparka failu id. */
  photoIds: string[];
};

/** AI ieteikums no rēķina PDF (F10). Pašizmaksā nonāk tikai pēc apstiprināšanas (`amountEur`). */
export type V2InvoiceAi = {
  amountEur: number | null;
  currency: string;
  withVat: boolean | null;
  date: string;
  confidence: number | null;
  at: string;
  model: string;
  error: string;
};

export type V2Invoice = {
  id: string;
  fileId: string;
  /** "+ Lapa": papildu skenējumi tam pašam rēķinam (atsevišķi PDF, vecais fails netiek pārrakstīts). */
  extraFileIds: string[];
  pages: number;
  /** Skenēšanas diena (YYYY-MM-DD). */
  date: string;
  /** Apstiprinātā summa (ar PVN, 20:17). null = vēl nav. */
  amountEur: number | null;
  amountBy: string;
  amountAt: string;
  ai: V2InvoiceAi | null;
};

export type V2Expense = { id: string; text: string; amountEur: number | null; date: string; fileIds: string[] };

export type V2Service = {
  diagFileIds: string[];
  problems: V2Problem[];
  notes: string;
  invoices: V2Invoice[];
};

/** v2 labotie v1 lauki: v1 vērtība netiek pārrakstīta, v2 rāda šo, ja aizpildīts (J29 B papildus: + gads, krāsa, īpašnieks). */
/** `clientOrder`: "1" / "0" / "" (nav labots - ņem v1 `clientOrder`). */
export const V2_FIELD_KEYS = ["plate", "location", "arrivedAt", "make", "model", "vin", "year", "color", "owner", "clientOrder"] as const;
export type V2FieldKey = (typeof V2_FIELD_KEYS)[number];

export type AutoparksCarV2 = {
  fields: Record<V2FieldKey, string>;
  tech: V2Tech;
  sources: Record<string, V2Source>;
  purchase: V2Purchase;
  numberCheck: { fileId: string; scannedAt: string; extraFileIds: string[] };
  mainPhoto: { dropboxId: string; thumbBlobPath: string } | null;
  /** Kad pēdējo reizi skatīta STOCK mape galvenajai bildei. */
  photoCheckedAt: string;
  service: V2Service;
  expenses: V2Expense[];
  /** Cenu lapas labojumi: null/"" = ņem v1 vērtību (v1 lauki netiek pārrakstīti). */
  priceSheet: {
    displayName: string;
    equipmentLine: string;
    salePriceEur: number | null;
    listPriceEur: number | null;
    /** Drošības tabula cenu lapā (Nils 28.10); null = noklusējums "viss ir un pārbaudīts". */
    safety?: V2PriceSheetSafety | null;
    /** Lapas stāvoklis (Nils 20.11): null/undefined = automātiski; citādi manuāla izvēle. */
    sheetState?: V2PriceSheetState | null;
    /** «Drīzumā»/«Rezervēts» lapā rādīt cenu (noklusējums - jā; false = variants D bez cenas). */
    showPlannedPrice?: boolean | null;
    /** «Dati lapai» rindu redzamība (Nils 20.11): atslēga -> rādīt/slēpt; nav atslēgas = noklusējums. */
    rowVisibility?: Record<string, boolean>;
  };
  /** Cilne «Mājaslapa»: vecajos ierakstos lauka nav (auto mājaslapā netiek sūtīts). */
  web?: V2Web;
};

/** Pēdējais, kas nosūtīts uz mājaslapu (salīdzināšanai, lai nemainīto nesūta). */
export type V2WebSync = {
  /** Auto numurs mājaslapā; 0 = vēl nav sasaistīts. */
  siteId: number;
  slug: string;
  /** Auto mājaslapā izveidots no Autoparka (nevis sasaistīts jau esošs). */
  created: boolean;
  contentHash: string;
  stateHash: string;
  photosHash: string;
  sentKeys: string[];
  /** Apraksts, kāds tas bija mājaslapā sasaistes brīdī (kamēr nav mainīts, to nesūta). */
  descBase: string;
  /** Autoparka vērtības sasaistes brīdī laukiem, kuros paliek mājaslapas teksts (kamēr Autoparkā nav mainītas, tās nesūta). */
  keep: Record<string, string>;
  /** Lauki, kas mājaslapā bija aizpildīti sasaistes brīdī (pēc salīdzinājuma); «Trūkst» tos nesauc. */
  pageKeys: string[];
  sitePhotos: number;
  at: string;
  error: string;
};

export type V2Web = {
  show: boolean;
  bodyType: string;
  colorLabel: string;
  actionPriceEur: number | null;
  /** null = pēc PVN režīma Dokumentos. */
  vatIncluded: boolean | null;
  warranty: boolean | null;
  tradeIn: boolean | null;
  descriptionLv: string;
  /** Izvēlētās bildes secībā (pirmā - titulbilde); null = izvēle nav veikta. */
  photoIds: string[] | null;
  sync: V2WebSync | null;
};

export const V2_WEB_MAX_PHOTOS = 40;

export const V2_PRICE_SHEET_STATES = ["normal", "soon", "reserved"] as const;
export type V2PriceSheetState = (typeof V2_PRICE_SHEET_STATES)[number];
export function isV2PriceSheetState(v: unknown): v is V2PriceSheetState {
  return typeof v === "string" && (V2_PRICE_SHEET_STATES as readonly string[]).includes(v);
}

export const V2_SAFETY_KEYS = ["esp", "eps", "abs", "airbags"] as const;
export type V2SafetyKey = (typeof V2_SAFETY_KEYS)[number];
export type V2PriceSheetSafety = {
  items: Record<V2SafetyKey, { present: boolean; checked: boolean }>;
  /** "Transportlīdzeklis tehniski atbilst izmantošanai ceļu satiksmē!" */
  roadworthy: boolean;
};

/**
 * Noklusējums auto bez saglabātas drošības izvēles (Nils 20.11): sistēmas ir, bet NAV pārbaudītas.
 * Apliecinājums «tehniski atbilst» ieslēgts tikai auto, kas pieņemts tirdzniecībā (`acceptedForTrade`, CSDD akts);
 * nepieņemtam - izslēgts (lapā «Drīzumā», bez nepatiesa apgalvojuma). Saglabātā izvēle vienmēr uzvar.
 */
export function defaultV2PriceSheetSafety(acceptedForTrade = false): V2PriceSheetSafety {
  const it = { present: true, checked: false };
  return { items: { esp: { ...it }, eps: { ...it }, abs: { ...it }, airbags: { ...it } }, roadworthy: acceptedForTrade };
}

function normalizeRowVisibility(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (/^[a-zA-Z0-9]{1,40}$/.test(k) && typeof v === "boolean") out[k] = v;
    if (Object.keys(out).length >= 60) break;
  }
  return out;
}

export function normalizeV2PriceSheetSafety(raw: unknown): V2PriceSheetSafety | null {
  if (!isObj(raw)) return null;
  // Saglabātajiem ierakstiem trūkstošie lauki kā agrāk (viss ir un pārbaudīts) - veci ieraksti nemainās.
  const all = { present: true, checked: true };
  const base: V2PriceSheetSafety = { items: { esp: { ...all }, eps: { ...all }, abs: { ...all }, airbags: { ...all } }, roadworthy: true };
  const items = isObj(raw.items) ? raw.items : {};
  for (const k of V2_SAFETY_KEYS) {
    const it = isObj(items[k]) ? items[k] : {};
    const present = typeof it.present === "boolean" ? it.present : base.items[k].present;
    base.items[k] = { present, checked: present && (typeof it.checked === "boolean" ? it.checked : base.items[k].checked) };
  }
  if (typeof raw.roadworthy === "boolean") base.roadworthy = raw.roadworthy;
  return base;
}

export type V2HistoryRow = {
  id: string;
  carId: string;
  at: string;
  actorId: string;
  actorName: string;
  field: string;
  from: string;
  to: string;
  undoOf?: string;
};

export type AutoparksV2State = {
  version: 1;
  cars: Record<string, AutoparksCarV2>;
  history: V2HistoryRow[];
};

export const V2_HISTORY_PER_CAR = 500;
/** Klientam 5 s; serverim + 2 s tīkla rezerve. */
export const V2_STATUS_UNDO_CLIENT_MS = 5_000;
export const V2_STATUS_UNDO_SERVER_MS = 7_000;

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, max = 400): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Teksts ar rindām (problēmas, piezīmes): saglabā jaunas rindas. */
function multiline(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\r\n/g, "\n").slice(0, max).trim() : "";
}

/**
 * Ticamas tehnisko datu robežas (Nils 28.10: jaudā bija "23052012 kW" - 1. reģistrācijas datums).
 * Ārpus robežām vērtību nesaglabā un nerāda.
 */
export const V2_TECH_LIMITS = {
  powerKw: { min: 1, max: 2000 },
  displacementCm3: { min: 50, max: 20000 },
  mileageKm: { min: 0, max: 3_000_000 },
} as const;

export function v2PlausibleTech(kind: keyof typeof V2_TECH_LIMITS, n: number | null | undefined): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const { min, max } = V2_TECH_LIMITS[kind];
  return n >= min && n <= max ? n : null;
}

export function v2Num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v.replace(/[\s €]/g, "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function strList(v: unknown, max = 200): string[] {
  return Array.isArray(v) ? [...new Set(v.map((x) => str(x, 80)).filter(Boolean))].slice(0, max) : [];
}

function list<T>(raw: unknown, parse: (row: unknown) => T | null, max = 500): T[] {
  return Array.isArray(raw) ? raw.map(parse).filter((x): x is T => x !== null).slice(0, max) : [];
}

export function emptyCarV2(): AutoparksCarV2 {
  return {
    fields: { plate: "", location: "", arrivedAt: "", make: "", model: "", vin: "", year: "", color: "", owner: "", clientOrder: "" },
    tech: { firstRegDate: "", displacementCm3: null, powerKw: null, tyreSize: "", gearbox: "", engine: "", mileageKm: null, csddCheckedAt: "", keysCount: null, ownersCount: null, secondWheels: "", inspectionUntil: "", vehicleType: "", fuel: "", seats: null, grossMassKg: null, co2GKm: null, tradeActNo: "" },
    sources: {},
    purchase: { auction: "", auctionNo: "", purchaseDate: "", purchasePriceEur: null, transportEur: null, vat: { mode: "", source: "", at: "" } },
    numberCheck: { fileId: "", scannedAt: "", extraFileIds: [] },
    mainPhoto: null,
    photoCheckedAt: "",
    service: { diagFileIds: [], problems: [], notes: "", invoices: [] },
    expenses: [],
    priceSheet: { displayName: "", equipmentLine: "", salePriceEur: null, listPriceEur: null },
  };
}

export function emptyAutoparksV2State(): AutoparksV2State {
  return { version: 1, cars: {}, history: [] };
}

function normalizeProblem(raw: unknown): V2Problem | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id, 80);
  if (!id) return null;
  return {
    id,
    text: multiline(raw.text, 4000),
    fixedByService: raw.fixedByService === true,
    confirmedByUs: raw.confirmedByUs === true,
    confirmedBy: str(raw.confirmedBy, 80),
    at: str(raw.at, 40),
    photoIds: Array.isArray(raw.photoIds) ? raw.photoIds.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, 12) : [],
  };
}

function normalizeAi(raw: unknown): V2InvoiceAi | null {
  if (!isObj(raw)) return null;
  return {
    amountEur: v2Num(raw.amountEur),
    currency: str(raw.currency, 8),
    withVat: typeof raw.withVat === "boolean" ? raw.withVat : null,
    date: str(raw.date, 10),
    confidence: v2Num(raw.confidence),
    at: str(raw.at, 40),
    model: str(raw.model, 60),
    error: str(raw.error, 120),
  };
}

function normalizeInvoice(raw: unknown): V2Invoice | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id, 80);
  const fileId = str(raw.fileId, 80);
  if (!id || !fileId) return null;
  const pages = v2Num(raw.pages);
  return {
    id,
    fileId,
    extraFileIds: strList(raw.extraFileIds, 20),
    pages: pages != null && pages > 0 ? Math.round(pages) : 1,
    date: str(raw.date, 10),
    amountEur: v2Num(raw.amountEur),
    amountBy: str(raw.amountBy, 80),
    amountAt: str(raw.amountAt, 40),
    ai: normalizeAi(raw.ai),
  };
}

function normalizeExpense(raw: unknown): V2Expense | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id, 80);
  if (!id) return null;
  return { id, text: str(raw.text, 300), amountEur: v2Num(raw.amountEur), date: str(raw.date, 10), fileIds: strList(raw.fileIds, 20) };
}

function normalizeSources(raw: unknown): Record<string, V2Source> {
  const out: Record<string, V2Source> = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (/^[a-zA-Z0-9_.]{1,40}$/.test(k) && typeof v === "string" && (V2_SOURCES as readonly string[]).includes(v)) out[k] = v as V2Source;
  }
  return out;
}

export function emptyV2Web(): V2Web {
  return { show: false, bodyType: "", colorLabel: "", actionPriceEur: null, vatIncluded: null, warranty: null, tradeIn: null, descriptionLv: "", photoIds: null, sync: null };
}

function normalizeV2WebSync(raw: unknown): V2WebSync | null {
  if (!isObj(raw)) return null;
  const n = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);
  return {
    siteId: n(raw.siteId),
    slug: str(raw.slug, 200),
    created: raw.created === true,
    contentHash: str(raw.contentHash, 64),
    stateHash: str(raw.stateHash, 64),
    photosHash: str(raw.photosHash, 64),
    sentKeys: strList(raw.sentKeys, 40),
    descBase: multiline(raw.descBase, 8000),
    keep: isObj(raw.keep)
      ? Object.fromEntries(Object.entries(raw.keep).slice(0, 10).flatMap(([k, v]) => (typeof v === "string" && v ? [[k.slice(0, 40), v.slice(0, 1000)]] : [])))
      : {},
    pageKeys: strList(raw.pageKeys, 40),
    sitePhotos: n(raw.sitePhotos),
    at: str(raw.at, 40),
    error: str(raw.error, 60),
  };
}

export function normalizeV2Web(raw: unknown): V2Web | undefined {
  if (!isObj(raw)) return undefined;
  const flag = (v: unknown) => (typeof v === "boolean" ? v : null);
  const price = v2Num(raw.actionPriceEur);
  return {
    show: raw.show === true,
    bodyType: str(raw.bodyType, 20),
    colorLabel: str(raw.colorLabel, 80),
    actionPriceEur: price != null && price > 0 ? price : null,
    vatIncluded: flag(raw.vatIncluded),
    warranty: flag(raw.warranty),
    tradeIn: flag(raw.tradeIn),
    descriptionLv: multiline(raw.descriptionLv, 8000),
    photoIds: Array.isArray(raw.photoIds) ? [...new Set(raw.photoIds.map((x) => str(x, 120)).filter(Boolean))].slice(0, V2_WEB_MAX_PHOTOS) : null,
    sync: normalizeV2WebSync(raw.sync),
  };
}

export function normalizeCarV2(raw: unknown): AutoparksCarV2 {
  const base = emptyCarV2();
  if (!isObj(raw)) return base;
  const tech = isObj(raw.tech) ? raw.tech : {};
  const purchase = isObj(raw.purchase) ? raw.purchase : {};
  const vat = isObj(purchase.vat) ? purchase.vat : {};
  const service = isObj(raw.service) ? raw.service : {};
  const nc = isObj(raw.numberCheck) ? raw.numberCheck : {};
  const photo = isObj(raw.mainPhoto) ? raw.mainPhoto : null;
  const fields = isObj(raw.fields) ? raw.fields : {};
  const ps = isObj(raw.priceSheet) ? raw.priceSheet : {};
  const web = normalizeV2Web(raw.web);
  const mode = typeof vat.mode === "string" && (V2_VAT_MODES as readonly string[]).includes(vat.mode) ? (vat.mode as V2VatMode) : "";
  return {
    fields: {
      plate: str(fields.plate, 16).toUpperCase(),
      location: str(fields.location, 120),
      arrivedAt: str(fields.arrivedAt, 10),
      make: str(fields.make, 60),
      model: str(fields.model, 80),
      vin: str(fields.vin, 32).toUpperCase(),
      year: str(fields.year, 4),
      color: str(fields.color, 40),
      owner: isAutoparksOwner(fields.owner) ? fields.owner : "",
      clientOrder: fields.clientOrder === "1" || fields.clientOrder === "0" ? fields.clientOrder : "",
    },
    tech: {
      firstRegDate: str(tech.firstRegDate, 10),
      displacementCm3: v2Num(tech.displacementCm3),
      powerKw: v2Num(tech.powerKw),
      tyreSize: str(tech.tyreSize, 40),
      gearbox: str(tech.gearbox, 40),
      engine: str(tech.engine, 60),
      mileageKm: v2Num(tech.mileageKm),
      csddCheckedAt: str(tech.csddCheckedAt, 40),
      keysCount: (() => {
        const n = v2CountInput(typeof tech.keysCount === "number" ? tech.keysCount : null, V2_COUNT_MAX.keysCount);
        return typeof n === "number" ? n : null;
      })(),
      ownersCount: (() => {
        const n = v2CountInput(typeof tech.ownersCount === "number" ? tech.ownersCount : null, V2_COUNT_MAX.ownersCount);
        return typeof n === "number" ? n : null;
      })(),
      secondWheels: str(tech.secondWheels, 80),
      inspectionUntil: str(tech.inspectionUntil, 10),
      vehicleType: str(tech.vehicleType, 80),
      fuel: str(tech.fuel, 40),
      seats: v2SaleNum("seats", tech.seats),
      grossMassKg: v2SaleNum("grossMassKg", tech.grossMassKg),
      co2GKm: v2SaleNum("co2GKm", tech.co2GKm),
      tradeActNo: str(tech.tradeActNo, 30).toUpperCase(),
    },
    sources: normalizeSources(raw.sources),
    purchase: {
      auction: str(purchase.auction, 80),
      auctionNo: str(purchase.auctionNo, 60),
      purchaseDate: str(purchase.purchaseDate, 10),
      purchasePriceEur: v2Num(purchase.purchasePriceEur),
      transportEur: v2Num(purchase.transportEur),
      vat: { mode, source: str(vat.source, 40), at: str(vat.at, 40) },
    },
    numberCheck: { fileId: str(nc.fileId, 80), scannedAt: str(nc.scannedAt, 40), extraFileIds: strList(nc.extraFileIds, 20) },
    mainPhoto: photo && str(photo.dropboxId, 120) ? { dropboxId: str(photo.dropboxId, 120), thumbBlobPath: str(photo.thumbBlobPath, 400) } : null,
    photoCheckedAt: str(raw.photoCheckedAt, 40),
    service: {
      diagFileIds: strList(service.diagFileIds, 50),
      problems: list(service.problems, normalizeProblem, 100),
      notes: multiline(service.notes, 8000),
      invoices: list(service.invoices, normalizeInvoice, 100),
    },
    expenses: list(raw.expenses, normalizeExpense, 200),
    priceSheet: {
      displayName: str(ps.displayName, 160),
      equipmentLine: str(ps.equipmentLine, 300),
      salePriceEur: v2Num(ps.salePriceEur),
      listPriceEur: v2Num(ps.listPriceEur),
      safety: normalizeV2PriceSheetSafety(ps.safety),
      sheetState: isV2PriceSheetState(ps.sheetState) ? ps.sheetState : null,
      showPlannedPrice: typeof ps.showPlannedPrice === "boolean" ? ps.showPlannedPrice : null,
      rowVisibility: normalizeRowVisibility(ps.rowVisibility),
    },
    ...(web ? { web } : {}),
  };
}

function normalizeHistoryRow(raw: unknown): V2HistoryRow | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id, 80);
  const carId = str(raw.carId, 80);
  if (!id || !carId) return null;
  const undoOf = str(raw.undoOf, 80);
  return {
    id,
    carId,
    at: str(raw.at, 40),
    actorId: str(raw.actorId, 80),
    actorName: str(raw.actorName, 80),
    field: str(raw.field, 60),
    from: str(raw.from, 300),
    to: str(raw.to, 300),
    ...(undoOf ? { undoOf } : {}),
  };
}

export function normalizeAutoparksV2State(raw: unknown): AutoparksV2State {
  if (!isObj(raw)) return emptyAutoparksV2State();
  const cars: Record<string, AutoparksCarV2> = {};
  if (isObj(raw.cars)) {
    for (const [id, car] of Object.entries(raw.cars)) {
      if (/^[a-zA-Z0-9_-]{1,80}$/.test(id)) cars[id] = normalizeCarV2(car);
    }
  }
  return { version: 1, cars, history: capHistory(list(raw.history, normalizeHistoryRow, 200_000)) };
}

/** Vēsture: ne vairāk kā 500 rindas uz auto (vecākās izkrīt), kopējā secība saglabājas. */
export function capHistory(rows: readonly V2HistoryRow[]): V2HistoryRow[] {
  const keep = new Map<string, number>();
  const out: V2HistoryRow[] = [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const r = rows[i]!;
    const n = keep.get(r.carId) ?? 0;
    if (n >= V2_HISTORY_PER_CAR) continue;
    keep.set(r.carId, n + 1);
    out.push(r);
  }
  return out.reverse();
}

export function carV2Of(state: AutoparksV2State, carId: string): AutoparksCarV2 {
  return state.cars[carId] ?? emptyCarV2();
}

/** CSDD reģistra statuss kabinetā (T8). */
export type V2RegistryStatus = "none" | "accepted" | "removed";

export const V2_REGISTRY_STATUS_LV: Record<V2RegistryStatus, string> = {
  none: "Nav pieņemts",
  accepted: "Pieņemts",
  removed: "Noņemts",
};

export function v2RegistryStatus(car: Pick<AutoparksCar, "registry">): V2RegistryStatus {
  const reg = car.registry;
  if (!reg) return "none";
  if (reg.removedAt || (reg.status && !registryStatusInTrade(reg.status))) return hasTradeAct(reg) || reg.removedAt ? "removed" : "none";
  return hasTradeAct(reg) ? "accepted" : "none";
}

/** Rinda ar avota punktu: `csdd` = zaļš punkts (19:53-7). */
export type V2Value<T> = { value: T; csdd: boolean };

export type AutoparksV2Basics = {
  id: string;
  title: string;
  /** Marka/modelis ar roku labošanai (J29 C): v2 labotā vērtība, ja ir, citādi v1. */
  make: string;
  model: string;
  year: string;
  color: string;
  vin: string;
  plate: string;
  status: AutoparksStatus;
  statusLabel: string;
  owner: "IRISS" | "DZA";
  ownerLabel: string;
  /** «Pasūtījums» (Nils 27.10, agrāk statuss «Pasūtījums»). */
  clientOrder: boolean;
  location: string;
  arrivedAt: string;
  archived: boolean;
  /** 19:31-13: CSDD reģistra odometrs galvenais, ja nav ar roku labots (J29 B papildus); v1 `mileageKm` netiek mainīts. */
  mileageKm: V2Value<number | null>;
  firstRegDate: V2Value<string>;
  displacementCm3: V2Value<number | null>;
  powerKw: V2Value<number | null>;
  tyreSize: V2Value<string>;
  /** J30: ar roku ievadīta, citādi CSDD tirdzniecības reģistra `registry.gearbox`. */
  gearbox: V2Value<string>;
  /** J30: ar roku ievadīts dzinēja apraksts; tukšs = cenu lapā rēķina no tilpuma+jaudas. */
  engine: V2Value<string>;
  registry: { status: V2RegistryStatus; actNo: string; actDate: string; known: boolean };
  hasPhoto: boolean;
  /** IRISS 18.11: no izsoles - atslēgas, īpašnieki, otrs disku komplekts, TA/HU (ar roku, nav CSDD). */
  extras: { keysCount: number | null; ownersCount: number | null; secondWheels: string; inspectionUntil: string };
  /**
   * Cenu lapas obligātie lauki (Nils 20.11): ar roku / CSDD tehniskie dati -> CSDD tirdzniecības reģistrs.
   * Neobligāts tipā tikai vecu testu/klientu dēļ - `autoparksV2Basics` vienmēr aizpilda.
   */
  sale?: {
    vehicleType: V2Value<string>;
    fuel: V2Value<string>;
    seats: V2Value<number | null>;
    grossMassKg: V2Value<number | null>;
    co2GKm: V2Value<number | null>;
    tradeActNo: V2Value<string>;
  };
};

/** `v2` - ar roku labotā marka/modelis (J29 C) aizstāj v1 vērtību attēlošanā; v1 pats netiek mainīts. */
export function autoparksV2Title(
  car: Pick<AutoparksCar, "make" | "model" | "registry">,
  v2?: Pick<AutoparksCarV2, "fields">,
): string {
  const make = v2?.fields.make || car.make;
  const model = v2?.fields.model || car.model;
  const own = `${make} ${model}`.replace(/\s+/g, " ").trim();
  return own || (car.registry?.makeModel ?? "").trim() || "Auto";
}

export function autoparksV2Basics(car: AutoparksCar, v2: AutoparksCarV2): AutoparksV2Basics {
  const reg = car.registry;
  const regOdo = reg?.odometerKm ?? null;
  const regFirst = reg?.firstRegDate ?? "";
  const owner: AutoparksOwner = isAutoparksOwner(v2.fields.owner) ? v2.fields.owner : autoparksOwner(car);
  const csdd = (key: string) => v2.sources[key] === "csdd" || v2.sources[key] === "csdd_reg" || v2.sources[key] === "vin";
  return {
    id: car.id,
    title: autoparksV2Title(car, v2),
    make: v2.fields.make || car.make,
    model: v2.fields.model || car.model,
    year: v2.fields.year || car.year,
    color: v2.fields.color || car.color,
    vin: v2.fields.vin || car.vin,
    plate: v2.fields.plate || car.plate,
    status: car.status,
    statusLabel: AUTOPARKS_STATUS_LV[car.status],
    owner,
    ownerLabel: AUTOPARKS_OWNER_LV[owner],
    clientOrder: v2.fields.clientOrder ? v2.fields.clientOrder === "1" : Boolean(car.clientOrder),
    location: v2.fields.location || car.location,
    // J52b LABOJUMS: kad "Atvests" ar roku notīrīts (v2 pārraksts = ""), tas vairs nedrīkst
    // atgriezties pie v1 vērtības - `sources.arrivedAt === "manual"` nozīmē v2 vērtība (arī tukša) ir galīgā.
    arrivedAt: v2.sources.arrivedAt === "manual" ? v2.fields.arrivedAt : v2.fields.arrivedAt || car.arrivedAt,
    archived: autoparksCarArchived(car),
    mileageKm:
      v2.tech.mileageKm != null
        ? { value: v2.tech.mileageKm, csdd: csdd("tech.mileageKm") }
        : regOdo != null
          ? { value: regOdo, csdd: true }
          : { value: car.mileageKm, csdd: false },
    firstRegDate: v2.tech.firstRegDate
      ? { value: v2.tech.firstRegDate, csdd: csdd("tech.firstRegDate") }
      : { value: regFirst, csdd: Boolean(regFirst) },
    displacementCm3: (() => {
      const value = v2PlausibleTech("displacementCm3", v2.tech.displacementCm3);
      return { value, csdd: value != null && csdd("tech.displacementCm3") };
    })(),
    powerKw: (() => {
      const value = v2PlausibleTech("powerKw", v2.tech.powerKw);
      return { value, csdd: value != null && csdd("tech.powerKw") };
    })(),
    tyreSize: { value: v2.tech.tyreSize, csdd: false },
    gearbox: v2.tech.gearbox ? { value: v2.tech.gearbox, csdd: false } : { value: reg?.gearbox ?? "", csdd: Boolean(reg?.gearbox) },
    engine: { value: v2.tech.engine, csdd: false },
    registry: {
      status: v2RegistryStatus(car),
      actNo: reg?.tradeActNo ?? "",
      actDate: reg?.tradeActDate ?? "",
      known: Boolean(reg?.importedAt || reg?.tradeActNo || reg?.removedAt),
    },
    hasPhoto: Boolean(v2.mainPhoto),
    extras: {
      keysCount: v2.tech.keysCount,
      ownersCount: v2.tech.ownersCount,
      secondWheels: v2.tech.secondWheels,
      inspectionUntil: v2.tech.inspectionUntil,
    },
    sale: {
      vehicleType: v2.tech.vehicleType ? { value: v2.tech.vehicleType, csdd: csdd("tech.vehicleType") } : { value: reg?.vehicleType ?? "", csdd: Boolean(reg?.vehicleType) },
      fuel: v2.tech.fuel ? { value: v2.tech.fuel, csdd: csdd("tech.fuel") } : { value: reg?.fuel ?? "", csdd: Boolean(reg?.fuel) },
      seats: v2.tech.seats != null ? { value: v2.tech.seats, csdd: csdd("tech.seats") } : { value: reg?.seats || null, csdd: Boolean(reg?.seats) },
      grossMassKg:
        v2.tech.grossMassKg != null ? { value: v2.tech.grossMassKg, csdd: csdd("tech.grossMassKg") } : { value: reg?.grossMassKg || null, csdd: Boolean(reg?.grossMassKg) },
      co2GKm: v2.tech.co2GKm != null ? { value: v2.tech.co2GKm, csdd: csdd("tech.co2GKm") } : { value: reg?.co2GKm ?? null, csdd: reg?.co2GKm != null },
      tradeActNo: v2.tech.tradeActNo ? { value: v2.tech.tradeActNo, csdd: false } : { value: reg?.tradeActNo ?? "", csdd: Boolean(reg?.tradeActNo) },
    },
  };
}

/**
 * Statusa atsaukšana (T10): tikai tā pati persona, tikai pēdējā statusa maiņa, tikai loga laikā un tikai,
 * ja statuss joprojām ir tas, uz ko mainīja (citādi kāds cits jau mainīja - nekas netiek pārrakstīts).
 */
export function decideStatusUndo(input: {
  history: readonly V2HistoryRow[];
  rowId: string;
  actorId: string;
  currentStatus: AutoparksStatus;
  nowMs: number;
}): { ok: true; row: V2HistoryRow; revertTo: AutoparksStatus } | { ok: false; reason: "not_found" | "expired" | "changed" | "not_owner" } {
  const row = input.history.find((r) => r.id === input.rowId);
  if (!row || row.field !== "status" || row.undoOf) return { ok: false, reason: "not_found" };
  if (row.actorId !== input.actorId) return { ok: false, reason: "not_owner" };
  const at = Date.parse(row.at);
  if (!Number.isFinite(at) || input.nowMs - at > V2_STATUS_UNDO_SERVER_MS || input.nowMs < at - 60_000) return { ok: false, reason: "expired" };
  const later = input.history.some((r) => r.carId === row.carId && r.field === "status" && r.at > row.at);
  if (later || input.currentStatus !== row.to) return { ok: false, reason: "changed" };
  return { ok: true, row, revertTo: row.from as AutoparksStatus };
}
