/**
 * Fona darbi «pasūtījuma uzdevumi» (Nils 02.12: «darbība nedrīkst apstāties, pārslēdzot lapu»):
 * avotu PDF parsēšana, CSDD PDF, CSDD reģistra tehniskie dati, VIN SCAN izsoļu bildes, AI komentāri.
 * Serveris pats ieraksta rezultātu pasūtījuma melnrakstā; atvērtā lapa to saņem caur trīspusējo apvienošanu.
 *
 * Šiem darbiem nav maksas par izsaukumu (AI tokeni - jā, tāpēc automātiskas atkārtošanas nav: `maxAttempts: 1`,
 * «Mēģināt vēlreiz» tikai ar pogu). Tīrs fails (bez servera atkarībām) - lieto arī pārlūks.
 */

import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { isAllowedSourcePdfBlobUrl } from "@/lib/admin-source-pdf-blob-constants";
import { mergeSourceBlockFields } from "@/lib/admin-workspace-safety";
import { isAiSourceCommentBlockKey } from "@/lib/admin-source-comment-blocks";
import { isValidVin, isValidVinOrPlate, normalizePlateNumber, normalizeVin } from "@/lib/order-field-validation";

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

function str(v: unknown, max = 4000): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function isVendorTarget(t: string): t is VendorPdfJobTarget {
  return (VENDOR_PDF_TARGETS as readonly string[]).includes(t);
}

function isAiField(t: string): t is AiFieldJobField {
  return (AI_FIELD_JOB_FIELDS as readonly string[]).includes(t);
}

function safeFileName(v: unknown): string {
  return (str(v, 160).replace(/[\u0000-\u001f]/g, "") || "report.pdf").slice(0, 160);
}

const MAX_PHOTO_GROUPS = 20;
const MAX_PHOTO_URLS = 200;

/** Ievades validācija serverī (pārlūks to pašu lieto pirms sūtīšanas). */
export function parseOrderTaskJobInput(
  type: OrderTaskJobType,
  sessionId: string,
  raw: unknown,
): { ok: true; spec: OrderTaskJobSpec } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "invalid_input" };
  const r = raw as Record<string, unknown>;

  if (type === VENDOR_PDF_JOB_TYPE || type === CSDD_PDF_JOB_TYPE) {
    const blobUrl = str(r.blobUrl, 1000);
    if (!isAllowedSourcePdfBlobUrl(sessionId, blobUrl)) return { ok: false, error: "invalid_blob_url" };
    const fileName = safeFileName(r.fileName);
    if (type === CSDD_PDF_JOB_TYPE) {
      return { ok: true, spec: { input: { blobUrl, fileName }, contentKey: `csdd_pdf|${blobUrl}`.slice(0, 400), label: `CSDD PDF · ${fileName}` } };
    }
    const target = str(r.target, 40);
    if (!isVendorTarget(target)) return { ok: false, error: "invalid_target" };
    return {
      ok: true,
      spec: {
        input: { target, blobUrl, fileName },
        scope: target,
        contentKey: `vendor_pdf|${target}|${blobUrl}`.slice(0, 400),
        label: `${VENDOR_PDF_TARGET_LABEL[target]} · ${fileName}`,
      },
    };
  }

  if (type === CSDD_TECH_JOB_TYPE) {
    const rawNr1 = str(r.nr1, 40);
    const vin = normalizeVin(rawNr1);
    const nr1 = isValidVinOrPlate(vin) ? vin : normalizePlateNumber(rawNr1);
    if (!nr1 || !isValidVinOrPlate(nr1)) return { ok: false, error: "invalid_nr1" };
    return {
      ok: true,
      spec: { input: { nr1, orderVin: normalizeVin(str(r.orderVin, 40)) }, contentKey: `csdd_tech|${nr1}`, label: `CSDD reģistrs · ${nr1}` },
    };
  }

  if (type === VIN_SCAN_PHOTOS_JOB_TYPE) {
    const groups: { title: string; urls: string[] }[] = [];
    let total = 0;
    for (const g of Array.isArray(r.groups) ? r.groups : []) {
      if (groups.length >= MAX_PHOTO_GROUPS || total >= MAX_PHOTO_URLS) break;
      if (!g || typeof g !== "object") continue;
      const rec = g as Record<string, unknown>;
      const urls = (Array.isArray(rec.urls) ? rec.urls : [])
        .filter((u): u is string => typeof u === "string" && /^https:\/\//i.test(u.trim()) && u.length <= 2000)
        .map((u) => u.trim())
        .slice(0, MAX_PHOTO_URLS - total);
      if (urls.length === 0) continue;
      total += urls.length;
      groups.push({ title: str(rec.title, 120) || "VIN SCAN", urls });
    }
    if (groups.length === 0) return { ok: false, error: "no_photos" };
    const key = groups.map((g) => `${g.title}:${g.urls.length}`).join(",");
    return { ok: true, spec: { input: { groups }, contentKey: `vin_scan_photos|${key}`.slice(0, 400), label: `VIN SCAN bildes · ${total}` } };
  }

  if (type === THECARAPI_JOB_TYPE || type === JOJ_JOB_TYPE) {
    const vin = normalizeVin(str(r.vin, 40));
    if (!isValidVin(vin)) return { ok: false, error: "invalid_vin" };
    const skipCache = r.skipCache === true;
    if (type === THECARAPI_JOB_TYPE) {
      return { ok: true, spec: { input: { vin, skipCache }, contentKey: `thecarapi|${vin}|${skipCache ? 1 : 0}`, label: `TheCarApi · ${vin}` } };
    }
    const lotRaw = r.knownLot && typeof r.knownLot === "object" ? (r.knownLot as Record<string, unknown>) : null;
    const lot = lotRaw ? str(lotRaw.lot, 24).replace(/[^\dA-Za-z-]/g, "") : "";
    const domain = lotRaw ? str(lotRaw.domain, 20) : "";
    const retry: { title: string; urls: string[] }[] = [];
    for (const g of Array.isArray(r.retryPhotoGroups) ? r.retryPhotoGroups.slice(0, MAX_PHOTO_GROUPS) : []) {
      if (!g || typeof g !== "object") continue;
      const rec = g as Record<string, unknown>;
      const urls = (Array.isArray(rec.urls) ? rec.urls : [])
        .filter((u): u is string => typeof u === "string" && u.trim().startsWith("https://"))
        .slice(0, MAX_PHOTO_URLS);
      if (urls.length) retry.push({ title: str(rec.title, 120) || "JoJ", urls });
    }
    const input: JojJobInput = {
      vin,
      listingUrl: str(r.listingUrl, 2000),
      skipCache,
      ...(lot ? { knownLot: { lot, domain } } : {}),
      ...(retry.length ? { retryPhotoGroups: retry } : {}),
    };
    return {
      ok: true,
      spec: { input, contentKey: `joj|${vin}|${retry.length ? "photos" : skipCache ? "fresh" : "cache"}`, label: `JoJ · ${vin}` },
    };
  }

  // AI_FIELD_JOB_TYPE
  const field = str(r.field, 40);
  if (!isAiField(field)) return { ok: false, error: "invalid_field" };
  const extra: Partial<AiFieldJobInput> = {};
  if (field === "source_comment") {
    const blockKey = str(r.blockKey, 40);
    if (!isAiSourceCommentBlockKey(blockKey)) return { ok: false, error: "invalid_block_key" };
    const tf = str(r.targetField, 40) || "comments";
    if (!(AI_SOURCE_COMMENT_TARGET_FIELDS as readonly string[]).includes(tf)) return { ok: false, error: "invalid_target_field" };
    if (tf !== "comments" && blockKey !== "auto_records" && blockKey !== "oneauto") return { ok: false, error: "invalid_target_field" };
    extra.blockKey = blockKey;
    extra.targetField = tf as AiSourceCommentJobTargetField;
    if (typeof r.citiAvotiSectionIndex === "number" && Number.isInteger(r.citiAvotiSectionIndex) && r.citiAvotiSectionIndex >= 0) {
      extra.citiAvotiSectionIndex = Math.min(r.citiAvotiSectionIndex, 200);
    }
    const checkoutLine = str(r.checkoutLine, 80);
    if (checkoutLine) extra.checkoutLine = checkoutLine;
    if (typeof r.amountTotalCents === "number" && Number.isFinite(r.amountTotalCents)) extra.amountTotalCents = r.amountTotalCents;
  }
  if (field === "listing_seller") {
    const seller = str(r.extraSellerName, 300);
    if (seller) extra.extraSellerName = seller;
  }
  const input: AiFieldJobInput = {
    field,
    existingDraftPlain: str(r.existingDraftPlain, 60_000),
    operatorNotes: str(r.operatorNotes, 8000),
    modelTier: str(r.modelTier, 40),
    ...(str(r.commentBreadth, 20) ? { commentBreadth: str(r.commentBreadth, 20) } : {}),
    vin: str(r.vin, 40),
    listingUrl: str(r.listingUrl, 2000),
    customerName: str(r.customerName, 200),
    notes: str(r.notes, 8000),
    internalComment: str(r.internalComment, 30_000),
    mileageComment: str(r.mileageComment, 30_000),
    sourcesComparisonComment: str(r.sourcesComparisonComment, 30_000),
    ...(r.hideTechnicalRiskCostBands === true ? { hideTechnicalRiskCostBands: true } : {}),
    ...(r.overwriteManual === true ? { overwriteManual: true } : {}),
    ...extra,
  };
  const scope = aiFieldJobScope(input);
  const what = input.blockKey ? `${AI_FIELD_LABEL[field]} (${input.blockKey})` : AI_FIELD_LABEL[field];
  return {
    ok: true,
    spec: { input, scope, contentKey: `ai_field|${scope}|${Date.now()}`, label: input.vin ? `${what} · ${input.vin}` : what },
  };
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

function same(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * PDF parsēšanas rezultāts -> pašreizējie servera bloki (tīri). Tā pati loģika kā pārlūkā (`applyCopilotPatchedBlocks`):
 * - `listing_analysis` - tikai titulbilde un tikai, ja tā vēl nekad nav iestatīta;
 * - bloks nav mainīts kopš parsēšanas sākuma -> parsētā versija;
 * - bloks pa to laiku mainīts (admins / cits darbs) -> pa laukiem: parsēšanas mainītie lauki no parsētā, pārējie paliek.
 * `ccVinPolicy` - `cc_vin` noklusētā komentāra politika (pārlūkā tā pati).
 */
export function applyParsedBlocksToCurrent(args: {
  current: WorkspaceSourceBlocks;
  base: WorkspaceSourceBlocks;
  patched: Partial<WorkspaceSourceBlocks>;
  changedKeys: readonly string[];
  ccVinPolicy?: (next: WorkspaceSourceBlocks["cc_vin"], prev: WorkspaceSourceBlocks["cc_vin"]) => WorkspaceSourceBlocks["cc_vin"];
}): { blocks: WorkspaceSourceBlocks; changed: string[] } {
  const current = mergeSourceBlocksWithDefaults(args.current);
  const base = mergeSourceBlocksWithDefaults(args.base);
  const out = { ...current } as Record<string, unknown>;
  const changed: string[] = [];
  for (const key of args.changedKeys) {
    const p = (args.patched as Record<string, unknown>)[key];
    if (p == null || !(key in current)) continue;
    const cur = (current as unknown as Record<string, unknown>)[key];
    if (key === "listing_analysis") {
      const cover = (p as { coverPhoto?: { id?: string } }).coverPhoto;
      const la = cur as { coverPhoto?: unknown };
      if (cover?.id && la.coverPhoto === undefined) {
        out[key] = { ...la, coverPhoto: cover };
        changed.push(key);
      }
      continue;
    }
    const b = (base as unknown as Record<string, unknown>)[key];
    // Parsētais bloks normalizēts tāpat kā pārējie (noklusētie lauki) - salīdzināšana bez viltus atšķirībām.
    const pn = (mergeSourceBlocksWithDefaults({ [key]: p } as Partial<WorkspaceSourceBlocks>) as unknown as Record<string, unknown>)[key];
    let next: unknown = same(cur, b) ? pn : mergeSourceBlockFields(pn, cur, b);
    if (key === "cc_vin" && args.ccVinPolicy) {
      next = args.ccVinPolicy(next as WorkspaceSourceBlocks["cc_vin"], current.cc_vin);
    }
    if (!same(next, cur)) {
      out[key] = next;
      changed.push(key);
    }
  }
  return { blocks: out as unknown as WorkspaceSourceBlocks, changed };
}

/** PDF parsēšanas atbilde (maršruta / kodola `body`) - tikai lauki, ko vajag paziņojumam. */
export type VendorPdfParseBody = {
  ok?: boolean;
  error?: string;
  detail?: string;
  summary?: string;
  notes?: string[];
  applied?: string[];
  skipped?: { label: string; reason: string }[];
  patchedSourceBlocks?: Partial<WorkspaceSourceBlocks>;
  changedKeys?: string[];
};

/** Paziņojuma teksts pēc PDF parsēšanas (tas pats, ko pārlūks rādīja zem augšupielādes lauka). */
export function vendorPdfNoticeText(data: VendorPdfParseBody, fileName: string, opts: { deferApply?: boolean } = {}): string {
  const changedKeys = data.changedKeys ?? [];
  const canApply = Boolean(data.patchedSourceBlocks && changedKeys.length > 0);
  const dropped = (data.skipped ?? []).filter((s) => !s.reason.endsWith("already_filled") && s.reason !== "needs_confirm");
  const lines = [
    data.summary?.trim() || `„${fileName}” apstrādāts.`,
    canApply
      ? opts.deferApply
        ? `Nolasīts: ${changedKeys.join(", ")} (${data.applied?.length ?? 0} ieraksti). Ievieto ar pogu zemāk.`
        : `Aizpildīts: ${changedKeys.join(", ")} (${data.applied?.length ?? 0} ieraksti).`
      : "Jaunu rindu nebija - tabulas jau atbilst atskaitei.",
    dropped.length > 0
      ? `Neievietoti ${dropped.length}: ${dropped
          .slice(0, 3)
          .map((s) => `${s.label} (${s.reason})`)
          .join("; ")}.`
      : "",
    ...(data.notes ?? []).slice(0, 4),
  ];
  return lines.filter(Boolean).join(" ");
}
