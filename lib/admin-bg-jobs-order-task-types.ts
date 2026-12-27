/**
 * «Pasūtījuma uzdevumu» veidi, nosaukumi un paziņojumu teksti - BEZ avotu bloku loģikas.
 * Fona darbu joslu ielādē katra admin lapa: ja tā importē `admin-bg-jobs-order-tasks`, telefonā katrā lapā
 * lejupielādējas viss `admin-source-blocks` (22.12 mērījums: 417 kB gzip). Sargs: lib/admin-client-bundle-guard.test.ts.
 */

export const VENDOR_PDF_JOB_TYPE = "vendor_pdf_parse";
export const CSDD_PDF_JOB_TYPE = "csdd_pdf_parse";
export const CSDD_TECH_JOB_TYPE = "csdd_tech_fetch";
export const VIN_SCAN_PHOTOS_JOB_TYPE = "vin_scan_photos";
export const AI_FIELD_JOB_TYPE = "ai_field";
export const THECARAPI_JOB_TYPE = "thecarapi_ingest";
export const JOJ_JOB_TYPE = "joj_ingest";

export const ORDER_TASK_JOB_TYPES = [
  VENDOR_PDF_JOB_TYPE,
  CSDD_PDF_JOB_TYPE,
  CSDD_TECH_JOB_TYPE,
  VIN_SCAN_PHOTOS_JOB_TYPE,
  AI_FIELD_JOB_TYPE,
  THECARAPI_JOB_TYPE,
  JOJ_JOB_TYPE,
] as const;
export type OrderTaskJobType = (typeof ORDER_TASK_JOB_TYPES)[number];

export function isOrderTaskJobType(t: string): t is OrderTaskJobType {
  return (ORDER_TASK_JOB_TYPES as readonly string[]).includes(t);
}

export const VENDOR_PDF_TARGETS = ["autodna", "carvertical", "carfax", "auto_records", "cc_vin", "ltab", "finnik", "traficom_fi"] as const;
export type VendorPdfJobTarget = (typeof VENDOR_PDF_TARGETS)[number];

export const VENDOR_PDF_TARGET_LABEL: Record<VendorPdfJobTarget, string> = {
  autodna: "AutoDNA PDF",
  carvertical: "CarVertical PDF",
  carfax: "CARFAX PDF",
  auto_records: "Dīlera PDF",
  cc_vin: "Izsoļu vēstures PDF",
  ltab: "LTAB PDF",
  finnik: "Finnik PDF",
  traficom_fi: "Traficom PDF",
};

/**
 * AI lauki, ko serveris pats ieraksta (viens lauks - viens darbs; automātiskas atkārtošanas nav - tokeni).
 * 02.12 (#1446): tehniskie riski / apskates plāns / kopsavilkums (darba zona).
 * 02.12 (šis PR): negadījumu kopsavilkums, nobraukuma komentārs, avotu salīdzinājums (`orderEdits`),
 * tirgus (cenas) analīze, sludinājuma lauki (foto analīze, pārdevējs), avotu komentāri.
 */
export const AI_FIELD_JOB_FIELDS = [
  "technical_risks",
  "inspection",
  "summary",
  "incidents",
  "mileage",
  "sources_comparison",
  "tirgus",
  "listing_photo",
  "listing_seller",
  "listing_sales",
  "source_comment",
] as const;
export type AiFieldJobField = (typeof AI_FIELD_JOB_FIELDS)[number];

export const AI_FIELD_LABEL: Record<AiFieldJobField, string> = {
  technical_risks: "AI komentārs (tehniskie riski)",
  inspection: "AI komentārs (apskates plāns)",
  summary: "AI komentārs (kopsavilkums)",
  incidents: "AI komentārs (negadījumi)",
  mileage: "AI komentārs (nobraukums)",
  sources_comparison: "AI avotu salīdzinājums",
  tirgus: "AI tirgus analīze",
  listing_photo: "AI foto analīze",
  listing_seller: "AI pārdevēja analīze",
  listing_sales: "AI pārdošanas konteksts",
  source_comment: "AI avota komentārs",
};

/**
 * AI «nav datu» kļūdas (BgJobPermanentError teksti): FlashMax ķēdē tāds solis ir «izlaists», nevis kļūda.
 * `listing_sales` (pārdošanas konteksts) ir tikai FlashMax solis - adminā atsevišķas pogas nav.
 */
export const AI_FIELD_EMPTY_DATA_ERRORS = {
  mileage: "Nav nobraukuma datu.",
  tirgus: "Nav datu tirgus analīzei.",
  seller: "Nav pārdevēja datu.",
  listing: "Nav iekopēta sludinājuma teksta.",
  source: "Avotā nav datu komentāram.",
} as const;

/** Darba zonas teksta lauks katram AI laukam. */
export const AI_FIELD_WORKSPACE_KEY = {
  technical_risks: "tehniskoRiskuAnalize",
  inspection: "apskatesPlāns",
  summary: "iriss",
} as const;
export type AiFieldWorkspaceField = keyof typeof AI_FIELD_WORKSPACE_KEY;

/** `orderEdits` lauks (glabājas atsevišķi no darba zonas - raksta ar etag, sk. `admin-order-edits-merge`). */
export const AI_FIELD_ORDER_EDITS_KEY = {
  incidents: "internalComment",
  mileage: "mileageComment",
  sources_comparison: "sourcesComparisonComment",
} as const;
export type AiFieldOrderEditsField = keyof typeof AI_FIELD_ORDER_EDITS_KEY;

export function isAiFieldWorkspaceField(f: string): f is AiFieldWorkspaceField {
  return f in AI_FIELD_WORKSPACE_KEY;
}
export function isAiFieldOrderEditsField(f: string): f is AiFieldOrderEditsField {
  return f in AI_FIELD_ORDER_EDITS_KEY;
}

/** Avota komentāra mērķa lauki (tie paši, ko pārlūks: `admin-source-comment-blocks`). */
export const AI_SOURCE_COMMENT_TARGET_FIELDS = ["comments", "serviceHistoryNotes", "oilChangeIntervalNotes"] as const;
export type AiSourceCommentJobTargetField = (typeof AI_SOURCE_COMMENT_TARGET_FIELDS)[number];

/** `scope` viena lauka darbam (avota komentāram - bloks/lauks/sekcija, lai paralēli drīkst vairākus avotus). */
export function aiFieldJobScope(input: Pick<AiFieldJobInput, "field" | "blockKey" | "targetField" | "citiAvotiSectionIndex">): string {
  if (input.field !== "source_comment") return input.field;
  const parts: string[] = ["source_comment", input.blockKey ?? ""];
  if (input.targetField && input.targetField !== "comments") parts.push(input.targetField);
  if (input.blockKey === "citi_avoti" && input.citiAvotiSectionIndex != null) parts.push(`s${input.citiAvotiSectionIndex}`);
  return parts.join(":");
}

export type VendorPdfJobInput = { target: VendorPdfJobTarget; blobUrl: string; fileName: string };
export type CsddPdfJobInput = { blobUrl: string; fileName: string };
export type CsddTechJobInput = { nr1: string; orderVin: string };
export type VinScanPhotosJobInput = { groups: { title: string; urls: string[] }[] };
/** AI konteksts bez avotu blokiem un tekstiem - tos serveris ņem no saglabātā melnraksta. */
export type AiFieldJobInput = {
  field: AiFieldJobField;
  /** Lauka teksts (plain) darba sākumā - serveris ieraksta tikai, ja lauks pa to laiku nav mainīts. */
  existingDraftPlain: string;
  operatorNotes: string;
  modelTier: string;
  /** Komentāra platums (FLASH MAX izvēle; `compact` / `standard` / `wide`). */
  commentBreadth?: string;
  vin: string;
  listingUrl: string;
  customerName: string;
  notes: string;
  internalComment: string;
  mileageComment: string;
  sourcesComparisonComment: string;
  hideTechnicalRiskCostBands?: boolean;
  /** Avota komentāram: bloks, mērķa lauks, «Citi avoti» sekcija. */
  blockKey?: string;
  targetField?: AiSourceCommentJobTargetField;
  citiAvotiSectionIndex?: number;
  /** Avota komentāra kontekstam (tas pats, ko pārlūks sūtīja maršrutam). */
  checkoutLine?: string;
  amountTotalCents?: number;
  /** Pārdevēja analīzei. */
  extraSellerName?: string;
  /**
   * 17.12: operators FLASH MAX logā ieķeksēja «pārrakstīt pilnībā» ar roku labotam laukam. Nav / false -
   * papildināšanas režīms (manuālie fakti paliek, lib/ai-field-origin.ts).
   */
  overwriteManual?: boolean;
  /** `operatorNotes` ir kopējās FLASH MAX piezīmes (visiem laukiem), ne ✨ logā šim laukam rakstītais. */
  sharedNotes?: boolean;
};

/** TheCarApi (abonements, bez maksas par izsaukumu). */
export type ThecarapiJobInput = { vin: string; skipCache: boolean };
/** JoJ (maksas meklēšana ar 30 d kešu). `retryPhotoGroups` - tikai neielādēto bilžu atkārtojums (bez maksas). */
export type JojJobInput = {
  vin: string;
  listingUrl: string;
  skipCache: boolean;
  knownLot?: { lot: string; domain: string };
  retryPhotoGroups?: { title: string; urls: string[] }[];
};

export type OrderTaskJobInput =
  | VendorPdfJobInput
  | CsddPdfJobInput
  | CsddTechJobInput
  | VinScanPhotosJobInput
  | AiFieldJobInput
  | ThecarapiJobInput
  | JojJobInput;

/** Darba rezultāts (paziņojumam un pogai pasūtījumā). */
export type OrderTaskJobResult = {
  title: string;
  detail?: string;
  /** Kļūdas kods, ko poga pārtulko kā līdz šim; `null` - viss kārtībā. */
  errorCode: string | null;
  draftUpdated: boolean;
  /** Fona darbu bloki, kas atvērtajā lapā ņemami no servera (parasti tukšs - pietiek ar trīspusējo apvienošanu). */
  draftBlocks?: string[];
  draftError?: string;
  /** AI: ģenerētais teksts (atvērtā lapa - faktu pārbaudei vai ielikšanai, ja lauks pa to laiku mainīts). */
  text?: string;
  /** 17.12 critic: deterministisko sargu piezīmes šim laukam (teksts netiek mainīts; operators izlemj). */
  criticNotes?: string[];
  technicalRiskMap?: unknown;
  lintWarning?: string;
  operatorFlags?: unknown[];
  /** AI tirgus analīze: lauki, ko lapa ieliek pati, ja serveris neierakstīja. */
  tirgus?: { listedForSale: string; listingCreated: string; priceDrop: string };
  /** VIN SCAN bildes: neielādētas bildes. */
  failed?: number;
  /** TheCarApi: lietojums / keša statuss joslai. */
  used?: number;
  cap?: number;
  fromCache?: boolean;
  cachedAt?: string;
  cacheHasDetail?: boolean;
  parseStatus?: string;
  summary?: string;
  partial?: boolean;
  /** JoJ: bilžu kļūdas. */
  failedPhotoCount?: number;
};

export type OrderTaskJobSpec = {
  input: OrderTaskJobInput;
  scope?: string;
  contentKey: string;
  label: string;
};

export function isVendorTarget(t: string): t is VendorPdfJobTarget {
  return (VENDOR_PDF_TARGETS as readonly string[]).includes(t);
}

export function isAiField(t: string): t is AiFieldJobField {
  return (AI_FIELD_JOB_FIELDS as readonly string[]).includes(t);
}

/** Nosaukums paziņojumā («AutoDNA PDF», «AI komentārs (kopsavilkums)»). */
export function orderTaskJobSourceLabel(type: OrderTaskJobType, scope?: string): string {
  if (type === VENDOR_PDF_JOB_TYPE) return scope && isVendorTarget(scope) ? VENDOR_PDF_TARGET_LABEL[scope] : "Avota PDF";
  if (type === CSDD_PDF_JOB_TYPE) return "CSDD PDF";
  if (type === CSDD_TECH_JOB_TYPE) return "CSDD reģistrs";
  if (type === VIN_SCAN_PHOTOS_JOB_TYPE) return "VIN SCAN bildes";
  if (type === THECARAPI_JOB_TYPE) return "TheCarApi";
  if (type === JOJ_JOB_TYPE) return "JoJ";
  if (scope?.startsWith("source_comment:")) return `${AI_FIELD_LABEL.source_comment} (${scope.split(":")[1] ?? ""})`;
  return scope && isAiField(scope) ? AI_FIELD_LABEL[scope] : "AI komentārs";
}

/** «Gatavs» virsraksts katram veidam. */
export function orderTaskDoneTitle(type: OrderTaskJobType, scope: string | undefined, ok: boolean): string {
  const src = orderTaskJobSourceLabel(type, scope);
  if (!ok) return `${src}: nav ielasīts`;
  if (type === AI_FIELD_JOB_TYPE) return `${src}: gatavs`;
  if (type === VIN_SCAN_PHOTOS_JOB_TYPE) return `${src}: ielādētas`;
  return `${src}: ielasīts`;
}

/** Notiek - teksts paziņojumā. */
export function orderTaskRunningTitle(type: OrderTaskJobType, scope?: string): string {
  const src = orderTaskJobSourceLabel(type, scope);
  if (type === AI_FIELD_JOB_TYPE) return `${src}: gatavo fonā`;
  if (type === VIN_SCAN_PHOTOS_JOB_TYPE) return `${src}: ielādē fonā`;
  return `${src}: lasa fonā`;
}
