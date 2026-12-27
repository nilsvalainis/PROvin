/**
 * FLASH MAX — avotu komentāri + kopsavilkuma lauki.
 * Modeļi pēc noklusējuma tie paši, kas atsevišķajām ✨ pogām.
 * Esošais lauka teksts iet kā existingDraftPlain — aģents to nedrīkst izmest.
 */
import { orderHasIncidentDataForAi, orderHasMileageDataForAi } from "@/lib/admin-ai-data-availability";
import {
  orderHasOilIntervalDataForAi,
  sourceBlockCommentsPlainForAi,
  sourceBlockHasDataExcludingComments,
  type AiSourceCommentBlockKey,
  type AiSourceCommentTargetField,
  AI_SOURCE_COMMENT_BLOCK_KEYS,
} from "@/lib/admin-source-comment-blocks";
import {
  citiAvotiSectionHasContent,
  citiAvotiSectionLabel,
  LISTING_ANALYSIS_SUBSECTIONS,
  SOURCE_BLOCK_LABELS,
  adminSourceBlockLabel,
  type WorkspaceSourceBlocks,
} from "@/lib/admin-source-blocks";
import {
  ADMIN_INCIDENTS_SUMMARY_LABEL,
  ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
  ADMIN_SOURCES_COMPARISON_LABEL,
  ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
  ADMIN_SUMMARY_SECTION_RISK_HEADING,
  ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
  ADMIN_TECHNICAL_RISKS_LABEL,
} from "@/lib/admin-workspace-field-labels";
import { AI_ADMIN_FIELD_DEFAULT_TIER } from "@/lib/ai-admin-field-defaults";
import type { AiAdminModelTier } from "@/lib/ai-admin-model-tier";
import { isCcVinAuctionCheckComment } from "@/lib/admin-cc-vin-comment-presets";
import { isProtectedFieldOrigin, type FieldOriginKind } from "@/lib/ai-field-origin";
import { adminRichHtmlToPlainText } from "@/lib/admin-rich-comment-html";
import { defaultFlashMaxJobBreadth, type CommentBreadth } from "@/lib/ai-comment-breadth";

export { defaultFlashMaxJobBreadth };

export const FLASH_MAX_DEFAULT_TIER: AiAdminModelTier = AI_ADMIN_FIELD_DEFAULT_TIER.source_comment;

export type FlashMaxJobGroup = "daily" | "extra";

export type FlashMaxSourceJob = {
  kind: "source";
  id: string;
  label: string;
  group: FlashMaxJobGroup;
  blockKey: AiSourceCommentBlockKey;
  targetField: AiSourceCommentTargetField;
};

export type FlashMaxSummaryJob = {
  kind: "summary";
  id:
    | "sources_comparison"
    | "incidents"
    | "mileage"
    | "technical_risks"
    | "inspection"
    | "summary";
  label: string;
  group: FlashMaxJobGroup;
  endpoint: string;
};

export type FlashMaxListingJob = {
  kind: "listing";
  id: "seller" | "photo" | "listing_sales";
  label: string;
  group: FlashMaxJobGroup;
  endpoint: string;
  listingField?: "photoAnalysis" | "listingSalesContext";
};

export type FlashMaxJob = FlashMaxSourceJob | FlashMaxSummaryJob | FlashMaxListingJob;

const dailySource = (
  id: string,
  label: string,
  blockKey: AiSourceCommentBlockKey,
  targetField: AiSourceCommentTargetField = "comments",
): FlashMaxSourceJob => ({
  kind: "source",
  id,
  label,
  group: "daily",
  blockKey,
  targetField,
});

const extraSource = (
  id: string,
  label: string,
  blockKey: AiSourceCommentBlockKey,
): FlashMaxSourceJob => ({
  kind: "source",
  id,
  label,
  group: "extra",
  blockKey,
  targetField: "comments",
});

export const FLASH_MAX_JOBS: readonly FlashMaxJob[] = [
  {
    kind: "summary",
    id: "mileage",
    label: ADMIN_MILEAGE_HISTORY_COMMENT_LABEL,
    group: "daily",
    endpoint: "/api/admin/ai/mileage-comment",
  },
  {
    kind: "summary",
    id: "incidents",
    label: ADMIN_INCIDENTS_SUMMARY_LABEL,
    group: "daily",
    endpoint: "/api/admin/ai/incidents-summary",
  },
  dailySource("csdd", "CSDD", "csdd"),
  dailySource("autodna", "AutoDNA", "autodna"),
  dailySource("carvertical", "CarVertical", "carvertical"),
  dailySource("carfax", SOURCE_BLOCK_LABELS.carfax, "carfax"),
  dailySource("cc_vin", SOURCE_BLOCK_LABELS.cc_vin, "cc_vin"),
  dailySource("dealer_comments", "Oficiālā dīlera komentāri", "auto_records"),
  dailySource("dealer_service", "Oficiālā dīlera servisa vēsture", "auto_records", "serviceHistoryNotes"),
  dailySource("dealer_oil", "Eļļas maiņas intervāli", "auto_records", "oilChangeIntervalNotes"),
  dailySource("tirgus", SOURCE_BLOCK_LABELS.tirgus, "tirgus"),
  extraSource("ltab", SOURCE_BLOCK_LABELS.ltab, "ltab"),
  extraSource("tjekbil", SOURCE_BLOCK_LABELS.tjekbil, "tjekbil"),
  extraSource("finnik", SOURCE_BLOCK_LABELS.finnik, "finnik"),
  extraSource("mnt_ee", SOURCE_BLOCK_LABELS.mnt_ee, "mnt_ee"),
  extraSource("lkf_ee", SOURCE_BLOCK_LABELS.lkf_ee, "lkf_ee"),
  extraSource("carinfo", SOURCE_BLOCK_LABELS.carinfo, "carinfo"),
  extraSource("traficom_fi", SOURCE_BLOCK_LABELS.traficom_fi, "traficom_fi"),
  extraSource("asv", SOURCE_BLOCK_LABELS.asv, "asv"),
  extraSource("citi_avoti", SOURCE_BLOCK_LABELS.citi_avoti, "citi_avoti"),
  {
    kind: "listing",
    id: "seller",
    label: "Pārdevēja portrets",
    group: "daily",
    endpoint: "/api/admin/ai/seller-analysis",
  },
  {
    kind: "listing",
    id: "photo",
    label: LISTING_ANALYSIS_SUBSECTIONS.photoAnalysis,
    group: "daily",
    endpoint: "/api/admin/ai/listing-field-comment",
    listingField: "photoAnalysis",
  },
  {
    kind: "listing",
    id: "listing_sales",
    label: LISTING_ANALYSIS_SUBSECTIONS.listingSalesContext,
    group: "extra",
    endpoint: "/api/admin/ai/listing-field-comment",
    listingField: "listingSalesContext",
  },
  {
    kind: "summary",
    id: "technical_risks",
    label: ADMIN_SUMMARY_SECTION_RISK_HEADING,
    group: "daily",
    endpoint: "/api/admin/ai/technical-risk-analysis",
  },
  {
    kind: "summary",
    id: "inspection",
    label: ADMIN_SUMMARY_SECTION_INSPECTION_HEADING,
    group: "daily",
    endpoint: "/api/admin/ai/inspection-recommendations",
  },
  {
    kind: "summary",
    id: "summary",
    label: ADMIN_SUMMARY_SECTION_SUMMARY_HEADING,
    group: "daily",
    endpoint: "/api/admin/ai/summary-analysis",
  },
  {
    kind: "summary",
    id: "sources_comparison",
    label: ADMIN_SOURCES_COMPARISON_LABEL,
    group: "daily",
    endpoint: "/api/admin/ai/sources-comparison",
  },
];
export const FLASH_MAX_DAILY_JOB_IDS: readonly string[] = FLASH_MAX_JOBS.filter((j) => j.group === "daily").map(
  (j) => j.id,
);

export const FLASH_MAX_SUMMARY_ONLY_JOB_IDS: readonly string[] = [
  "technical_risks",
  "inspection",
  "summary",
];

/** FLASH MAX: visiem darbiem Smart (gemini-3.8-flash). PRO operators izvēlas pats. */
export const FLASH_MAX_GEMINI_FLASH_SOURCE_IDS = new Set([
  "csdd",
  "autodna",
  "carvertical",
  "ltab",
]);

/** FLASH MAX noklusējums: Smart visiem. PRO tikai ja operators nospiež. */
export function flashMaxJobModelTier(_job: FlashMaxJob): AiAdminModelTier {
  return "gemini-flash";
}

export const FLASH_MAX_OPERATOR_NOTES_MAX_LEN = 16000;

export function clipFlashMaxOperatorNotes(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, FLASH_MAX_OPERATOR_NOTES_MAX_LEN);
}

export type FlashMaxSelection = {
  selectedIds: string[];
  tiers: Record<string, AiAdminModelTier>;
  /** Komentāra platums katram FLASH MAX darbam. */
  breadths: Record<string, CommentBreadth>;
  /** Operatora komanda visiem izvēlētajiem aģentiem (OPERATORA KOMANDAS). */
  operatorNotes?: string;
  /**
   * 17.12: ar roku labotie lauki, kurus operators ieķeksēja «pārrakstīt pilnībā». Pārējie ar roku labotie -
   * papildināšanas režīmā (noklusējums; manuālie fakti paliek).
   */
  overwriteManualIds?: string[];
  /** 27.12: rindas bez datiem, kuras operators ieķeksēja pats. */
  forcedIds?: string[];
};

/** Vai šo palaišanas darbu (`runId`, piem. `csdd`, `citi_avoti:0`) pārrakstīt pilnībā arī, ja labots ar roku. */
export function flashMaxOverwritesManual(selection: Pick<FlashMaxSelection, "overwriteManualIds">, runId: string): boolean {
  return (selection.overwriteManualIds ?? []).includes(runId);
}

export function defaultFlashMaxTiers(): Record<string, AiAdminModelTier> {
  return Object.fromEntries(FLASH_MAX_JOBS.map((job) => [job.id, flashMaxJobModelTier(job)]));
}

export function defaultFlashMaxBreadths(): Record<string, CommentBreadth> {
  return Object.fromEntries(FLASH_MAX_JOBS.map((job) => [job.id, defaultFlashMaxJobBreadth(job.id)]));
}

/**
 * Nils 05.12: šie darbi pēc noklusējuma NEatzīmēti (reti lietoti; admins var ieķeksēt pats).
 */
export const FLASH_MAX_DEFAULT_UNCHECKED_IDS: readonly string[] = [
  "sources_comparison",
  "dealer_service",
  "listing_sales",
];

/**
 * FLASH MAX noklusējums (17.11 «FLASH MAX pašam jāatpazīst, kuri lauki aizpildīti»): atzīmēti VISI darbi
 * (arī «Citas sadaļas» - LTAB, valstu reģistri, ASV, Citi avoti), bet ģenerē tikai tos, kuriem ir dati
 * (`flashMaxSelectionWithData` / `shouldSkipFlashMaxJob`). Avotu salīdzinājums apzināti nav atzīmēts.
 */
export const FLASH_MAX_DEFAULT_SELECTED_IDS: readonly string[] = FLASH_MAX_JOBS.map((j) => j.id).filter(
  (id) => !FLASH_MAX_DEFAULT_UNCHECKED_IDS.includes(id),
);

/**
 * B2B (partneru) pasūtījumi (Nils 30.11/01.12): FLASH MAX paliek, bet šīs sadaļas pēc noklusējuma NEatķeksētas -
 * Tirgus dati, Pārdevēja portrets, Fotogrāfiju analīze, Risku analīze, Ieteikumi klātienes apskatei,
 * Kopsavilkums, Avotu salīdzinājums (iekšējs). Admins var ieķeksēt pats.
 */
export const FLASH_MAX_B2B_UNCHECKED_IDS: readonly string[] = [
  "tirgus",
  "seller",
  "photo",
  "technical_risks",
  "inspection",
  "summary",
  "sources_comparison",
];

export function defaultFlashMaxSelection(opts?: { b2b?: boolean }): FlashMaxSelection {
  const off = opts?.b2b ? new Set(FLASH_MAX_B2B_UNCHECKED_IDS) : null;
  return {
    selectedIds: off ? FLASH_MAX_DEFAULT_SELECTED_IDS.filter((id) => !off.has(id)) : [...FLASH_MAX_DEFAULT_SELECTED_IDS],
    tiers: defaultFlashMaxTiers(),
    breadths: defaultFlashMaxBreadths(),
  };
}

export function summaryOnlyFlashMaxSelection(): FlashMaxSelection {
  return {
    selectedIds: [...FLASH_MAX_SUMMARY_ONLY_JOB_IDS],
    tiers: defaultFlashMaxTiers(),
    breadths: defaultFlashMaxBreadths(),
  };
}

export function emptyFlashMaxSelection(): FlashMaxSelection {
  return { selectedIds: [], tiers: defaultFlashMaxTiers(), breadths: defaultFlashMaxBreadths() };
}

export function flashMaxJobBreadth(
  job: FlashMaxJob,
  selection: FlashMaxSelection,
  runId?: string,
): CommentBreadth {
  const id = runId ?? job.id;
  return (
    selection.breadths[id] ??
    selection.breadths[job.id] ??
    defaultFlashMaxJobBreadth(id)
  );
}

export function flashMaxSelectedJobs(selection: FlashMaxSelection): FlashMaxJob[] {
  const ids = new Set(selection.selectedIds);
  const out: FlashMaxJob[] = [];
  for (const job of FLASH_MAX_JOBS) {
    if (job.kind === "source" && job.blockKey === "citi_avoti") {
      const wantsParent = ids.has(job.id);
      const wantsChild = selection.selectedIds.some((id) => parseCitiAvotiFlashMaxJobId(id) != null);
      if (wantsParent || wantsChild) out.push(job);
      continue;
    }
    if (ids.has(job.id)) out.push(job);
  }
  return out;
}

export function flashMaxJobTier(job: FlashMaxJob, selection: FlashMaxSelection): AiAdminModelTier {
  const t = selection.tiers[job.id] ?? flashMaxJobModelTier(job);
  return t === "pro" ? "pro" : "gemini-flash";
}

export type FlashMaxRunJob = FlashMaxJob & {
  runId: string;
  runLabel: string;
  citiAvotiSectionIndex?: number;
};

export function citiAvotiFlashMaxJobId(sectionIndex: number): string {
  return `citi_avoti:${sectionIndex}`;
}

export function parseCitiAvotiFlashMaxJobId(id: string): number | null {
  const m = /^citi_avoti:(\d+)$/.exec(id.trim());
  if (!m) return null;
  return Number(m[1]);
}

/** car.info solim nosaukums pēc datu valsts (26.12: Dānijas dati nav «ZVIEDRIJAS REĢISTRI»). */
function withMarketLabel(job: FlashMaxJob, sourceBlocks?: WorkspaceSourceBlocks | null): FlashMaxJob {
  return job.kind === "source" && job.blockKey === "carinfo"
    ? { ...job, label: adminSourceBlockLabel("carinfo", sourceBlocks) }
    : job;
}

/** FLASH MAX izvēlne: Citi avoti pa sadaļām, ja ir vairākas. */
export function expandFlashMaxMenuJobs(
  jobs: readonly FlashMaxJob[],
  sourceBlocks?: WorkspaceSourceBlocks | null,
): FlashMaxJob[] {
  const sections = sourceBlocks?.citi_avoti.sections ?? [];
  if (sections.length <= 1) return jobs.map((job) => withMarketLabel(job, sourceBlocks));
  const out: FlashMaxJob[] = [];
  for (const job of jobs) {
    if (job.kind === "source" && job.blockKey === "citi_avoti") {
      sections.forEach((section, i) => {
        out.push({
          ...job,
          id: citiAvotiFlashMaxJobId(i),
          label: citiAvotiSectionLabel(section, i, sections.length),
        });
      });
      continue;
    }
    out.push(withMarketLabel(job, sourceBlocks));
  }
  return out;
}

export function expandFlashMaxRunJobs(
  jobs: FlashMaxJob[],
  sourceBlocks: WorkspaceSourceBlocks,
  selectedIds?: readonly string[],
): FlashMaxRunJob[] {
  const selected = selectedIds ? new Set(selectedIds) : null;
  const out: FlashMaxRunJob[] = [];
  for (const job of jobs) {
    if (job.kind === "source" && job.blockKey === "citi_avoti") {
      const sections = sourceBlocks.citi_avoti.sections ?? [];
      const total = Math.max(1, sections.length);
      const rows = sections.length > 0 ? sections : [undefined];
      rows.forEach((section, i) => {
        if (selected && !selected.has(job.id) && !selected.has(citiAvotiFlashMaxJobId(i))) {
          return;
        }
        out.push({
          ...job,
          id: "citi_avoti",
          runId: citiAvotiFlashMaxJobId(i),
          runLabel: section ? citiAvotiSectionLabel(section, i, total) : job.label,
          citiAvotiSectionIndex: i,
        });
      });
      continue;
    }
    const labeled = withMarketLabel(job, sourceBlocks);
    out.push({ ...labeled, runId: job.id, runLabel: labeled.label });
  }
  return out;
}

export type FlashMaxSkipReason = "no_source_data" | "no_mileage_data" | "no_oil_data" | "no_listing_data" | "photo_text_empty";

/**
 * Sludinājuma sadaļas (17.11): bez ievades serveris atbild ar kļūdu (missing_seller_input / missing_listing_paste),
 * tāpēc tukšās izlaiž jau šeit - "izlaists", nevis "kļūda".
 * - Pārdevējs: vajag pārdevēja vārdu vai iekopētu sludinājuma tekstu.
 * - Sludinājuma konteksts: vajag iekopētu sludinājuma tekstu.
 * - Foto: ar roku rakstīto slīpē (Nils 27.12); tukšu lauku AI neaizpilda, jo bildes tam netiek padotas (25.12).
 */
function listingFlashMaxSkip(job: FlashMaxListingJob, sourceBlocks: WorkspaceSourceBlocks): FlashMaxSkipReason | null {
  const listing = sourceBlocks.listing_analysis;
  const paste = (listing?.listingPasteRaw ?? "").trim();
  if (job.id === "seller") {
    return paste || (listing?.extraSellerName ?? "").trim() ? null : "no_listing_data";
  }
  if (job.id === "listing_sales") return paste ? null : "no_listing_data";
  if (job.id === "photo") return "photo_text_empty";
  return null;
}

/** Lauka pašreizējais teksts avotu blokos (nobraukums un salīdzinājums glabājas citur - tos dod izsaucējs). */
export function flashMaxBlockFieldPlain(job: FlashMaxJob, sourceBlocks: WorkspaceSourceBlocks, citiAvotiSectionIndex?: number): string {
  let html = "";
  if (job.kind === "source") {
    html = sourceBlockCommentsPlainForAi(job.blockKey, sourceBlocks, citiAvotiSectionIndex, job.targetField);
  } else if (job.kind === "listing") {
    const la = sourceBlocks.listing_analysis;
    html = (job.id === "seller" ? la?.sellerPortrait : job.id === "photo" ? la?.photoAnalysis : la?.listingSalesContext) ?? "";
  }
  const text = adminRichHtmlToPlainText(html ?? "").trim();
  // Sistēmas noklusējuma teksts (AUCTION bloks) nav operatora aizpildīts.
  return job.kind === "source" && job.blockKey === "cc_vin" && isCcVinAuctionCheckComment(html) ? "" : text;
}

/**
 * Vai soli izlaist. Aizpildītu lauku NEKAD neizlaiž (Nils 27.12): arī bez avota datiem tā tekstu pārskata un sakārto.
 */
export function shouldSkipFlashMaxJob(
  job: FlashMaxJob,
  sourceBlocks: WorkspaceSourceBlocks,
  /** `hasText` - tikai kopsavilkuma grupas laukiem, kuru teksts nav avotu blokos. */
  opts?: { citiAvotiSectionIndex?: number; hasText?: boolean },
): FlashMaxSkipReason | null {
  if (flashMaxBlockFieldPlain(job, sourceBlocks, opts?.citiAvotiSectionIndex) || (job.kind === "summary" && opts?.hasText)) return null;
  if (job.kind === "listing") return listingFlashMaxSkip(job, sourceBlocks);
  if (job.kind === "source") {
    if (job.blockKey === "citi_avoti" && opts?.citiAvotiSectionIndex != null) {
      const section = sourceBlocks.citi_avoti.sections?.[opts.citiAvotiSectionIndex];
      if (!section) return "no_source_data";
      return citiAvotiSectionHasContent({ ...section, comments: "" }) ? null : "no_source_data";
    }
    if (job.targetField === "oilChangeIntervalNotes") {
      return orderHasOilIntervalDataForAi(sourceBlocks) ? null : "no_oil_data";
    }
    return sourceBlockHasDataExcludingComments(job.blockKey, sourceBlocks) ? null : "no_source_data";
  }
  if (job.id === "mileage") {
    return orderHasMileageDataForAi(sourceBlocks) ? null : "no_mileage_data";
  }
  if (job.id === "sources_comparison") {
    const hasTables = AI_SOURCE_COMMENT_BLOCK_KEYS.some((key) =>
      sourceBlockHasDataExcludingComments(key, sourceBlocks),
    );
    if (hasTables || orderHasMileageDataForAi(sourceBlocks) || orderHasIncidentDataForAi(sourceBlocks)) {
      return null;
    }
    return "no_source_data";
  }
  return null;
}

/**
 * Izvēlnes rindas bez datiem un bez teksta (id -> iemesls). Šīs rindas logā ir izķeksētas (Nils 17.11: "FLASH MAX pašam
 * jāatpazīst, kuri lauki ir aizpildīti"), bet vienmēr spiežamas (27.12) - ieķeksētā paliek `forcedIds`. Izvēlnes id var būt arī "citi_avoti:N".
 */
export function flashMaxUnavailableMenuJobs(
  menuJobs: readonly FlashMaxJob[],
  sourceBlocks: WorkspaceSourceBlocks | null | undefined,
  /** Lauku izcelsme no servera - zina arī nobraukuma un salīdzinājuma tekstus. */
  origins: Readonly<Record<string, FieldOriginKind>> = {},
): Record<string, FlashMaxSkipReason> {
  if (!sourceBlocks) return {};
  const out: Record<string, FlashMaxSkipReason> = {};
  for (const job of menuJobs) {
    const section = parseCitiAvotiFlashMaxJobId(job.id);
    const hasText = isProtectedFieldOrigin(origins[job.id] ?? "empty") || origins[job.id] === "ai";
    const reason = shouldSkipFlashMaxJob(job, sourceBlocks, { hasText, ...(section != null ? { citiAvotiSectionIndex: section } : {}) });
    if (reason) out[job.id] = reason;
  }
  return out;
}

/** Izvēle bez rindām, kurām nav datu (platumi un modeļi paliek). */
export function flashMaxSelectionWithData(
  selection: FlashMaxSelection,
  unavailable: Readonly<Record<string, FlashMaxSkipReason>>,
): FlashMaxSelection {
  const selectedIds = selection.selectedIds.filter((id) => !unavailable[id] || (selection.forcedIds ?? []).includes(id));
  return selectedIds.length === selection.selectedIds.length ? selection : { ...selection, selectedIds };
}

export function isFlashMaxEmptyDataError(error: string): boolean {
  const t = error.toLowerCase();
  return (
    t.includes("missing_seller_input") ||
    t.includes("missing_listing_paste") ||
    // Klienta pusē kods jau ir pārvērsts tekstā (lib/admin-ai-client-errors.ts).
    t.includes("ievadi papildus nosaukumu vai sludinājuma aprakstu") ||
    t.includes("empty_source_data") ||
    t.includes("empty_mileage_data") ||
    t.includes("trūkst avota datu") ||
    t.includes("trūkst nobraukuma datu")
  );
}

export function formatFlashMaxSkipLabel(reason: FlashMaxSkipReason): string {
  if (reason === "no_mileage_data") return "nav nobraukuma datu";
  if (reason === "no_oil_data") return "nav eļļas intervāla datu";
  if (reason === "no_listing_data") return "nav sludinājuma datu";
  if (reason === "photo_text_empty") return "lauks tukšs - slīpē tikai Tavu tekstu";
  return "nav avota datu";
}

export type FlashMaxJobResult = {
  id: string;
  label: string;
  status: "ok" | "skipped" | "error";
  detail?: string;
};

export function formatFlashMaxNotice(results: FlashMaxJobResult[]): string {
  const ok = results.filter((r) => r.status === "ok").length;
  const skipped = results.filter((r) => r.status === "skipped").length;
  const failed = results.filter((r) => r.status === "error");
  if (ok === 0 && failed.length === 0) {
    return `FLASH MAX: nav ko ģenerēt (${skipped} izlaisti - vispirms aizpildi avotu tabulas).`;
  }
  if (failed.length === 0) {
    return `FLASH MAX: sagatavoti ${ok} lauki${skipped ? `, ${skipped} izlaisti` : ""}.`;
  }
  const names = failed.map((f) => f.label).join(", ");
  return `FLASH MAX: sagatavoti ${ok}, kļūdas: ${names}.`;
}

/** Latviešu skaitļa forma: 1, 21, 31… - vienskaitlis (izņemot 11). */
function lvCount(n: number, one: string, many: string): string {
  return `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : many}`;
}

export type FlashMaxStatusTone = "busy" | "ok" | "warn" | "error";

export type FlashMaxStatusSummary = {
  /** Viena īsa rinda rīkjoslai, piem. «FLASH MAX: 7 · 1 kļūda · 5 ieteikumi». */
  chip: string;
  tone: FlashMaxStatusTone;
  okCount: number;
  failed: FlashMaxJobResult[];
  skipped: FlashMaxJobResult[];
  reviewPending: number;
  reviewLine: string | null;
};

/**
 * FLASH MAX statuss kompaktai rīkjoslas čipai (Nils 27.11: garš teksts zem pogas izstiepa rīkjoslu un
 * saspieda avotu sadaļas). Pilnās detaļas rāda atsevišķs panelis.
 */
export function summarizeFlashMaxStatus(input: {
  busy: boolean;
  phase?: string | null;
  results: FlashMaxJobResult[] | null;
  reviewStatus?: "idle" | "running" | "done" | "error";
  reviewPending?: number;
}): FlashMaxStatusSummary | null {
  const results = input.results ?? [];
  const okCount = results.filter((r) => r.status === "ok").length;
  const failed = results.filter((r) => r.status === "error");
  const skipped = results.filter((r) => r.status === "skipped");
  const reviewPending = Math.max(0, input.reviewPending ?? 0);
  const reviewStatus = input.reviewStatus ?? "idle";
  const reviewLine =
    reviewStatus === "running"
      ? "Noslēguma pārbaude (Opus)…"
      : reviewStatus === "error"
        ? "Noslēguma pārbaude neizdevās - FLASH MAX teksti saglabāti."
        : reviewStatus === "done"
          ? reviewPending > 0
            ? `Noslēguma pārbaude: ${lvCount(reviewPending, "ieteikums", "ieteikumi")} - pieņem vai noraidi.`
            : "Noslēguma pārbaude: iebildumu nav."
          : null;
  const base = { okCount, failed, skipped, reviewPending, reviewLine };
  if (input.busy) {
    const phase = input.phase?.trim();
    return { ...base, chip: `FLASH MAX: ${phase || "ģenerē…"}`, tone: "busy" };
  }
  if (!input.results) return null;
  if (okCount === 0 && failed.length === 0) {
    return { ...base, chip: `FLASH MAX: nav ko ģenerēt (${skipped.length} izlaisti)`, tone: "warn" };
  }
  const parts = [`FLASH MAX: ${okCount}`];
  if (failed.length) parts.push(lvCount(failed.length, "kļūda", "kļūdas"));
  if (reviewStatus === "running") parts.push("pārbauda…");
  else if (reviewStatus === "error") parts.push("pārbaude neizdevās");
  else if (reviewPending > 0) parts.push(lvCount(reviewPending, "ieteikums", "ieteikumi"));
  return {
    ...base,
    chip: parts.join(" · "),
    tone: failed.length ? "error" : reviewPending > 0 || reviewStatus === "error" ? "warn" : "ok",
  };
}

/** Kļūdas teksts, kad pieprasījums nesasniedza serveri vai atbilde pārtrūka (arī pēc atkārtojuma). */
export function formatFlashMaxNetworkError(label: string): string {
  return `${label}: AI nepaguva (savienojums pārtrūka) - spied ✨ šim laukam`;
}
