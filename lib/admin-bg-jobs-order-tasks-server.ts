import "server-only";

/**
 * Fona darbi «pasūtījuma uzdevumi» serverī (Nils 02.12): PDF parsēšana, CSDD, VIN SCAN bildes, AI komentāri.
 * Katrs darbs pats ieraksta rezultātu melnrakstā ar `writeOrderDraftWorkspace` / `writeOrderDraftBlock`
 * (revīzijas pārbaude, konflikta atkārtošana, maina tikai savus laukus). Sk. `admin-bg-jobs-order-tasks.ts`.
 */

import type { BgJob, BgJobHandler } from "@/lib/admin-bg-jobs-core";
import { BgJobPermanentError } from "@/lib/admin-bg-jobs-core";
import { withAiRawCapture, type AiRawCall } from "@/lib/ai-raw-capture";
import { PROVIN_AI_PROMPT_VERSION } from "@/lib/ai-prompt-version";
import type { TechnicalRiskMapTimingDrive } from "@/lib/admin-ai-technical-risk-map-types";
import {
  AI_FIELD_EMPTY_DATA_ERRORS,
  AI_FIELD_LABEL,
  AI_FIELD_ORDER_EDITS_KEY,
  AI_FIELD_WORKSPACE_KEY,
  aiFieldJobScope,
  isAiFieldOrderEditsField,
  isAiFieldWorkspaceField,
  orderTaskJobSourceLabel,
  applyParsedBlocksToCurrent,
  CSDD_PDF_JOB_TYPE,
  CSDD_TECH_JOB_TYPE,
  orderTaskDoneTitle,
  VENDOR_PDF_JOB_TYPE,
  VIN_SCAN_PHOTOS_JOB_TYPE,
  vendorPdfNoticeText,
  AI_FIELD_JOB_TYPE,
  JOJ_JOB_TYPE,
  THECARAPI_JOB_TYPE,
  type AiFieldJobInput,
  type JojJobInput,
  type ThecarapiJobInput,
  type CsddPdfJobInput,
  type CsddTechJobInput,
  type OrderTaskJobResult,
  type VendorPdfJobInput,
  type VendorPdfParseBody,
  type VinScanPhotosJobInput,
} from "@/lib/admin-bg-jobs-order-tasks";
import {
  readOrderDraftBlock,
  readOrderDraftSourceBlocks,
  writeOrderDraftBlock,
  writeOrderDraftOrderEdits,
  writeOrderDraftWorkspace,
} from "@/lib/admin-order-draft-block-write";
import { mergeSourceBlockFields } from "@/lib/admin-workspace-safety";
import type { DraftBlockWriteResult } from "@/lib/admin-order-draft-block-write-core";
import { hasListingPhotoNoDefectsMark } from "@/lib/admin-listing-photo-comment-presets";
import { applyCcVinDefaultCommentPolicy } from "@/lib/admin-cc-vin-comment-presets";
import { deleteSourcePdfBlobs, fetchSourcePdfsFromBlob } from "@/lib/admin-source-pdf-blob-fetch";
import { mergeSourceBlocksWithDefaults, type WorkspaceSourceBlocks } from "@/lib/admin-source-blocks";
import { adminRichHtmlToPlainText, aiExpertSourceCommentToRichHtml, plainTextToMinimalRichHtml } from "@/lib/admin-rich-comment-html";
import {
  classifyFieldOrigin,
  findLostManualFacts,
  isManualFactsKeptError,
  MANUAL_FACTS_KEPT_PREFIX,
  manualPolishKeptMessage,
  OWN_NOTES_FAILED_MESSAGE,
  isProtectedFieldOrigin,
  manualFactsKeptMessage,
  withManualAugmentNotes,
} from "@/lib/ai-field-origin";
import { stampDealerCommentBlock, stampGeneratedAgainstOnBlocks } from "@/lib/comment-powertrain-guard";
import { applySourceBlockGeneratedComment, isAiSourceCommentBlockKey, sourceBlockCommentsPlainForAi } from "@/lib/admin-source-comment-blocks";
import { applyCsddPdfImportToForm } from "@/lib/csdd-paste-parse";
import { applyCsddTechDataToBlock, csddVinMatchesOrder } from "@/lib/csdd-tech-data-apply";
import { runVendorPdfParse } from "@/lib/vendor-pdf-parse-core";
import { dropUnseenPhotoClaims, withoutUnreviewedPhotoText } from "@/lib/listing-photo-review";
import { readPhotoTextReviewed } from "@/lib/listing-photo-review-server";
import { isPhotoApproveCommand, parsePhotoVisionCommand } from "@/lib/listing-photo-vision";
import { applyClientWordingReplacements, findClientWordingHits, findRepeatedClientPhrases } from "@/lib/provin-client-wording";
import { BUSINESS_SKIPPED_FLASHMAX_FIELDS, findUnprovenCategoricalClaims, stripInPersonAdvice } from "@/lib/law-29-12-guards";
import { isB2bClientPdfVisibilityOrder } from "@/lib/pdf-visibility";

type WriteFail = { ok: false; error: string; attempts: number };

function writeFailed(e: unknown): WriteFail {
  return { ok: false, error: e instanceof Error ? e.message : "write_failed", attempts: 0 };
}

/**
 * Atvērtā cilne servera ierakstu saņem ar trīspusējo apvienošanu PA LAUKIEM (bez `draftBlocks` «serveris uzvar»):
 * admina nesaglabātie labojumi citos laukos paliek, darba lauki nāk no servera. Šie darbi nemaina cilnes
 * stāvokli pirms sākuma (atšķirībā no OneAuto produktu atzīmes), tāpēc «serveris uzvar» nav vajadzīgs.
 */
function draftFields(w: DraftBlockWriteResult | null): Pick<OrderTaskJobResult, "draftUpdated" | "draftError"> {
  if (!w) return { draftUpdated: false };
  if (!w.ok) return { draftUpdated: false, draftError: w.error };
  return { draftUpdated: w.written };
}

function asResult(r: OrderTaskJobResult): Record<string, unknown> {
  if (r.draftError) {
    return { ...r, detail: [r.detail, "Pasūtījumā neierakstījās - atver pasūtījumu un mēģini vēlreiz."].filter(Boolean).join(" ") };
  }
  return { ...r };
}

async function fetchJobPdf(sessionId: string, blobUrl: string, fileName: string): Promise<{ buffer: ArrayBuffer; fileName: string }> {
  try {
    const [fetched] = await fetchSourcePdfsFromBlob(sessionId, [{ url: blobUrl, name: fileName }]);
    if (!fetched) throw new BgJobPermanentError("PDF nav atrasts krātuvē - augšupielādē vēlreiz.");
    return { buffer: fetched.buffer, fileName: fetched.fileName };
  } catch (e) {
    if (e instanceof BgJobPermanentError) throw e;
    const msg = e instanceof Error ? e.message : "";
    if (msg === "blob_fetch_failed" || msg === "blob_path_session_mismatch" || msg === "file_too_large") {
      throw new BgJobPermanentError("PDF nav nolasāms no krātuves - augšupielādē vēlreiz.");
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// 1) Avotu PDF (AutoDNA / CarVertical / CARFAX / LTAB / dīleris / CC VIN / Finnik / Traficom)
// ---------------------------------------------------------------------------------------------

export const vendorPdfParseHandler: BgJobHandler = {
  async commit(job: BgJob) {
    const input = job.input as unknown as VendorPdfJobInput;
    if (!input?.blobUrl || !input.target) throw new BgJobPermanentError("Nederīga ievade.");
    const pdf = await fetchJobPdf(job.sessionId, input.blobUrl, input.fileName);
    // Parsēšanas konteksts - saglabātais melnraksts (pārlūks pirms darba saglabā).
    const base = await readOrderDraftSourceBlocks(job.sessionId);
    const r = await runVendorPdfParse({ sessionId: job.sessionId, targetRaw: input.target, fileName: pdf.fileName, buffer: pdf.buffer, sourceBlocks: base });
    const body = r.body as VendorPdfParseBody;
    if (r.status >= 300 || body.ok !== true) {
      // Parsēšanas kļūda (nav datu, nepareizs avots) - PDF paliek krātuvē, lai «Mēģināt vēlreiz» strādā.
      const msg = [body.error, body.detail].filter(Boolean).join(" - ");
      throw new BgJobPermanentError(msg || `HTTP ${r.status}`);
    }
    const changedKeys = body.changedKeys ?? [];
    const w =
      body.patchedSourceBlocks && changedKeys.length > 0
        ? await writeOrderDraftWorkspace(job.sessionId, (ws) => {
            const applied = applyParsedBlocksToCurrent({
              current: mergeSourceBlocksWithDefaults(ws.sourceBlocks),
              base,
              patched: body.patchedSourceBlocks!,
              changedKeys,
              ccVinPolicy: (next, prev) => applyCcVinDefaultCommentPolicy(next, prev),
            });
            return applied.changed.length > 0 ? { ...ws, sourceBlocks: applied.blocks } : null;
          }).catch(writeFailed)
        : null;
    const df = draftFields(w);
    // Dati ierakstīti - pagaidu PDF vairs nav vajadzīgs (kļūdas gadījumā paliek atkārtošanai).
    if (!df.draftError) await deleteSourcePdfBlobs(job.sessionId, [input.blobUrl]).catch(() => undefined);
    return asResult({
      title: orderTaskDoneTitle(VENDOR_PDF_JOB_TYPE, input.target, true),
      detail: vendorPdfNoticeText(body, pdf.fileName),
      errorCode: null,
      ...df,
    });
  },
  async cleanup(job) {
    const input = job.input as unknown as VendorPdfJobInput;
    if (input?.blobUrl) await deleteSourcePdfBlobs(job.sessionId, [input.blobUrl]).catch(() => undefined);
  },
};

// ---------------------------------------------------------------------------------------------
// 2) CSDD PDF parsēšana un CSDD reģistra tehniskie dati
// ---------------------------------------------------------------------------------------------

export const csddPdfParseHandler: BgJobHandler = {
  async commit(job: BgJob) {
    const input = job.input as unknown as CsddPdfJobInput;
    if (!input?.blobUrl) throw new BgJobPermanentError("Nederīga ievade.");
    const pdf = await fetchJobPdf(job.sessionId, input.blobUrl, input.fileName);
    const { ingestSourcePdfFile } = await import("@/lib/pdf-source-ingest");
    const { csddParseHasData } = await import("@/lib/source-pdf-ai-extract");
    let parsed: Awaited<ReturnType<typeof ingestSourcePdfFile>>;
    try {
      parsed = await ingestSourcePdfFile({ target: "csdd", buffer: pdf.buffer, fileName: pdf.fileName });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "unknown";
      if (msg === "missing_ai_key") throw new BgJobPermanentError("Serverī nav AI atslēgas.");
      if (msg === "pdf_too_large_for_ai") throw new BgJobPermanentError("PDF pārāk liels AI analīzei.");
      throw e;
    }
    const csdd = parsed.result as { rawUnprocessedData?: string; fields?: WorkspaceSourceBlocks["csdd"]; meta?: { extractionMethod?: string } };
    if (!csddParseHasData(parsed.result as Parameters<typeof csddParseHasData>[0]) || !csdd.fields) {
      throw new BgJobPermanentError("Neizdevās izvilkt datus no PDF - pārbaudi avotu vai izmanto RAW lauku.");
    }
    const fields = csdd.fields;
    const w = await writeOrderDraftBlock(job.sessionId, "csdd", (cur) => applyCsddPdfImportToForm(cur, fields, csdd.rawUnprocessedData ?? "")).catch(
      writeFailed,
    );
    const df = draftFields(w);
    if (!df.draftError) await deleteSourcePdfBlobs(job.sessionId, [input.blobUrl]).catch(() => undefined);
    const engine = csdd.meta?.extractionMethod === "text_layer" || parsed.plan === "local_parser" ? "lokālais parsers" : "Claude";
    return asResult({
      title: orderTaskDoneTitle(CSDD_PDF_JOB_TYPE, undefined, true),
      detail: `CSDD PDF „${pdf.fileName}” importēts (${engine}). Raw lauku var labot vai ielīmēt daļēji.`,
      errorCode: null,
      ...df,
    });
  },
  async cleanup(job) {
    const input = job.input as unknown as CsddPdfJobInput;
    if (input?.blobUrl) await deleteSourcePdfBlobs(job.sessionId, [input.blobUrl]).catch(() => undefined);
  },
};

export const csddTechFetchHandler: BgJobHandler = {
  async commit(job: BgJob) {
    const input = job.input as unknown as CsddTechJobInput;
    if (!input?.nr1) throw new BgJobPermanentError("Nederīga ievade.");
    const { fetchCsddTechDataCounted } = await import("@/lib/csdd-tech-data-counted");
    const snapshot = await fetchCsddTechDataCounted(input.nr1, "admin");
    const csddOk = snapshot.found || /nav atrast|nav reģistr|not found/i.test(snapshot.message);
    void import("@/lib/source-health-store")
      .then((m) => m.recordSourceOutcomes([{ id: "csdd", ok: csddOk, msg: snapshot.message }]))
      .catch(() => undefined);
    if (!snapshot.found) {
      return asResult({
        title: "CSDD reģistrs: nav atrasts",
        detail: snapshot.message || "CSDD reģistrā šāds numurs netika atrasts",
        errorCode: "not_found",
        draftUpdated: false,
      });
    }
    let conflicts = 0;
    let changed = false;
    const w = await writeOrderDraftBlock(job.sessionId, "csdd", (cur) => {
      const next = applyCsddTechDataToBlock(cur, snapshot.data, { nr1: input.nr1 });
      changed = Boolean(next);
      conflicts = next ? Object.keys(next.conflicts ?? {}).length : 0;
      return next;
    }).catch(writeFailed);
    const mismatch = csddVinMatchesOrder(snapshot.data.vin, input.orderVin);
    const parts = [
      snapshot.message,
      changed ? "" : "Reģistra dati nav mainījušies.",
      mismatch === false ? `Reģistra VIN (${snapshot.data.vin}) atšķiras no pasūtījuma.` : "",
      conflicts > 0 ? `${conflicts} laukos RAW/PDF vērtība atšķiras no reģistra (skat. dzeltenās atzīmes).` : "",
    ].filter(Boolean);
    return asResult({
      title: orderTaskDoneTitle(CSDD_TECH_JOB_TYPE, undefined, true),
      detail: parts.join(". ").replace(/\.\./g, "."),
      errorCode: null,
      ...draftFields(w),
    });
  },
};

// ---------------------------------------------------------------------------------------------
// 3) VIN SCAN izsoļu bildes -> AUCTION (cc_vin) galerija
// ---------------------------------------------------------------------------------------------

export const vinScanPhotosHandler: BgJobHandler = {
  async commit(job: BgJob) {
    const input = job.input as unknown as VinScanPhotosJobInput;
    if (!Array.isArray(input?.groups) || input.groups.length === 0) throw new BgJobPermanentError("Nav bilžu.");
    const { readOrderDraftUncached } = await import("@/lib/admin-order-draft-store");
    const { collectCcVinPhotoIdsFromWorkspace } = await import("@/lib/admin-cc-vin-photo-store");
    const { CC_VIN_MAX_PHOTOS, makeCcVinPhotoGroupId, normalizeCcVinPhotoGroups, syncCcVinPhotoGroupsAndFlat } = await import("@/lib/cc-vin-photo-types");
    const { importVinScanAuctionPhotoGroupsToCcVin } = await import("@/lib/order-vin-scan-photo-import");
    const { mergeImportedPhotoGroups } = await import("@/lib/auction-photo-group-merge");

    const draft = await readOrderDraftUncached(job.sessionId);
    const ccVin = mergeSourceBlocksWithDefaults(draft?.workspace?.sourceBlocks).cc_vin;
    const existingGroups = normalizeCcVinPhotoGroups(ccVin.photoGroups, ccVin.photos);
    const existing = collectCcVinPhotoIdsFromWorkspace(draft?.workspace ?? null).size;
    if (existing >= CC_VIN_MAX_PHOTOS) throw new BgJobPermanentError(`Galerijā jau ir ${CC_VIN_MAX_PHOTOS} bildes - vairāk nevar.`);
    const total = input.groups.reduce((n, g) => n + g.urls.length, 0);
    const result = await importVinScanAuctionPhotoGroupsToCcVin(job.sessionId, input.groups, {
      existingCount: existing,
      existingSourceUrls: existingGroups.flatMap((g) => g.photos.map((p) => p.sourceUrl).filter((u): u is string => Boolean(u))),
      existingContentHashes: existingGroups.flatMap((g) => g.photos.map((p) => p.contentHash).filter((h): h is string => Boolean(h))),
    });
    const incoming = (result.groups ?? [])
      .map((g) => ({
        title: g.title?.trim() || "VIN SCAN",
        photos: (g.photos ?? [])
          .filter((p) => Boolean(p.id))
          .map((p) => ({ id: p.id, ...(p.sourceUrl ? { sourceUrl: p.sourceUrl } : {}), ...(p.contentHash ? { contentHash: p.contentHash } : {}) })),
      }))
      .filter((g) => g.photos.length > 0);
    const added = incoming.reduce((n, g) => n + g.photos.length, 0);
    const failed = typeof result.failed === "number" ? result.failed : (result.failedUrls?.length ?? 0);
    const w =
      incoming.length > 0
        ? await writeOrderDraftBlock(job.sessionId, "cc_vin", (cur) => {
            const merged = mergeImportedPhotoGroups(cur.photoGroups ?? [], incoming, makeCcVinPhotoGroupId);
            const synced = syncCcVinPhotoGroupsAndFlat(merged);
            return { ...cur, photoGroups: synced.photoGroups, photos: synced.photos };
          }).catch(writeFailed)
        : null;
    const detail = [
      added > 0 ? `Pievienotas ${added} no ${total}.` : "Jaunu bilžu nav (jau galerijā).",
      failed > 0 ? `Neizdevās: ${failed}.` : "",
    ]
      .filter(Boolean)
      .join(" ");
    return asResult({
      title: orderTaskDoneTitle(VIN_SCAN_PHOTOS_JOB_TYPE, undefined, added > 0 || failed === 0),
      detail,
      errorCode: null,
      failed,
      ...draftFields(w),
    });
  },
};

// ---------------------------------------------------------------------------------------------
// 4) AI komentāri (viens lauks vienā darbā)
// ---------------------------------------------------------------------------------------------

const AI_TEXT_RESULT_MAX = 40_000;

function plainOf(html: string | undefined | null): string {
  return adminRichHtmlToPlainText(html ?? "").trim();
}

/**
 * Viens AI lauks vienā darbā. Konteksts - saglabātais melnraksts (pārlūks pirms darba saglabā), `orderEdits`
 * teksti - no ievades (kā līdz šim maršrutos). Ieraksta TIKAI, ja lauks kopš darba sākuma nav mainīts
 * (`existingDraftPlain`); citādi teksts paliek rezultātā un atvērtā lapa to ieliek kā līdz šim.
 */
const aiFieldWriter: BgJobHandler = {
  async commit(job: BgJob) {
    const input = job.input as unknown as AiFieldJobInput;
    const field = input?.field;
    if (!field || !(AI_FIELD_LABEL as Record<string, string>)[field]) throw new BgJobPermanentError("Nederīgs lauks.");
    // 29.12 (Nils, b2b-flashmax-saturs): PROVIN Business - bez kopsavilkuma (Nils to dzēš) un bez klātienes sadaļas.
    const business = isB2bClientPdfVisibilityOrder({ checkoutLine: input.checkoutLine ?? null, notes: input.notes ?? null });
    if (business && BUSINESS_SKIPPED_FLASHMAX_FIELDS.has(field)) {
      throw new BgJobPermanentError("PROVIN Business atskaitē šīs sadaļas nav - FLASH MAX to neģenerē (Nils 29.12).");
    }
    const { hasAnyAdminAiProviderKey } = await import("@/lib/admin-ai-dispatch");
    const { assertAiAllowedForSession } = await import("@/lib/admin-ai-demo-guard");
    const { parseAiOrderContextFromBody } = await import("@/lib/admin-ai-api-body");
    const { readOrderDraftUncached } = await import("@/lib/admin-order-draft-store");
    if (!hasAnyAdminAiProviderKey()) throw new BgJobPermanentError("Serverī nav AI atslēgas.");
    const guard = await assertAiAllowedForSession(job.sessionId);
    if (!guard.ok) throw new BgJobPermanentError(guard.detail || guard.error);

    const draft = await readOrderDraftUncached(job.sessionId);
    const ws = draft?.workspace ?? null;
    const draftBlocks = mergeSourceBlocksWithDefaults(ws?.sourceBlocks);
    const existing = (input.existingDraftPlain ?? "").trim();
    // 17.12 MANUĀLO LAUKU AIZSARDZĪBA: ar roku labots lauks (teksts ≠ pēdējais AI ieraksts) -> papildināšanas režīms:
    // manuālais teksts ir bāze promptā, pēc ģenerēšanas pārbauda, ka tā fakti nav izmesti. «Pārrakstīt pilnībā» tikai
    // ar operatora ķeksi (`overwriteManual`).
    const scope = job.scope ?? aiFieldJobScope(input);
    const { readFieldOriginStamps, recordAiFieldWrite } = await import("@/lib/ai-field-origin-store");
    const stamps = await readFieldOriginStamps(job.sessionId).catch(() => ({}) as Awaited<ReturnType<typeof readFieldOriginStamps>>);
    const origin = classifyFieldOrigin(existing, stamps[scope]);
    // 25.12 (Nils): AI foto teksts, ko cilvēks nav apstiprinājis, citiem laukiem nav fakts. Ierakstam lieto `cur`, ne šo kopiju.
    const photoReviewed = await readPhotoTextReviewed(job.sessionId, draftBlocks.listing_analysis.photoAnalysis, stamps);
    const sourceBlocks = withoutUnreviewedPhotoText(draftBlocks, photoReviewed);
    const augmentManual = isProtectedFieldOrigin(origin) && input.overwriteManual !== true;
    const genOperatorNotes = augmentManual ? withManualAugmentNotes(input.operatorNotes, existing) : input.operatorNotes;
    const parsedContext = parseAiOrderContextFromBody(
      {
        ...input,
        operatorNotes: genOperatorNotes,
        sessionId: job.sessionId,
        iriss: ws?.iriss ?? "",
        apskatesPlāns: ws?.apskatesPlāns ?? "",
        tehniskoRiskuAnalize: ws?.tehniskoRiskuAnalize ?? "",
        cenasAtbilstiba: ws?.cenasAtbilstiba ?? "",
      } as unknown as Record<string, unknown>,
      sourceBlocks,
      { photoTextReviewed: photoReviewed },
    );
    // Papildināšanas režīmā ģeneratori zina operatora tekstu - tā teikumus likumu sargi nemaina.
    const context = augmentManual ? { ...parsedContext, manualBasePlain: existing } : parsedContext;

    let text = "";
    let technicalRiskMap: Record<string, unknown> | null = null;
    let lintWarning: string | undefined;
    let operatorFlags: string[] | undefined;
    let marketWarnings: string[] = [];
    let photoApproved = false;
    let photoVisionDetail = "";
    let tirgus: { listedForSale: string; listingCreated: string; priceDrop: string } | undefined;
    const manualLabel = AI_FIELD_LABEL[field];
    /** Teksts nāk tikai no operatora teksta (avotu datu nav) - vienīgi noslīpēts. */
    let polishedOnly = false;
    const ownNotes = input.sharedNotes ? "" : (input.operatorNotes ?? "").trim();
    try {
    if (field === "technical_risks") {
      const { generateTechnicalRiskAnalysisWithAi } = await import("@/lib/admin-ai-technical-risks");
      const r = await generateTechnicalRiskAnalysisWithAi(context);
      text = r.text.trim();
      technicalRiskMap = (r.technicalRiskMap as Record<string, unknown> | null | undefined) ?? null;
      lintWarning = r.lintWarning?.trim() || undefined;
      operatorFlags = r.operatorFlags?.filter((f) => f.trim());
    } else if (field === "inspection") {
      const { generateInspectionRecommendationsWithAi } = await import("@/lib/admin-ai-inspection");
      text = (await generateInspectionRecommendationsWithAi(context)).trim();
    } else if (field === "summary") {
      const { generateSummaryAnalysisWithAi } = await import("@/lib/admin-ai-summary");
      const { ManualFactsLostError } = await import("@/lib/ai-field-origin");
      try {
        text = (await generateSummaryAnalysisWithAi(context)).trim();
      } catch (e) {
        if (e instanceof ManualFactsLostError) throw new BgJobPermanentError(e.message);
        throw e;
      }
    } else if (field === "incidents") {
      const { generateIncidentsSummaryWithAi } = await import("@/lib/admin-ai-incidents-summary");
      text = (await generateIncidentsSummaryWithAi(context)).trim();
    } else if (field === "mileage") {
      const { generateMileageCommentWithAi } = await import("@/lib/admin-ai-mileage-comment");
      try {
        text = (await generateMileageCommentWithAi(context, { manualField: augmentManual })).trim();
      } catch (e) {
        if (e instanceof Error && e.message === "empty_mileage_data") throw new BgJobPermanentError(AI_FIELD_EMPTY_DATA_ERRORS.mileage);
        throw e;
      }
    } else if (field === "sources_comparison") {
      const { generateSourcesComparisonWithAi } = await import("@/lib/admin-ai-sources-comparison");
      text = (await generateSourcesComparisonWithAi(context)).trim();
    } else if (field === "tirgus") {
      const { generateTirgusMarketWithAi } = await import("@/lib/admin-ai-tirgus-market");
      let r: Awaited<ReturnType<typeof generateTirgusMarketWithAi>>;
      try {
        r = await generateTirgusMarketWithAi(context);
      } catch (e) {
        if (e instanceof Error && e.message === "empty_order_context") throw new BgJobPermanentError(AI_FIELD_EMPTY_DATA_ERRORS.tirgus);
        throw e;
      }
      text = (r.comments ?? "").trim();
      marketWarnings = r.warnings ?? [];
      tirgus = { listedForSale: (r.listedForSale ?? "").trim(), listingCreated: (r.listingCreated ?? "").trim(), priceDrop: (r.priceDrop ?? "").trim() };
    } else if (field === "listing_photo" && isPhotoApproveCommand(input.operatorNotes)) {
      // 25.12 izmēģinājums: operators AI foto tekstu pieņem bez labojumiem - bez AI izsaukuma.
      if (!existing) throw new BgJobPermanentError("Foto lauks ir tukšs - nav ko apstiprināt.");
      text = existing;
      photoApproved = true;
    } else if (field === "listing_photo" && parsePhotoVisionCommand(input.operatorNotes) != null) {
      // 25.12 izmēģinājums ar īstām bildēm: tikai šim pasūtījumam un tikai ar komandu. Cilvēka tekstu neaiztiek.
      if (isProtectedFieldOrigin(origin) || hasListingPhotoNoDefectsMark(existing)) {
        throw new BgJobPermanentError("Foto laukā jau ir ar roku rakstīts teksts - tas paliek. Lai izmēģinātu AI, vispirms iztukšo lauku.");
      }
      const { runListingPhotoVision } = await import("@/lib/listing-photo-vision-server");
      try {
        const r = await runListingPhotoVision(job.sessionId, draftBlocks, parsePhotoVisionCommand(input.operatorNotes)!);
        text = r.text;
        photoVisionDetail = r.detail;
      } catch (e) {
        // Maksas izsaukumu automātiski neatkārto.
        throw new BgJobPermanentError(e instanceof Error ? e.message : "Foto analīze neizdevās.");
      }
    } else if (field === "listing_photo") {
      const { generateListingFieldCommentWithAi } = await import("@/lib/admin-ai-listing-field");
      try {
        text = (await generateListingFieldCommentWithAi({ ...context, field: "photoAnalysis", existingDraftPlain: existing || undefined, photoPolishNotes: input.operatorNotes, photoOwnNotes: ownNotes })).trim();
        polishedOnly = true;
      } catch (e) {
        // Tukšs lauks (AI bildes neredz) vai nedrošs slīpējums - lauks paliek neskarts, ✨ poga rāda iemeslu.
        throw new BgJobPermanentError(e instanceof Error ? e.message : "Foto analīze netika uzrakstīta.");
      }
    } else if (field === "listing_sales") {
      const { generateListingFieldCommentWithAi } = await import("@/lib/admin-ai-listing-field");
      try {
        text = (
          await generateListingFieldCommentWithAi({ ...context, field: "listingSalesContext", existingDraftPlain: existing || undefined })
        ).trim();
      } catch (e) {
        if (e instanceof Error && e.message === "missing_listing_paste") throw new BgJobPermanentError(AI_FIELD_EMPTY_DATA_ERRORS.listing);
        throw e;
      }
    } else if (field === "listing_seller") {
      const { generateSellerAnalysisWithAi } = await import("@/lib/admin-ai-seller");
      const seller = input.extraSellerName?.trim() || sourceBlocks.listing_analysis.extraSellerName.trim();
      try {
        text = (await generateSellerAnalysisWithAi({ ...context, extraSellerName: seller || context.extraSellerName || undefined })).trim();
      } catch (e) {
        if (e instanceof Error && e.message === "missing_seller_input") throw new BgJobPermanentError(AI_FIELD_EMPTY_DATA_ERRORS.seller);
        throw e;
      }
    } else {
      // source_comment
      const { generateSourceCommentWithAi } = await import("@/lib/admin-ai-source-comment");
      const { parseAiModelTier } = await import("@/lib/ai-admin-model-tier");
      const { parseCommentBreadth } = await import("@/lib/ai-comment-breadth");
      const blockKey = input.blockKey ?? "";
      if (!isAiSourceCommentBlockKey(blockKey)) throw new BgJobPermanentError("Nederīgs avots.");
      try {
        text = (
          await generateSourceCommentWithAi({
            sessionId: job.sessionId,
            blockKey,
            citiAvotiSectionIndex: input.citiAvotiSectionIndex,
            targetField: input.targetField ?? "comments",
            vin: input.vin || null,
            listingUrl: input.listingUrl || null,
            customerName: input.customerName || null,
            notes: input.notes || null,
            sourceBlocks,
            iriss: ws?.iriss ?? "",
            apskatesPlāns: ws?.apskatesPlāns ?? "",
            tehniskoRiskuAnalize: ws?.tehniskoRiskuAnalize ?? "",
            cenasAtbilstiba: ws?.cenasAtbilstiba ?? "",
            internalComment: input.internalComment,
            mileageComment: input.mileageComment,
            sourcesComparisonComment: input.sourcesComparisonComment,
            operatorNotes: genOperatorNotes,
            ...(augmentManual ? { manualBasePlain: existing } : {}),
            existingDraftPlain:
              existing ||
              plainOf(sourceBlockCommentsPlainForAi(blockKey, sourceBlocks, input.citiAvotiSectionIndex, input.targetField ?? "comments")),
            modelTier: parseAiModelTier(input.modelTier),
            commentBreadth: parseCommentBreadth(input.commentBreadth),
            checkoutLine: input.checkoutLine || null,
            amountTotalCents: typeof input.amountTotalCents === "number" ? input.amountTotalCents : null,
            isolateDealerComments: null,
          })
        ).trim();
      } catch (e) {
        if (e instanceof Error && e.message === "empty_source_data") throw new BgJobPermanentError(AI_FIELD_EMPTY_DATA_ERRORS.source);
        throw e;
      }
    }
    } catch (e) {
      // 27.12 (Nils): operatora aizpildīts lauks pēc FLASH MAX vienmēr ir pārskatīts - arī bez avotu datiem vai ja AI
      // versija izmeta viņa faktus.
      const message = e instanceof BgJobPermanentError ? e.message : "";
      const noData = (Object.values(AI_FIELD_EMPTY_DATA_ERRORS) as string[]).includes(message);
      const factsLost = field === "summary" && augmentManual && isManualFactsKeptError(message);
      const fromNotes = noData && Boolean(ownNotes);
      if (!fromNotes && (!isProtectedFieldOrigin(origin) || (!noData && !factsLost))) throw e;
      const { polishManualField, writeFieldFromOwnNotes } = await import("@/lib/manual-field-polish");
      const polished = fromNotes
        ? await writeFieldFromOwnNotes({ label: manualLabel, manual: existing, notes: ownNotes })
        : await polishManualField({ label: manualLabel, manual: existing, operatorNotes: input.operatorNotes });
      if (!polished) throw factsLost ? e : new BgJobPermanentError(fromNotes ? OWN_NOTES_FAILED_MESSAGE : manualPolishKeptMessage());
      text = polished;
      polishedOnly = true;
    }
    if (!text) throw new BgJobPermanentError("AI atgrieza tukšu tekstu - mēģini vēlreiz.");
    if (augmentManual && !polishedOnly && !photoApproved) {
      const { lostManualContent } = await import("@/lib/manual-field-polish-core");
      const lost = lostManualContent(existing, text);
      if (lost.length) {
        const { recoverManualField } = await import("@/lib/manual-field-polish");
        text = (await recoverManualField({ label: manualLabel, manual: existing, operatorNotes: input.operatorNotes, augmented: text, lost })) ?? "";
        if (!text) throw new BgJobPermanentError(`${MANUAL_FACTS_KEPT_PREFIX}: AI versija izmeta ${lost.join(", ")}. Papildini ar roku vai FLASH MAX logā ieķeksē «pārrakstīt pilnībā».`);
      }
    }
    // 25.12 (Nils): viena vārdnīca visiem laukiem - arī koda ieliktajiem teikumiem; operatora bāzes vārdi paliek.
    text = applyClientWordingReplacements(text, { keep: augmentManual || photoApproved ? existing : "" });
    // 29.12 (Nils): Business atskaitē klātienes nav - klātienes teikumi (nobraukums, bojājumi, avoti) ārā.
    if (business) text = stripInPersonAdvice(text, augmentManual ? existing : "") || text;
    const humanPhotoText = [input.operatorNotes ?? "", augmentManual ? existing : ""].join("\n");
    if (!photoReviewed && field !== "listing_photo") {
      text = dropUnseenPhotoClaims(text, { humanText: humanPhotoText, listingText: sourceBlocks.listing_analysis.listingPasteRaw });
    }
    // Kopsavilkums manuālos faktus pārbauda pats pirms garuma saīsināšanas (17.12, 6. kārta).
    if (augmentManual && field !== "summary") {
      const lost = findLostManualFacts(existing, text);
      // Manuālie fakti pazuduši -> lauks paliek, kā operators to uzrakstīja (FLASH MAX: «izlaists», ne kļūda).
      if (lost.length) throw new BgJobPermanentError(manualFactsKeptMessage(lost));
    }

    // 25.12: foto lauks ir 1-2 teikumi bez virsraksta - pirmo teikumu treknrakstā nepārvērš (arī operatora).
    const html = field === "listing_photo" ? plainTextToMinimalRichHtml(text) : aiExpertSourceCommentToRichHtml(text);
    /** Lauka teksts tieši pēc ieraksta (tas pats lasījums, ar ko salīdzina `existing`) - AI nospiedumam. */
    let writtenPlain: string | null = null;
    let changedMeanwhile = false;
    let w: DraftBlockWriteResult | WriteFail;
    if (isAiFieldOrderEditsField(field)) {
      // `orderEdits` - atsevišķi no darba zonas: etag + tikai šis lauks (admina citi lauki paliek).
      const key = AI_FIELD_ORDER_EDITS_KEY[field];
      w = await writeOrderDraftOrderEdits(job.sessionId, (cur) => {
        if (plainOf(cur[key]) !== existing) {
          changedMeanwhile = true;
          return null;
        }
        writtenPlain = plainOf(html);
        return { [key]: html };
      }).catch(writeFailed);
    } else {
      w = await writeOrderDraftWorkspace(job.sessionId, (cur) => {
        const blocks = mergeSourceBlocksWithDefaults(cur.sourceBlocks);
        if (isAiFieldWorkspaceField(field)) {
          const key = AI_FIELD_WORKSPACE_KEY[field];
          // Admins pa to laiku pats rakstīja šajā laukā - neko nepārraksta (teksts paliek rezultātā).
          if (plainOf(cur[key]) !== existing) {
            changedMeanwhile = true;
            return null;
          }
          const next = { ...cur, [key]: html };
          writtenPlain = plainOf(html);
          if (field === "technical_risks" || field === "summary") {
            next.sourceBlocks = stampGeneratedAgainstOnBlocks(blocks, input.vin, field);
          }
          if (field === "technical_risks" && technicalRiskMap) {
            next.technicalRiskMap = {
              ...technicalRiskMap,
              ...(cur.technicalRiskMap?.hide_cost_bands ? { hide_cost_bands: true } : {}),
            } as typeof cur.technicalRiskMap;
          }
          return next;
        }
        if (field === "tirgus") {
          const t = blocks.tirgus;
          if (plainOf(t.comments) !== existing) {
            changedMeanwhile = true;
            return null;
          }
          writtenPlain = plainOf(html);
          return {
            ...cur,
            sourceBlocks: {
              ...blocks,
              tirgus: {
                ...t,
                listedForSale: tirgus?.listedForSale || t.listedForSale,
                listingCreated: tirgus?.listingCreated || t.listingCreated,
                priceDrop: tirgus?.priceDrop || t.priceDrop,
                comments: html,
              },
            },
          };
        }
        if (field === "listing_photo" || field === "listing_seller" || field === "listing_sales") {
          const la = blocks.listing_analysis;
          const k = field === "listing_photo" ? "photoAnalysis" : field === "listing_sales" ? "listingSalesContext" : "sellerPortrait";
          if (plainOf(la[k]) !== existing) {
            changedMeanwhile = true;
            return null;
          }
          writtenPlain = plainOf(html);
          return { ...cur, sourceBlocks: { ...blocks, listing_analysis: { ...la, [k]: html } } };
        }
        // source_comment
        const blockKey = input.blockKey ?? "";
        if (!isAiSourceCommentBlockKey(blockKey)) return null;
        const tf = input.targetField ?? "comments";
        if (plainOf(sourceBlockCommentsPlainForAi(blockKey, blocks, input.citiAvotiSectionIndex, tf)) !== existing) {
          changedMeanwhile = true;
          return null;
        }
        const nextBlock = stampDealerCommentBlock(
          blockKey,
          tf,
          applySourceBlockGeneratedComment(blockKey, blocks[blockKey], html, { citiAvotiSectionIndex: input.citiAvotiSectionIndex, targetField: tf }),
          blocks,
          input.vin,
        );
        const nextBlocks = { ...blocks, [blockKey]: nextBlock } as typeof blocks;
        writtenPlain = plainOf(sourceBlockCommentsPlainForAi(blockKey, nextBlocks, input.citiAvotiSectionIndex, tf));
        return { ...cur, sourceBlocks: nextBlocks };
      }).catch(writeFailed);
    }

    // 29.12 (Nils, izmērāmība): AI teksts ģenerēšanas brīdī (arī, ja lauks pa to laiku mainīts) - pārim ar nosūtīto.
    if (!polishedOnly && !augmentManual) {
      const { buildGeneratedRecord, pairFieldKeyFromScope } = await import("@/lib/ai-text-pairs");
      const { writeAiTextPairRecord } = await import("@/lib/ai-text-pairs-store");
      const { PROVIN_AI_PROMPT_VERSION } = await import("@/lib/ai-prompt-version");
      await writeAiTextPairRecord(
        buildGeneratedRecord({
          sessionId: job.sessionId,
          field: pairFieldKeyFromScope(scope),
          source: "flashmax",
          stage: "ai",
          text: writtenPlain ?? text,
          promptVersion: PROVIN_AI_PROMPT_VERSION,
          ...(input.modelTier ? { model: String(input.modelTier) } : {}),
        }),
      ).catch(() => undefined);
    }
    if (w.ok && w.written && !changedMeanwhile && writtenPlain != null) {
      await recordAiFieldWrite(job.sessionId, scope, writtenPlain, { manualBase: augmentManual, ...(photoApproved || (field === "listing_photo" && polishedOnly && (photoReviewed || (ownNotes && !existing))) ? { reviewed: true } : {}) });
    }
    const label = orderTaskJobSourceLabel(AI_FIELD_JOB_TYPE, scope);
    // 17.12 critic (✨): deterministiskie sargi uzrakstītajam tekstam - tikai piezīmes, teksts nemainās.
    let criticNotes: string[] = [];
    try {
      const { buildCanonicalFacts } = await import("@/lib/canonical-facts-sheet");
      const { buildSituationMap } = await import("@/lib/ai-situation-map");
      const { criticFieldIdForAiField, criticNotesForField } = await import("@/lib/ai-critic");
      const { buildFlashMaxReviewSourceEvidence } = await import("@/lib/flash-max-review-evidence");
      const { timingCheckContextFromOrder } = await import("@/lib/tech-risk-verify");
      const { oilOemUnknownFromFacts } = await import("@/lib/law-order-guards");
      const facts = buildCanonicalFacts(context);
      const situation = buildSituationMap(context, { facts });
      criticNotes = criticNotesForField(text, criticFieldIdForAiField(field, input.blockKey, input.targetField), {
        evidenceText: [situation.text, facts.sheet, buildFlashMaxReviewSourceEvidence(sourceBlocks, { vinScan: draft?.vinScan })].join("\n"),
        intermediary: situation.intermediaryImport,
        oilOemUnknown: oilOemUnknownFromFacts(facts),
        odometer: facts,
        situation,
        unseenPhotos: photoReviewed ? null : { humanText: humanPhotoText },
        // 17.12 (D): ķēde / siksna pret tabulu jebkurā ✨ laukā.
        ...timingCheckContextFromOrder({ sourceBlocks, vin: context.vin, storedTimingDrive: (technicalRiskMap?.timing_drive ?? ws?.technicalRiskMap?.timing_drive) as TechnicalRiskMapTimingDrive | null | undefined }),
      }).slice(0, 8);
    } catch {
      criticNotes = [];
    }
    const wordingNotes = [
      ...findClientWordingHits(text).map((h) => `Vārds «${h.match}» (${h.kind}) - labāk: ${h.good}.`),
      // 29.12 (Nils «B»): kategoriski tikai ar faktu - tikai piezīme, teksts netiek mainīts.
      ...findUnprovenCategoricalClaims(text).slice(0, 2).map((s) => `Apgalvojums bez fakta («${s.slice(0, 90)}») - lieto «var būt», «iespējams» vai pieliec faktu.`),
      ...findRepeatedClientPhrases(text).map((h) => `«${h.label}» laukā ${h.count} reizes - pietiek ar vienu.`),
    ];
    criticNotes = [...marketWarnings, ...wordingNotes, ...criticNotes].slice(0, 8);
    const criticDetail = criticNotes.length ? `Pārbaudītājs: ${criticNotes.length} piezīme(s) - ${criticNotes[0]}` : undefined;
    return asResult({
      title: orderTaskDoneTitle(AI_FIELD_JOB_TYPE, scope, true),
      detail: changedMeanwhile ? `${label}: lauks pa to laiku mainīts - teksts nav ierakstīts, atver pasūtījumu.` : photoVisionDetail || (photoApproved ? "Foto teksts apstiprināts - to drīkst izmantot arī citi lauki." : criticDetail),
      ...(criticNotes.length ? { criticNotes } : {}),
      errorCode: changedMeanwhile ? "field_changed" : null,
      ...draftFields(w),
      text: text.slice(0, AI_TEXT_RESULT_MAX),
      ...(tirgus ? { tirgus } : {}),
      ...(technicalRiskMap ? { technicalRiskMap } : {}),
      ...(lintWarning ? { lintWarning } : {}),
      ...(operatorFlags?.length ? { operatorFlags } : {}),
    });
  },
};

/** 27.12: prompta versija un neapstrādātais modeļa teksts - tikai darba datos (sk. ai-raw-capture.ts). */
export const aiFieldHandler: BgJobHandler = {
  async commit(job: BgJob) {
    const raw: AiRawCall[] = [];
    const result = await withAiRawCapture(raw, () => aiFieldWriter.commit(job));
    return { ...result, aiTrace: { promptVersion: PROVIN_AI_PROMPT_VERSION, ...(raw.length ? { raw } : {}) } };
  },
};

// ---------------------------------------------------------------------------------------------
// 5) TheCarApi (abonements) un JoJ (maksas meklēšana ar kešu)
// ---------------------------------------------------------------------------------------------

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * Avota bloks aprēķināts no `prev` (nolasīts darba sākumā). Ja admins pa to laiku bloku mainīja -
 * pa laukiem: avota mainītie lauki no jaunā, pārējie paliek.
 */
function rebaseBlock<T>(computed: T, prev: T, cur: T): T {
  return sameJson(cur, prev) ? computed : (mergeSourceBlockFields(computed, cur, prev) as T);
}

const THECARAPI_BUDGET_MS = 240_000;

export const thecarapiIngestHandler: BgJobHandler = {
  async commit(job: BgJob) {
    const input = job.input as unknown as ThecarapiJobInput;
    if (!input?.vin) throw new BgJobPermanentError("Nederīga ievade.");
    const { fetchThecarapiCcVinMerge } = await import("@/lib/thecarapi-cc-vin");
    const { thecarapiJsonHasDetail } = await import("@/lib/vin-scan/thecarapi-fields");
    const prev = await readOrderDraftBlock(job.sessionId, "cc_vin");
    const result = await fetchThecarapiCcVinMerge({
      vin: input.vin,
      prev,
      sessionId: job.sessionId,
      skipCache: input.skipCache,
      deadline: Date.now() + THECARAPI_BUDGET_MS,
    });
    const status = { used: result.used, cap: result.cap, fromCache: result.fromCache, cachedAt: result.cachedAt ?? undefined, summary: result.parse.summary };
    if (result.error === "missing_thecarapi_credentials" || result.error === "thecarapi_disabled" || result.error === "no_cache") {
      return asResult({ title: "TheCarApi: nav ielasīts", detail: result.parse.summary, errorCode: result.error, draftUpdated: false, ...status });
    }
    const block = result.block;
    const w = block
      ? await writeOrderDraftBlock(job.sessionId, "cc_vin", (cur) => {
          const next = rebaseBlock(block, prev, cur);
          return sameJson(next, cur) ? null : next;
        }).catch(writeFailed)
      : null;
    const upstreamError = result.parse.status === "unknown" || result.parse.status === "timeout";
    const cacheHasDetail =
      result.records.length > 0 &&
      result.records.every((r) => !r.id || thecarapiJsonHasDetail(r.rawDetail) || thecarapiJsonHasDetail(r.raw));
    return asResult({
      title: upstreamError
        ? "TheCarApi: neatbildēja"
        : result.parse.status === "none"
          ? "TheCarApi: nav ierakstu"
          : orderTaskDoneTitle(THECARAPI_JOB_TYPE, undefined, true),
      detail: [result.parse.summary, result.partial ? "Ielādēts daļēji (laika limits) - nospied vēlreiz, lai papildinātu." : ""].filter(Boolean).join(" "),
      errorCode: upstreamError ? "upstream_error" : null,
      ...draftFields(w),
      ...status,
      cacheHasDetail,
      parseStatus: result.parse.status,
      partial: result.partial === true,
    });
  },
};

export const jojIngestHandler: BgJobHandler = {
  // Maksas meklēšana: neparedzēta kļūda -> «nav zināms, vai nopirkts», atkārtot tikai ar apstiprinājumu.
  commitFailureUncertain: true,
  async commit(job: BgJob) {
    const input = job.input as unknown as JojJobInput;
    if (!input?.vin) throw new BgJobPermanentError("Nederīga ievade.");
    const { fetchJojAsvMerge } = await import("@/lib/joj-asv-api");
    const { normalizeJojKnownLot } = await import("@/lib/vin-scan/parse-joj");
    const { asvBlockAfterJojIngest } = await import("@/lib/joj-asv-merge");
    const { normalizeAsvBlock } = await import("@/lib/asv-report");
    const prev = normalizeAsvBlock(await readOrderDraftBlock(job.sessionId, "asv"));
    const knownLot =
      normalizeJojKnownLot(input.knownLot) ?? normalizeJojKnownLot({ lot: prev.jojIngest?.lot, domain: prev.jojIngest?.lotDomain });
    const result = await fetchJojAsvMerge({
      vin: input.vin,
      prev,
      sessionId: job.sessionId,
      listingUrl: input.listingUrl || undefined,
      skipCache: input.skipCache,
      knownLot,
      retryPhotoGroups: input.retryPhotoGroups,
    });
    const credsMissing = result.error === "missing_joj_credentials";
    const upstream = !credsMissing && result.parse.status === "unknown";
    // Nav atslēgas / kļūda: tikai statuss (`jojIngest`), dati netiek aiztikti - tāpat kā joslā.
    const computed = credsMissing ? { ...prev, jojIngest: result.jojIngest } : asvBlockAfterJojIngest(prev, result);
    const w = computed
      ? await writeOrderDraftBlock(job.sessionId, "asv", (cur) => {
          const next = rebaseBlock(computed, prev, normalizeAsvBlock(cur));
          return sameJson(next, cur) ? null : next;
        }).catch(writeFailed)
      : null;
    const failedPhotoCount = (result.failedPhotoGroups ?? []).reduce((n, g) => n + g.urls.length, 0);
    const status = result.parse.status;
    return asResult({
      title: credsMissing
        ? "JoJ: nav atslēgas"
        : upstream
          ? "JoJ: neatbildēja"
          : status === "found"
            ? orderTaskDoneTitle(JOJ_JOB_TYPE, undefined, true)
            : "JoJ: nav ierakstu",
      detail: [result.parse.summary, failedPhotoCount > 0 ? `Neielādētas bildes: ${failedPhotoCount}.` : ""].filter(Boolean).join(" "),
      errorCode: credsMissing ? "missing_joj_credentials" : upstream ? "upstream_error" : null,
      ...draftFields(w),
      failedPhotoCount,
      summary: result.parse.summary,
    });
  },
};

export const ORDER_TASK_HANDLERS: Record<string, BgJobHandler> = {
  [VENDOR_PDF_JOB_TYPE]: vendorPdfParseHandler,
  [CSDD_PDF_JOB_TYPE]: csddPdfParseHandler,
  [CSDD_TECH_JOB_TYPE]: csddTechFetchHandler,
  [VIN_SCAN_PHOTOS_JOB_TYPE]: vinScanPhotosHandler,
  [AI_FIELD_JOB_TYPE]: aiFieldHandler,
  [THECARAPI_JOB_TYPE]: thecarapiIngestHandler,
  [JOJ_JOB_TYPE]: jojIngestHandler,
};
