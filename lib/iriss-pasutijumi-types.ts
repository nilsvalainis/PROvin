/**
 * IRISS admin — pasūtījumu ieraksti (JSON uz disku, neatkarīgi no PROVIN Stripe pasūtījumiem).
 */

import type { IrissCriteriaV1 } from "@/lib/iriss-criteria-types";
import type { IrissAdvanceDraft } from "@/lib/iriss-advance";
import type { IrissCommunicationEvent } from "@/lib/iriss-communication-timeline";
import type { IrissOfferBlock } from "@/lib/iriss-offer-blocks";
import type { IrissOrderPhotoAlbum } from "@/lib/iriss-order-photos";

export type IrissOfferAttachment = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  /** Tukšs, ja attēls ir Blob (`blobPath`). Vecie ieraksti var saturēt dataUrl. */
  dataUrl: string;
  /** Vercel Blob / FS ceļš. Migrācija atstāj dataUrl, ja augšupielāde neizdodas. */
  blobPath?: string;
  blobUrl?: string;
  /** Mazā JPEG miniatūra režģim. Pilnais attēls paliek `blobPath` / `dataUrl`. */
  thumbDataUrl?: string;
  thumbBlobPath?: string;
  thumbUrl?: string;
  /** Dropbox faila id (/STOCK). Saglabājot serveris bildi ielādē Blob; Dropbox netiek mainīts. */
  dropboxId?: string;
};

/** Maks. attēlu / pielikumu skaits vienā piedāvājumā (JSON PATCH ~12 MB ierobežojums). */
export const IRISS_MAX_OFFER_ATTACHMENTS = 60;

export const IRISS_GENERATED_DOCUMENT_KINDS = ["contract", "cost_estimate"] as const;
export type IrissGeneratedDocumentKind = (typeof IRISS_GENERATED_DOCUMENT_KINDS)[number];

export const IRISS_GENERATED_DOCUMENT_KIND_LV: Record<IrissGeneratedDocumentKind, string> = {
  contract: "Pasūtījuma līgums",
  cost_estimate: "Izmaksu tāme",
};

export type IrissGeneratedDocument = {
  id: string;
  kind: IrissGeneratedDocumentKind;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string;
  blobPath: string;
  blobUrl?: string;
};

export const IRISS_GOOGLE_CONTACT_STATUSES = ["saved", "error", "unconfigured", "skipped"] as const;
export type IrissGoogleContactStatus = (typeof IRISS_GOOGLE_CONTACT_STATUSES)[number];

export type IrissOfferRecord = {
  id: string;
  title: string;
  brandModel: string;
  /** VIN, ja zināms. Tukšs vecajos JSON. */
  vin: string;
  /** Legacy lauks (saglabājam atpakaļsaderībai). */
  year: string;
  /** Legacy lauks (saglabājam atpakaļsaderībai). */
  mileage: string;
  /** Legacy lauks (saglabājam atpakaļsaderībai). */
  priceGermany: string;
  /** Legacy lauks (saglabājam atpakaļsaderībai). */
  comment: string;
  /** Pamatinformācija (jaunā struktūra). */
  firstRegistration: string;
  odometerReading: string;
  transmission: string;
  location: string;
  fuel: string;
  driveType: string;
  powerKw: string;
  engineDisplacement: string;
  color: string;
  bodyTypeOffer: string;
  doorCount: string;
  emissionClass: string;
  originCountry: string;
  auctionPlatform: string;
  auctionStockNumber: string;
  auctionEndAt: string;
  vatStatus: string;
  damageGrade: string;
  equipmentHighlights: string;
  estimatedTotalPrice: string;
  keyCount: string;
  /** Vispārējais novērtējums — checkbox lauki. */
  hasFullServiceHistory: boolean;
  hasFactoryPaint: boolean;
  hasNoRustBody: boolean;
  hasSecondWheelSet: boolean;
  specialNotes: string;
  visualAssessment: string;
  technicalAssessment: string;
  summary: string;
  /** Cenu bloks. */
  carPrice: string;
  deliveryPrice: string;
  commissionFee: string;
  offerValidDays: string;
  /** Derīgs līdz (YYYY-MM-DD, Europe/Riga dienas beigas). Tukšs vecajos JSON. */
  validUntil: string;
  /** Precīzs termiņš UTC ISO (ievade Rīgas laikā). Vienīgais termiņa avots taimerim un lēmumam. Vecajos JSON nav. */
  validUntilAt?: string;
  /** No kurienes veidots: "autoparks:<id>" | "logistics:<id>". Vecajos JSON nav. */
  sourceRef?: string;
  attachments: IrissOfferAttachment[];
  /** Vāka foto id. Tukšs: pirmais attēls. */
  coverAttachmentId?: string;
  /** Rediģējami PDF/UI bloki. Vecie JSON šo lauku nesatur. */
  blocks?: IrissOfferBlock[];
  createdAt: string;
  updatedAt: string;
};

/** Saraksta statuss (vizuālais + filtrs) — saglabāts pasūtījuma JSON. */
export const IRISS_PASUTIJUMS_LIST_STATUSES = [
  "active",
  "searching",
  "offered",
  "reserved",
  "completed",
  "inactive",
] as const;

export type IrissPasutijumsListStatus = (typeof IRISS_PASUTIJUMS_LIST_STATUSES)[number];

/** P5 (Nils 20.11): vecie lauki rāda posmu nosaukumus (Aktīvs/Meklē -> Meklējam, Izpildīts -> Pārdots). */
export const IRISS_PASUTIJUMS_LIST_STATUS_LV: Record<IrissPasutijumsListStatus, string> = {
  active: "Meklējam",
  searching: "Meklējam",
  offered: "Piedāvāts",
  reserved: "Rezervēts",
  completed: "Pārdots",
  inactive: "Neaktīvs",
};

/**
 * P5 (Nils 20.11): viens pasūtījuma statusa ceļš. Posmu aprēķina lasot (`lib/iriss-order-stage.ts`)
 * no `listStatus`, `dealWorkflowStatus`, PD un Autoparka - glabātie JSON netiek pārrakstīti.
 */
export const IRISS_ORDER_STAGES = ["searching", "offered", "reserved", "transit", "sold", "inactive"] as const;
export type IrissOrderStage = (typeof IRISS_ORDER_STAGES)[number];
/** Ceļa posmi (bez «Neaktīvs»). */
export const IRISS_ORDER_PATH_STAGES = ["searching", "offered", "reserved", "transit", "sold"] as const;

export const IRISS_ORDER_STAGE_LV: Record<IrissOrderStage, string> = {
  searching: "Meklējam",
  offered: "Piedāvāts",
  reserved: "Rezervēts",
  transit: "Ceļā",
  sold: "Pārdots",
  inactive: "Neaktīvs",
};

/**
 * Īsa norāde statusa izvēlnē: vai šajā posmā sistēma pati meklē auto avotos (izsoles, mobile.de/AutoScout24).
 * Jāsakrīt ar `isIrissPasutijumsSearchingStatus` (tests to pārbauda).
 */
export const IRISS_ORDER_STAGE_SEARCH_LV: Record<IrissOrderStage, "meklē" | "nemeklē"> = {
  searching: "meklē",
  offered: "meklē",
  reserved: "nemeklē",
  transit: "nemeklē",
  sold: "nemeklē",
  inactive: "nemeklē",
};

export function isIrissOrderStage(v: unknown): v is IrissOrderStage {
  return typeof v === "string" && (IRISS_ORDER_STAGES as readonly string[]).includes(v);
}

/** Admin statusa izvēle un filtri — tikai šie četri (saglabātajos JSON var palikt searching/offered). */
export const IRISS_PASUTIJUMS_PICKER_STATUSES = ["active", "reserved", "completed", "inactive"] as const;

export type IrissPasutijumsPickerStatus = (typeof IRISS_PASUTIJUMS_PICKER_STATUSES)[number];

export const IRISS_PASUTIJUMS_PICKER_STATUS_LV: Record<IrissPasutijumsPickerStatus, string> = {
  active: "Meklējam",
  reserved: "Rezervēts",
  completed: "Pārdots",
  inactive: "Neaktīvs",
};

/** Read-time: searching/offered → Aktīvs; pārējie 1:1. */
export function canonicalIrissPasutijumsListStatus(st: IrissPasutijumsListStatus): IrissPasutijumsPickerStatus {
  if (st === "reserved" || st === "completed" || st === "inactive") return st;
  return "active";
}

export function displayIrissPasutijumsListStatusLabel(st: IrissPasutijumsListStatus): string {
  return IRISS_PASUTIJUMS_LIST_STATUS_LV[st] ?? IRISS_PASUTIJUMS_PICKER_STATUS_LV[canonicalIrissPasutijumsListStatus(st)];
}

export const IRISS_PASUTIJUMS_WORKING_STATUSES: readonly IrissPasutijumsListStatus[] = [
  "active",
  "searching",
  "offered",
  "reserved",
];

/**
 * Statusi, kuros sistēma pati meklē auto avotos (Nils 24.11): Rezervēts meklēšanu aptur tāpat kā Pārdots un Neaktīvs.
 * «Working» paliek plašāks - rezervēts pasūtījums vēl ir dzīvs (pavadzīmes, manuāla auto piešķiršana, jau atrastie auto).
 */
export const IRISS_PASUTIJUMS_SEARCHING_STATUSES: readonly IrissPasutijumsListStatus[] = ["active", "searching", "offered"];

export function isIrissPasutijumsListStatus(v: unknown): v is IrissPasutijumsListStatus {
  return typeof v === "string" && (IRISS_PASUTIJUMS_LIST_STATUSES as readonly string[]).includes(v);
}

export function parseIrissPasutijumsListStatus(v: unknown): IrissPasutijumsListStatus {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (isIrissPasutijumsListStatus(s)) return s;
  return "active";
}

export function isIrissPasutijumsWorkingStatus(s: IrissPasutijumsListStatus): boolean {
  return (IRISS_PASUTIJUMS_WORKING_STATUSES as readonly string[]).includes(s);
}

/** Vai pasūtījumam automātiski lasa avotus un piesaista jaunus sludinājumus. */
export function isIrissPasutijumsSearchingStatus(s: IrissPasutijumsListStatus): boolean {
  return (IRISS_PASUTIJUMS_SEARCHING_STATUSES as readonly string[]).includes(s);
}

/** Meklēšanas slēdzis (Nils 24.11): ar roku pārrakstīts statusa noklusējums. Nav lauka = statusa noklusējums. */
export type IrissSearchOverride = "on" | "off";

export function parseIrissSearchOverride(v: unknown): IrissSearchOverride | undefined {
  return v === "on" || v === "off" ? v : undefined;
}

type IrissSearchInput = {
  listStatus?: IrissPasutijumsListStatus | string | null;
  searchOverride?: IrissSearchOverride | string | null;
  deletedAt?: string | null;
};

/**
 * Faktiskā meklēšana - vienīgā vieta, kur to izlemj (avoti, sync, mobile.de/AutoScout24 auto ielāde, auto piesaiste, UI).
 * Izdzēsts pasūtījums nemeklē nekad; citādi slēdzis, ja ir; citādi statusa noklusējums.
 */
export function isIrissPasutijumsSearchOn(rec: IrissSearchInput): boolean {
  if ((rec.deletedAt ?? "").trim()) return false;
  const override = parseIrissSearchOverride(rec.searchOverride);
  if (override) return override === "on";
  return (IRISS_PASUTIJUMS_SEARCHING_STATUSES as readonly string[]).includes(rec.listStatus || "active");
}

/** Slēdža vērtība glabāšanai: ja sakrīt ar statusa noklusējumu - tukšs (undefined). */
export function irissSearchOverrideFor(listStatus: IrissPasutijumsListStatus, on: boolean): IrissSearchOverride | undefined {
  return isIrissPasutijumsSearchingStatus(listStatus) === on ? undefined : on ? "on" : "off";
}

export const IRISS_SEARCH_SWITCH_LV = { on: "Meklē", off: "Nemeklē" } as const;

export type IrissDzintarzemeTameCommissionVariant = "A" | "B" | "C";

export type IrissDzintarzemeTameExtraDraft = {
  id: string;
  label: string;
  netStr: string;
};

/** Dzintarzeme Auto tāmes forma — autosaglabājas ar pasūtījumu (`PATCH`). */
export type IrissDzintarzemeTameDraft = {
  /** Ja tukšs, tāmes PDF / lauki izmanto pasūtījuma `brandModel`. */
  tameBrandModel: string;
  tameVin: string;
  /** Tāmes forma (Nils 28.10): auto gads un nobraukums. */
  tameYearStr?: string;
  tameMileageStr?: string;
  tameAutoPriceStr: string;
  tameApplyVatAuto: boolean;
  tameCommissionVariant: IrissDzintarzemeTameCommissionVariant;
  /** C variants: fiksēta komisija EUR (neto). */
  tameCommissionManualEurStr: string;
  /** C variants: papildu % no atlikuma pēc iemaksas. */
  tameCommissionManualPercentStr: string;
  tameDepositPercent: number;
  tameTransportStr: string;
  tameChemicalStr: string;
  tamePolishingStr: string;
  tamePaintingStr: string;
  tameLeasingValuationStr: string;
  tameExtras: IrissDzintarzemeTameExtraDraft[];
};

export function defaultIrissDzintarzemeTameDraft(): IrissDzintarzemeTameDraft {
  return {
    tameBrandModel: "",
    tameVin: "",
    tameYearStr: "",
    tameMileageStr: "",
    tameAutoPriceStr: "",
    tameApplyVatAuto: false,
    tameCommissionVariant: "A",
    tameCommissionManualEurStr: "",
    tameCommissionManualPercentStr: "",
    tameDepositPercent: 20,
    tameTransportStr: "",
    tameChemicalStr: "",
    tamePolishingStr: "",
    tamePaintingStr: "",
    tameLeasingValuationStr: "",
    tameExtras: [],
  };
}

function clipStr(v: unknown, max: number): string {
  const t = typeof v === "string" ? v : "";
  return t.length > max ? t.slice(0, max) : t;
}

export function normalizeIrissDzintarzemeTameDraft(raw: unknown): IrissDzintarzemeTameDraft {
  const d = defaultIrissDzintarzemeTameDraft();
  if (!raw || typeof raw !== "object") return d;
  const o = raw as Record<string, unknown>;
  const depRaw = typeof o.tameDepositPercent === "number" ? o.tameDepositPercent : Number.parseInt(String(o.tameDepositPercent ?? ""), 10);
  const dep = Number.isFinite(depRaw) ? Math.min(100, Math.max(0, Math.round(depRaw))) : d.tameDepositPercent;
  const variantRaw = o.tameCommissionVariant;
  const variant: IrissDzintarzemeTameCommissionVariant =
    variantRaw === "B" || variantRaw === "C" ? variantRaw : "A";
  const extrasRaw = o.tameExtras;
  const extras: IrissDzintarzemeTameExtraDraft[] = [];
  if (Array.isArray(extrasRaw)) {
    for (const row of extrasRaw.slice(0, 24)) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      const idRaw = typeof r.id === "string" ? r.id.trim() : "";
      const id = idRaw.length > 0 ? idRaw.slice(0, 48) : `gen-${extras.length}`;
      extras.push({
        id,
        label: clipStr(r.label, 200),
        netStr: clipStr(r.netStr, 32),
      });
    }
  }
  return {
    tameBrandModel: clipStr(o.tameBrandModel, 400),
    tameVin: clipStr(o.tameVin, 32),
    tameYearStr: clipStr(o.tameYearStr, 8),
    tameMileageStr: clipStr(o.tameMileageStr, 16),
    tameAutoPriceStr: clipStr(o.tameAutoPriceStr, 32),
    tameApplyVatAuto: Boolean(o.tameApplyVatAuto),
    tameCommissionVariant: variant,
    tameCommissionManualEurStr: clipStr(o.tameCommissionManualEurStr, 32),
    tameCommissionManualPercentStr: clipStr(o.tameCommissionManualPercentStr, 32),
    tameDepositPercent: dep,
    tameTransportStr: clipStr(o.tameTransportStr, 32),
    tameChemicalStr: clipStr(o.tameChemicalStr, 32),
    tamePolishingStr: clipStr(o.tamePolishingStr, 32),
    tamePaintingStr: clipStr(o.tamePaintingStr, 32),
    tameLeasingValuationStr: clipStr(o.tameLeasingValuationStr, 32),
    tameExtras: extras,
  };
}

export type IrissStatusHistoryEntry = {
  from: IrissPasutijumsListStatus;
  to: IrissPasutijumsListStatus;
  at: string;
  by: string;
  reason?: string;
  /** Nils 20.11 (audits 3): maiņu veica automātika, jo šis Autoparka auto kļuva «Pārdots» (atsaukšanai). */
  autoparksCarId?: string;
  /** P5: posms pēc maiņas ar roku (neobligāts; vecie ieraksti bez tā). */
  stage?: IrissOrderStage;
};

export type IrissPasutijumsRecord = {
  id: string;
  createdAt: string;
  updatedAt: string;
  pinnedAt: string;
  /** Optimistic concurrency. Vecie JSON bez lauka = 0. */
  workspaceRevision: number;
  /** Saraksta / darba plūsmas statuss. */
  listStatus: IrissPasutijumsListStatus;
  /** Kad listStatus pēdējoreiz mainīts (ISO). Vecie JSON var būt tukši. */
  statusChangedAt?: string;
  /** Statusu vēsture. Aditīvs lauks, vecie JSON bez tā. */
  statusHistory?: IrissStatusHistoryEntry[];
  /** Neaktīvs iemesls (neobligāts). */
  inactiveReason?: string;
  /** Meklēšanas slēdzis ar roku; notīrās, mainot statusu. Vecajos JSON nav. */
  searchOverride?: IrissSearchOverride;
  /** Mīkstā dzēšana. Tukšs / nav = redzams sarakstā. */
  deletedAt?: string;
  /** Tombstones: lauks → iztukšošanas laiks ms. Tukšais uzvar, ja jaunāks. */
  clearedFields?: Record<string, number>;
  /** Lauka pēdējās izmaiņas ms. Konflikta merge ņem jaunāko. */
  fieldUpdatedAt?: Record<string, number>;
  clientFirstName: string;
  clientLastName: string;
  phone: string;
  email: string;
  /** Google People API kontakts (idempotents). Tukšs, ja nav sinhronizēts. */
  googleContactResourceName?: string;
  googleContactStatus?: IrissGoogleContactStatus;
  googleContactUpdatedAt?: string;
  googleContactError?: string;
  orderDate: string;
  brandModel: string;
  /** Modeļa paplašinājums (S-line, M Sport). Tukšs vecajos JSON. */
  modelExtension: string;
  /** VIN, ja zināms. Tukšs vecajos JSON. */
  vin: string;
  productionYears: string;
  totalBudget: string;
  engineType: string;
  transmission: string;
  bodyType: string;
  driveType: string;
  seatCount: string;
  maxMileage: string;
  preferredColors: string;
  nonPreferredColors: string;
  interiorFinish: string;
  /** Jauda (kW) specifikācijā, ne tikai no teksta. */
  powerKw: string;
  damageTolerance: string;
  /** Nils 28.10 (jaunā forma): "all" = budžetā viss ar piegādi, "car" = tikai auto; tukšs vecajos JSON. */
  budgetIncludes?: string;
  /** Durvju skaits (piem., "5"); tukšs vecajos JSON. */
  doors?: string;
  /** Izsolēm: maks. pieļaujamās remonta izmaksas, € (teksts); tukšs vecajos JSON. */
  maxRepairCostEur?: string;
  /** "dealer" = tikai dīleri, "any" = arī privāti; tukšs vecajos JSON. */
  sellerType?: string;
  preferredCountries: string;
  /** Klienta finansējuma % no kopējā budžeta (0 = nav izvēlēts). */
  clientFinancingPercent: number;
  /** Darījuma detaļas — PDF attēlo tikai ieķeksētos (vērtība "Jā"). */
  dealLeasingOrCredit: boolean;
  dealClientFinancing100: boolean;
  dealClientFinancing20: boolean;
  dealVat21Required: boolean;
  dealServiceStartDeposit: boolean;
  dealEkki: boolean;
  /** Darījuma plūsmas statuss. Tukšs vecajos JSON - neraksta, kamēr operators nav izvēlējies. */
  dealWorkflowStatus?: string;
  equipmentRequired: string;
  equipmentDesired: string;
  /** Piezīmes aģentam. Iekšējas, nav PDF. Tukšs vecajos JSON. */
  agentNotes: string;
  notes: string;
  /** Iekšējās piezīmes. Nav PDF un nav klienta izeja. Tukšs vecajos JSON. */
  internalNotes: string;
  /**
   * Sludinājumu platformu saites (masīvi; vecais JSON var būt viena virkne).
   * Kārtība saglabājas. Tukša forma: `[""]`.
   */
  listingLinkMobile: string[];
  listingLinkAutobid: string[];
  listingLinkOpenline: string[];
  listingLinkAuto1: string[];
  listingLinkEcarstrade: string[];
  /**
   * Operators ir rediģējis vai dzēsis eCarsTrade saites. Fona ģenerēšana
   * tās vairs nepapildina. Vecie JSON bez lauka = nav manuāls.
   */
  ecarstradeLinksManual?: boolean;
  /** „Citi” — vairākas rindas; tukšās pirms saglabāšanas var apvienot. */
  listingLinksOther: string[];
  /** Dzintarzeme Auto izmaksu tāmes lauki (admin autosaglabāšana). */
  dzintarzemeTameDraft: IrissDzintarzemeTameDraft;
  /** Avanss / depozīts. Vecie JSON šo lauku nesatur. */
  advance?: IrissAdvanceDraft;
  /** Operatora komunikācijas žurnāls. Vecie JSON šo lauku nesatur. */
  communicationEvents?: IrissCommunicationEvent[];
  /** Apskates foto. Vecie JSON šo lauku nesatur. */
  inspectionPhotos?: IrissOrderPhotoAlbum;
  /** Dokumentu foto. Vecie JSON šo lauku nesatur. */
  documentPhotos?: IrissOrderPhotoAlbum;
  /** Piedāvājumi klientam (var būt vairāki). */
  offers: IrissOfferRecord[];
  /** Ģenerētie PDF (līgums, tāme). Jaunākie pirmie. */
  generatedDocuments?: IrissGeneratedDocument[];
  /**
   * Aditīvi kritēriji ar vairākiem filtriem. Vecie JSON šo lauku nesatur.
   * Migrācija to neraksta. Teksta lauki un saišu masīvi paliek. Krāsa šajā shēmā nav.
   */
  criteria?: IrissCriteriaV1;
};

export type IrissPasutijumsListRow = {
  id: string;
  createdAt: string;
  updatedAt: string;
  pinnedAt: string;
  listStatus: IrissPasutijumsListStatus;
  /** Meklēšanas slēdzis ar roku (nav = statusa noklusējums). */
  searchOverride?: IrissSearchOverride;
  /** Mīkstā dzēšana. Tukšs / nav = redzams parastajā sarakstā. */
  deletedAt?: string;
  clientFirstName: string;
  clientLastName: string;
  orderDate: string;
  brandModel: string;
  vin: string;
  totalBudget: string;
  phone: string;
  productionYears: string;
  engineType: string;
  transmission: string;
  bodyType: string;
  driveType: string;
  seatCount: string;
  maxMileage: string;
  preferredColors: string;
  nonPreferredColors: string;
  interiorFinish: string;
  dealLeasingOrCredit: boolean;
  dealClientFinancing100: boolean;
  dealClientFinancing20: boolean;
  dealVat21Required: boolean;
  dealServiceStartDeposit: boolean;
  dealEkki: boolean;
  equipmentRequired: string;
  equipmentDesired: string;
  notes: string;
  email: string;
  /**
   * Gatava etiķete sarakstam (`120 kW`), rēķināta no dzinēja/aprīkojuma teksta.
   * Tukšs, ja jauda nav nolasāma.
   */
  powerKwLabel: string;
  listingLinkMobile: string[];
  listingLinkAutobid: string[];
  listingLinkOpenline: string[];
  listingLinkAuto1: string[];
  listingLinkEcarstrade: string[];
  listingLinksOther: string[];
  /** Jaunākā piedāvājuma validUntil (YYYY-MM-DD). Tukšs vecajos JSON. */
  latestOfferValidUntil?: string;
  hasExpiredOffer?: boolean;
  /** P5: darījuma lauks posma aprēķinam. Nav vecajā indeksā (tad indekss tiek pārbūvēts). */
  dealWorkflowStatus?: string;
  /** P5: avansa datums (atzīme «Avanss ✓»). */
  advancePaidAt?: string;
  /** Kritēriji sludinājumu vērtēšanai ar pielaidi (bez personas datiem). Nav vecajā indeksā - tad indekss tiek pārbūvēts. */
  fit?: import("@/lib/iriss-order-fit").IrissOrderFit;
  /** Piedāvājumu VIN un nosaukums: pasūtījumu saraksts pēc tiem zina, kurš sludinājums jau ir «Piedāvāts». */
  offerRefs?: { vin: string; brandModel: string }[];
  /** P5: servera aprēķinātie PD/Autoparka signāli (indeksā netiek glabāti). */
  stageSignals?: IrissOrderStageSignals;
};

/** P5: ārējie signāli posmam - PD un Autoparks (aprēķina serverī, glabātajos JSON nav). */
export type IrissOrderStageSignals = {
  /** Piesaistīts PD statusā «Nosūtīts» (termiņš nav beidzies). */
  pdSent?: { label: string; at: string };
  /** Saistītais Autoparka auto (apstiprināts PD vai tas pats VIN). */
  car?: { status: string; label: string };
};

/** Saraksta kārtība (Blob/FS JSON) — piespraustie un pārējie atsevišķi. */
export type IrissPasutijumiListOrder = { pinnedOrder: string[]; unpinnedOrder: string[] };

export const IRISS_DEAL_DETAIL_OPTIONS = [
  { key: "dealLeasingOrCredit", label: "Līzings, kredīts" },
  { key: "dealClientFinancing100", label: "Klienta finansējums 100%" },
  { key: "dealClientFinancing20", label: "Klienta finansējums 20%" },
  { key: "dealVat21Required", label: "Obligāta cena ar PVN 21%" },
  { key: "dealServiceStartDeposit", label: "Depozīts (pakalpojuma uzsākšanai)" },
  { key: "dealEkki", label: "EKKI" },
] as const satisfies ReadonlyArray<{ key: keyof IrissPasutijumsRecord; label: string }>;

export function emptyIrissOfferRecord(id: string, nowIso: string, title = "Piedāvājums 1"): IrissOfferRecord {
  return {
    id,
    title,
    brandModel: "",
    vin: "",
    year: "",
    mileage: "",
    priceGermany: "",
    comment: "",
    firstRegistration: "",
    odometerReading: "",
    transmission: "",
    location: "",
    fuel: "",
    driveType: "",
    powerKw: "",
    engineDisplacement: "",
    color: "",
    bodyTypeOffer: "",
    doorCount: "",
    emissionClass: "",
    originCountry: "",
    auctionPlatform: "",
    auctionStockNumber: "",
    auctionEndAt: "",
    vatStatus: "",
    damageGrade: "",
    equipmentHighlights: "",
    estimatedTotalPrice: "",
    keyCount: "",
    hasFullServiceHistory: false,
    hasFactoryPaint: false,
    hasNoRustBody: false,
    hasSecondWheelSet: false,
    specialNotes: "",
    visualAssessment: "",
    technicalAssessment: "",
    summary: "",
    carPrice: "",
    deliveryPrice: "",
    commissionFee: "",
    offerValidDays: "",
    validUntil: "",
    attachments: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function emptyIrissPasutijums(id: string, nowIso: string): IrissPasutijumsRecord {
  const d = nowIso.slice(0, 10);
  return {
    id,
    createdAt: nowIso,
    updatedAt: nowIso,
    pinnedAt: "",
    workspaceRevision: 0,
    listStatus: "active",
    clientFirstName: "",
    clientLastName: "",
    phone: "",
    email: "",
    orderDate: d,
    brandModel: "",
    modelExtension: "",
    vin: "",
    productionYears: "",
    totalBudget: "",
    engineType: "",
    transmission: "",
    bodyType: "",
    driveType: "",
    seatCount: "",
    maxMileage: "",
    preferredColors: "",
    nonPreferredColors: "",
    interiorFinish: "",
    powerKw: "",
    damageTolerance: "",
    budgetIncludes: "",
    doors: "",
    maxRepairCostEur: "",
    sellerType: "",
    preferredCountries: "",
    clientFinancingPercent: 0,
    dealLeasingOrCredit: false,
    dealClientFinancing100: false,
    dealClientFinancing20: false,
    dealVat21Required: false,
    dealServiceStartDeposit: false,
    dealEkki: false,
    equipmentRequired: "",
    equipmentDesired: "",
    agentNotes: "",
    notes: "",
    internalNotes: "",
    listingLinkMobile: [""],
    listingLinkAutobid: [""],
    listingLinkOpenline: [""],
    listingLinkAuto1: [""],
    listingLinkEcarstrade: [""],
    listingLinksOther: [""],
    dzintarzemeTameDraft: defaultIrissDzintarzemeTameDraft(),
    offers: [],
    generatedDocuments: [],
  };
}
