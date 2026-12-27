import "server-only";

import { contradictionFeedbackSnapshotField } from "@/lib/contradiction-feedback";
import { filterOrderEditsPatchByBase, orderEditsEtag } from "@/lib/admin-order-edits-merge";
import { createHash } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { get } from "@vercel/blob";
import { normalizeBlobEtag } from "@/lib/blob-etag";
import { BlobReadFailedError, isBlobMissingError } from "@/lib/blob-read";
import { putBlobBodyIfMatch } from "@/lib/blob-if-match-put";
import { ConditionalWriteConflict, isConditionalWriteConflict } from "@/lib/conditional-write";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { orderDraftHasInput } from "@/lib/manual-order-blank";
import { getStripeCheckoutSessionMeta } from "@/lib/admin-stripe-cache";
import {
  invalidateOrderDraftCache,
  readOrderDraftCached,
  readOrderDraftShared,
} from "@/lib/admin-order-draft-cache";
import {
  dashboardDraftEntryFromOrderEdits,
  upsertDashboardDraftIndexEntry,
} from "@/lib/admin-dashboard-draft-index";
import type {
  OrderDraftOrderEdits,
  OrderDraftRevisionMeta,
  OrderDraftState,
  OrderDraftWorkspaceBody,
} from "@/lib/admin-order-draft-types";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { mergeProvinBannerPdfInclude, mergeProvinManualBanners } from "@/lib/provin-alert-banners";
import { hydrateWorkspaceFromStorage } from "@/lib/admin-source-blocks";
import { applyNullClears, type NullClears } from "@/lib/admin-order-draft-null-clear";
import { parseSourceBlockWipes, sourceBlockWipesSnapshotField } from "@/lib/admin-source-block-wipes";
import { deletedPhotoIdsSnapshotField } from "@/lib/admin-photo-tombstones";
import { clearedFieldsSnapshotField } from "@/lib/admin-cleared-fields";
import { technicalRiskMapSnapshotField } from "@/lib/admin-ai-technical-risk-map-types";
import { odometerAnomalyOverridesSnapshotField } from "@/lib/odometer-anomaly-classify";
import { dealerMajorWorkOverridesSnapshotField } from "@/lib/dealer-major-works-override-persist";
import { dealerSignalsSnapshotField } from "@/lib/dealer-signals-persist";
import { deepSanitizeDraftStrings, sanitizeDraftTextForStorage } from "@/lib/admin-draft-sanitize";
import { parseOrderAdminNote } from "@/lib/order-admin-note";
import { parseInvoiceBuyerOverride } from "@/lib/invoice-buyer";
import { parseAutoIngestStatus } from "@/lib/admin-auto-ingest";
import { orderVinScanDashboardHintFromRecord, parseOrderVinScanRecord } from "@/lib/order-vin-scan";
import { parseOrderVinPlateResolution } from "@/lib/order-vin-plate-resolution";
import { normalizePlateNumber } from "@/lib/order-field-validation";
import {
  coalesceOrderDraftWorkspacePatch,
  orderDraftWorkspaceToPersistBody,
} from "@/lib/admin-order-draft-workspace-merge";
import { detectWorkspaceShrink } from "@/lib/admin-workspace-safety";
import {
  isBlobRevisionId,
  listBlobRevisions,
  readBlobRevisionDoc,
  shouldWriteBlobRevision,
  writeBlobRevision,
} from "@/lib/admin-order-draft-revisions-blob";
import {
  nextWorkspaceRevisionAfterRestore,
  stableWorkspaceChecksum,
  verifyWorkspaceIntegrity,
  workspaceFillScoreFromDraft,
} from "@/lib/admin-workspace-integrity";

const DEFAULT_RELATIVE_DIR = ".data/admin-order-drafts";
const DRAFT_REVISIONS_DIRNAME = "_revisions";
const MAX_DRAFT_REVISIONS_PER_SESSION = 40;

/** Viena sesija: lasīšana+rakstīšana pēc kārtas šajā instancē. Starp instancēm drošība ir Blob `ifMatch`. */
const draftWriteLocks = new Map<string, Promise<unknown>>();

type DraftLease = {
  blobEtag: string | null;
  blobSeen: boolean;
  fsEtag: string | null;
  fsSeen: boolean;
};

const draftLeaseStorage = new AsyncLocalStorage<DraftLease>();

const DRAFT_CAS_ATTEMPTS = 6;

function blankDraftLease(): DraftLease {
  return { blobEtag: null, blobSeen: false, fsEtag: null, fsSeen: false };
}

function withDraftWriteLock<T>(sessionId: string, fn: () => Promise<T>): Promise<T> {
  const prev = draftWriteLocks.get(sessionId) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(async () => {
    let last: unknown;
    for (let attempt = 0; attempt < DRAFT_CAS_ATTEMPTS; attempt++) {
      try {
        return await draftLeaseStorage.run(blankDraftLease(), fn);
      } catch (err) {
        last = err;
        if (!isConditionalWriteConflict(err) || attempt === DRAFT_CAS_ATTEMPTS - 1) throw err;
      }
    }
    throw last instanceof Error ? last : new ConditionalWriteConflict();
  });
  draftWriteLocks.set(sessionId, next);
  void next.catch(() => undefined).finally(() => {
    if (draftWriteLocks.get(sessionId) === next) draftWriteLocks.delete(sessionId);
  });
  return next;
}

function noteBlobLease(etag: string | null): void {
  const lease = draftLeaseStorage.getStore();
  if (!lease) return;
  lease.blobSeen = true;
  lease.blobEtag = normalizeBlobEtag(etag);
}

function noteFsLease(etag: string | null): void {
  const lease = draftLeaseStorage.getStore();
  if (!lease) return;
  lease.fsSeen = true;
  lease.fsEtag = etag;
}

function hashDraftBody(body: string): string {
  return createHash("sha256").update(body).digest("hex");
}

type OrderDraftBlobConfig = { token: string; prefix: string };

function resolveOrderDraftBlob(): OrderDraftBlobConfig | null {
  const rawPrefix = (process.env.ADMIN_ORDER_DRAFT_BLOB_PREFIX ?? "").trim();
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  if (!rawPrefix || !token) return null;
  const prefix = rawPrefix.endsWith("/") ? rawPrefix : `${rawPrefix}/`;
  return { token, prefix };
}

/** Blob konfigurācija rēķinu skaitītājam un pasūtījumu JSON (Vercel produkcija). */
export function getOrderDraftBlobConfig(): OrderDraftBlobConfig | null {
  return resolveOrderDraftBlob();
}

function resolveDraftDir(): string | null {
  const raw = process.env.ADMIN_ORDER_DRAFT_DIR?.trim() ?? "";
  const off = ["0", "false", "no", "off", "disabled"];
  if (off.includes(raw.toLowerCase())) return null;
  if (raw) return path.resolve(raw);
  /** Vercel serverless: `cwd` apakšmape bieži nav rakstāma → PATCH 503. */
  if (process.env.VERCEL === "1") {
    return path.join(os.tmpdir(), "provin-admin-order-drafts");
  }
  return path.join(process.cwd(), DEFAULT_RELATIVE_DIR);
}

function orderDraftBlobPathname(prefix: string, sessionId: string): string {
  return `${prefix}${sessionId}.json`;
}

const DRAFT_READ_RETRY_MS = 300;

/**
 * `null` = melnraksta droši nav (404). Jebkura cita kļūda (429, tīkls, bojāts JSON) pēc atkārtojuma tiek mesta:
 * 23.12 - agrāk tā kļuva par «tukšs», un nākamais raksts (piem. rēķina numurs) pārrakstīja visu darba zonu.
 */
async function readOrderDraftJsonFromBlob(
  sessionId: string,
  blob: OrderDraftBlobConfig,
): Promise<unknown | null> {
  try {
    return await readOrderDraftJsonFromBlobOnce(sessionId, blob);
  } catch {
    await new Promise((r) => setTimeout(r, DRAFT_READ_RETRY_MS));
    return readOrderDraftJsonFromBlobOnce(sessionId, blob);
  }
}

async function readOrderDraftJsonFromBlobOnce(
  sessionId: string,
  blob: OrderDraftBlobConfig,
): Promise<unknown | null> {
  let res: Awaited<ReturnType<typeof get>>;
  try {
    res = await get(orderDraftBlobPathname(blob.prefix, sessionId), {
      access: "private",
      token: blob.token,
      /** Bez keša — citādi „Izpildīts” / workspace PATCH var nolasīt novecojušu JSON un pārrakstīt. */
      useCache: false,
    });
  } catch (err) {
    if (!isBlobMissingError(err)) throw new BlobReadFailedError(err instanceof Error ? err.message : "blob_get_failed");
    res = null;
  }
  if (!res) {
    noteBlobLease(null);
    return null;
  }
  if (res.statusCode !== 200 || !res.stream) throw new BlobReadFailedError(`blob_get_status_${res.statusCode}`);
  try {
    const parsed = JSON.parse(await new Response(res.stream).text()) as unknown;
    if (!parsed || typeof parsed !== "object") throw new Error("json_not_object");
    /** `get()` atgriež vāju ETag (`W/"…"`); `put({ ifMatch })` prasa stipro - citādi katrs saglabājums ir konflikts. */
    noteBlobLease(normalizeBlobEtag(res.blob?.etag));
    return parsed;
  } catch (err) {
    throw new BlobReadFailedError(err instanceof Error ? err.message : "blob_body_failed");
  }
}

async function writeOrderDraftJsonToBlob(
  sessionId: string,
  doc: unknown,
  blob: OrderDraftBlobConfig,
): Promise<void> {
  const lease = draftLeaseStorage.getStore();
  const etag = lease?.blobSeen ? normalizeBlobEtag(lease.blobEtag) : null;
  const written = await putBlobBodyIfMatch({
    pathname: orderDraftBlobPathname(blob.prefix, sessionId),
    body: JSON.stringify(doc),
    token: blob.token,
    etag,
    seen: Boolean(lease?.blobSeen),
  });
  /** Nākamais raksts šajā nomas ciklā lieto `put()` ETag, ne veco `get()` vērtību. */
  if (written.etag) noteBlobLease(written.etag);
}

async function writeOrderDraftFileConditional(fp: string, body: string): Promise<void> {
  const lease = draftLeaseStorage.getStore();
  const conditional = Boolean(lease?.fsSeen);
  const expected = conditional ? lease?.fsEtag ?? null : null;
  if (conditional) {
    let current: string | null = null;
    try {
      current = hashDraftBody(await fs.readFile(fp, "utf8"));
    } catch {
      current = null;
    }
    if (current !== expected) throw new ConditionalWriteConflict();
  }
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, body, "utf8");
  if (conditional) {
    let again: string | null = null;
    try {
      again = hashDraftBody(await fs.readFile(fp, "utf8"));
    } catch {
      again = null;
    }
    if (again !== expected) {
      await fs.unlink(tmp).catch(() => undefined);
      throw new ConditionalWriteConflict();
    }
  }
  await fs.rename(tmp, fp);
}

async function commitOrderDraftDocument(
  sessionId: string,
  doc: unknown,
  revision?: "patch" | "invoice",
): Promise<{ fsOk: boolean; blobOk: boolean; dir: string | null }> {
  const dir = resolveDraftDir();
  const blob = resolveOrderDraftBlob();
  let fsOk = false;
  let blobOk = false;
  const skipEphemeralFs = Boolean(process.env.VERCEL === "1" && blob && dir && isEphemeralDraftDir(dir));

  if (blob) {
    try {
      await writeOrderDraftJsonToBlob(sessionId, doc, blob);
      blobOk = true;
    } catch (err) {
      if (isConditionalWriteConflict(err)) throw err;
      console.error("[workspace:persist_failed]", {
        sessionId,
        error: "blob_write_failed",
        detail: err instanceof Error ? err.message : String(err),
      });
      blobOk = false;
    }
  }

  if (dir && !skipEphemeralFs) {
    try {
      await fs.mkdir(dir, { recursive: true });
      const fp = draftFilePath(dir, sessionId);
      await writeOrderDraftFileConditional(fp, JSON.stringify(doc));
      if (revision) await writeOrderDraftRevision(dir, sessionId, doc, revision);
      fsOk = true;
    } catch (err) {
      if (isConditionalWriteConflict(err) && !blobOk) throw err;
      if (!blobOk) throw err;
      fsOk = false;
    }
  }

  if (fsOk || blobOk) await markManualOrderStartedAfterWrite(sessionId, doc);
  return { fsOk, blobOk, dir };
}

/** Pirmā ievade «+» pasūtījumā: no šī brīža tas ir sarakstos. Kļūda saglabāšanu neaptur. */
async function markManualOrderStartedAfterWrite(sessionId: string, doc: unknown): Promise<void> {
  if (!sessionId.startsWith("manual_order_")) return;
  try {
    if (!orderDraftHasInput(doc as Partial<OrderDraftState>)) return;
    const { markManualOrderStarted } = await import("@/lib/admin-manual-orders");
    await markManualOrderStarted(sessionId);
  } catch (err) {
    console.warn("[manual-orders] start mark failed", err instanceof Error ? err.message : err);
  }
}

/** Pasūtījuma JSON glabāšanas sakne (`.data/admin-order-drafts` vai `ADMIN_ORDER_DRAFT_DIR`). */
export function getOrderDraftStorageDir(): string | null {
  return resolveDraftDir();
}

export function isOrderDraftStoreEnabled(): boolean {
  return resolveDraftDir() !== null || resolveOrderDraftBlob() !== null;
}

/** Stripe `cs_*` vai demo `demo_order_*` u.tml. — tikai drošs failsistēmas nosaukums. */
export function isSafeOrderDraftSessionId(id: string): boolean {
  if (!id || id.length > 200) return false;
  return /^[a-zA-Z0-9_]+$/.test(id);
}

function draftFilePath(dir: string, sessionId: string): string {
  return path.join(dir, `${sessionId}.json`);
}

function revisionSessionDirPath(dir: string, sessionId: string): string {
  return path.join(dir, DRAFT_REVISIONS_DIRNAME, sessionId);
}

function makeRevisionId(now = new Date()): string {
  const iso = now.toISOString().replace(/[:.]/g, "-");
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${iso}_${rnd}`;
}

function normalizeLoadedDraft(raw: unknown, sessionId: string): OrderDraftState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const orderEdits: OrderDraftOrderEdits = {};
  if (o.orderEdits && typeof o.orderEdits === "object") {
    const e = o.orderEdits as Record<string, unknown>;
    if (typeof e.vin === "string") orderEdits.vin = e.vin;
    if (typeof e.licensePlate === "string") orderEdits.licensePlate = e.licensePlate;
    if (typeof e.listingUrl === "string") orderEdits.listingUrl = e.listingUrl;
    if (typeof e.customerName === "string") orderEdits.customerName = e.customerName;
    if (typeof e.customerEmail === "string") orderEdits.customerEmail = e.customerEmail;
    if (typeof e.customerPhone === "string") orderEdits.customerPhone = e.customerPhone;
    if (typeof e.contactMethod === "string") orderEdits.contactMethod = e.contactMethod;
    if (typeof e.notes === "string") orderEdits.notes = e.notes;
    if (typeof e.internalComment === "string") orderEdits.internalComment = e.internalComment;
    if (typeof e.mileageComment === "string") orderEdits.mileageComment = e.mileageComment;
    if (typeof e.sourcesComparisonComment === "string") {
      orderEdits.sourcesComparisonComment = e.sourcesComparisonComment;
    }
    if (typeof e.clientLangOverride === "string") orderEdits.clientLangOverride = e.clientLangOverride;
    const adminNote = parseOrderAdminNote(e.adminNote);
    if (adminNote) orderEdits.adminNote = adminNote;
    const invoiceBuyer = parseInvoiceBuyerOverride(e.invoiceBuyer);
    if (invoiceBuyer) orderEdits.invoiceBuyer = invoiceBuyer;
  }
  let workspace: OrderDraftWorkspaceBody | null = null;
  if (o.workspace && typeof o.workspace === "object") {
    const w = o.workspace as Record<string, unknown>;
    let json: string | null = null;
    try {
      json = JSON.stringify({
        sourceBlocks: w.sourceBlocks,
        iriss: typeof w.iriss === "string" ? w.iriss : "",
        apskatesPlāns: typeof w.apskatesPlāns === "string" ? w.apskatesPlāns : "",
        tehniskoRiskuAnalize: typeof w.tehniskoRiskuAnalize === "string" ? w.tehniskoRiskuAnalize : "",
        cenasAtbilstiba: typeof w.cenasAtbilstiba === "string" ? w.cenasAtbilstiba : "",
        previewConfirmed: Boolean(w.previewConfirmed),
        pdfVisibility: w.pdfVisibility ? mergePdfVisibility(w.pdfVisibility) : undefined,
        pdfBannerInclude: w.pdfBannerInclude ? mergeProvinBannerPdfInclude(w.pdfBannerInclude) : undefined,
        manualBanners: w.manualBanners ? mergeProvinManualBanners(w.manualBanners) : undefined,
        vehicleAiExtraction: w.vehicleAiExtraction,
        vehicleAiExtractionMeta: w.vehicleAiExtractionMeta,
        incidentPhotoGroups: w.incidentPhotoGroups,
        incidentPhotos: w.incidentPhotos,
        technicalRiskMap: w.technicalRiskMap,
        odometerAnomalyOverrides: w.odometerAnomalyOverrides,
        contradictionFeedback: w.contradictionFeedback,
        dealerMajorWorkOverrides: w.dealerMajorWorkOverrides,
        dealerSignals: w.dealerSignals,
      });
    } catch {
      json = null;
    }
    const h = json ? hydrateWorkspaceFromStorage(json) : null;
    if (h) {
      workspace = {
        sourceBlocks: h.sourceBlocks,
        iriss: h.iriss,
        apskatesPlāns: h.apskatesPlāns,
    tehniskoRiskuAnalize: h.tehniskoRiskuAnalize,
        cenasAtbilstiba: h.cenasAtbilstiba,
        previewConfirmed: h.previewConfirmed,
        pdfVisibility: h.pdfVisibility,
        pdfBannerInclude: h.pdfBannerInclude,
        manualBanners: h.manualBanners,
        vehicleAiExtraction: h.vehicleAiExtraction,
        vehicleAiExtractionMeta: h.vehicleAiExtractionMeta,
        incidentPhotoGroups: h.incidentPhotoGroups,
        incidentPhotos: h.incidentPhotos,
        ...technicalRiskMapSnapshotField(h.technicalRiskMap),
        ...odometerAnomalyOverridesSnapshotField(h.odometerAnomalyOverrides),
        ...contradictionFeedbackSnapshotField(h.contradictionFeedback),
        ...dealerMajorWorkOverridesSnapshotField(h.dealerMajorWorkOverrides),
        ...dealerSignalsSnapshotField(h.dealerSignals),
      };
    }
  }
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : new Date(0).toISOString();
  const workspaceSavedAt = typeof o.workspaceSavedAt === "string" ? o.workspaceSavedAt : undefined;
  const workspaceRevision = typeof o.workspaceRevision === "number" && Number.isFinite(o.workspaceRevision) ? o.workspaceRevision : undefined;
  const workspaceChecksum = typeof o.workspaceChecksum === "string" ? o.workspaceChecksum : undefined;
  if (typeof o.sessionId === "string" && o.sessionId !== sessionId) return null;
  const invoicePdfUrl = typeof o.invoicePdfUrl === "string" ? o.invoicePdfUrl : undefined;
  const invoicePdfGeneratedAt =
    typeof o.invoicePdfGeneratedAt === "string" ? o.invoicePdfGeneratedAt : undefined;
  const invoiceNumber = typeof o.invoiceNumber === "string" ? o.invoiceNumber : undefined;
  const auditCompletedAt =
    typeof o.auditCompletedAt === "string" && o.auditCompletedAt.trim()
      ? o.auditCompletedAt.trim()
      : o.auditCompletedAt === null
        ? null
        : undefined;
  const clientReportReadyAt =
    typeof o.clientReportReadyAt === "string" && o.clientReportReadyAt.trim()
      ? o.clientReportReadyAt.trim()
      : undefined;
  const clientReportFilename =
    typeof o.clientReportFilename === "string" && o.clientReportFilename.trim()
      ? o.clientReportFilename.trim()
      : undefined;
  const autoIngest = parseAutoIngestStatus(o.autoIngest);
  const vinScan = parseOrderVinScanRecord(o.vinScan);
  const vinPlateResolution = parseOrderVinPlateResolution(o.vinPlateResolution);
  return {
    orderEdits,
    workspace,
    updatedAt,
    workspaceSavedAt,
    workspaceRevision,
    workspaceChecksum,
    invoicePdfUrl,
    invoicePdfGeneratedAt,
    invoiceNumber,
    ...(auditCompletedAt !== undefined ? { auditCompletedAt } : {}),
    ...(clientReportReadyAt ? { clientReportReadyAt } : {}),
    ...(clientReportFilename ? { clientReportFilename } : {}),
    ...(autoIngest ? { autoIngest } : {}),
    ...(vinScan ? { vinScan } : {}),
    ...(vinPlateResolution ? { vinPlateResolution } : {}),
  };
}

function extraDraftPersistFields(prev: OrderDraftState | null | undefined) {
  return {
    ...(prev?.invoiceNumber != null ? { invoiceNumber: prev.invoiceNumber } : {}),
    ...(prev?.invoicePdfUrl != null ? { invoicePdfUrl: prev.invoicePdfUrl } : {}),
    ...(prev?.invoicePdfGeneratedAt != null ? { invoicePdfGeneratedAt: prev.invoicePdfGeneratedAt } : {}),
    ...(prev?.auditCompletedAt !== undefined ? { auditCompletedAt: prev.auditCompletedAt } : {}),
    ...(prev?.clientReportReadyAt != null ? { clientReportReadyAt: prev.clientReportReadyAt } : {}),
    ...(prev?.clientReportFilename != null ? { clientReportFilename: prev.clientReportFilename } : {}),
    ...(prev?.autoIngest ? { autoIngest: prev.autoIngest } : {}),
    ...(prev?.vinScan ? { vinScan: prev.vinScan } : {}),
    ...(prev?.vinPlateResolution ? { vinPlateResolution: prev.vinPlateResolution } : {}),
  };
}

function isEphemeralDraftDir(dir: string): boolean {
  const normalized = path.resolve(dir);
  const tmp = path.resolve(os.tmpdir());
  return normalized === tmp || normalized.startsWith(`${tmp}${path.sep}`);
}

/** Vai saglabāšana ir ilgtermiņa (Blob vai projekta FS), nevis Vercel /tmp. */
export function isOrderDraftStorageDurable(): boolean {
  if (resolveOrderDraftBlob()) return true;
  const dir = resolveDraftDir();
  if (!dir) return false;
  if (process.env.VERCEL === "1" && isEphemeralDraftDir(dir)) return false;
  return true;
}

export type OrderDraftWriteMeta = {
  storageBackend: "blob" | "filesystem" | "blob+filesystem" | "none";
  durable: boolean;
};

export type OrderDraftPatchOptions = {
  /** Klienta zināmais revision pirms PATCH — noraida stale write. */
  expectedWorkspaceRevision?: number;
  saveGeneration?: number;
  /** Atļauj regresīvu overwrite (tikai admin restore). */
  force?: boolean;
  /**
   * 02.12: `orderEdits` lauku vērtības, no kurām klients sāka (trīspusēji pa laukiem) - lauks, ko klients nav
   * mainījis, bet serverī pa to laiku mainīts (fona AI darbs), paliek servera vērtībā.
   */
  orderEditsBase?: unknown;
  /** 02.12: fona darbs raksta `orderEdits` tikai, ja kopš nolasīšanas nekas nav mainīts (citādi `stale_order_edits`). */
  expectedOrderEditsEtag?: string;
  /** 03.12: vienmēr raksta Blob revīziju pirms šī PATCH (servera bloka atjaunošana - jāvar atsaukt). */
  forceRevision?: boolean;
  /** API `null` = notīri šos avotu bloku laukus (sk. admin-order-draft-null-clear). */
  clearBlockFields?: NullClears;
};

export type OrderDraftPatchSuccess = {
  ok: true;
  updatedAt: string;
  storageBackend: OrderDraftWriteMeta["storageBackend"];
  durable: boolean;
  workspaceRevision: number;
  workspaceChecksum: string | null;
  writeLatencyMs: number;
  verifyLatencyMs: number;
  /** 02.12: apvienotie `orderEdits` pēc ieraksta + etag (klients pieņem servera laukus, ko pats nav mainījis). */
  orderEdits?: OrderDraftOrderEdits;
  orderEditsEtag?: string;
};

export type OrderDraftPatchFailure = {
  ok: false;
  error: string;
  currentRevision?: number;
};

export function describeOrderDraftWriteResult(fsOk: boolean, blobOk: boolean, dir: string | null): OrderDraftWriteMeta {
  const backend =
    fsOk && blobOk ? "blob+filesystem"
    : blobOk ? "blob"
    : fsOk ? "filesystem"
    : "none";
  const durable = blobOk || (fsOk && dir != null && !isEphemeralDraftDir(dir));
  return { storageBackend: backend, durable };
}

async function readOrderDraftFromFilesystem(
  sessionId: string,
  dir: string,
): Promise<OrderDraftState | null> {
  let raw: string;
  try {
    raw = await fs.readFile(draftFilePath(dir, sessionId), "utf8");
  } catch {
    noteFsLease(null);
    return null;
  }
  noteFsLease(hashDraftBody(raw));
  try {
    const p = JSON.parse(raw) as unknown;
    return normalizeLoadedDraft(p, sessionId);
  } catch {
    return null;
  }
}

async function readOrderDraftFromBlobStore(
  sessionId: string,
  blob: OrderDraftBlobConfig,
): Promise<OrderDraftState | null> {
  const parsed = await readOrderDraftJsonFromBlob(sessionId, blob);
  if (!parsed) return null;
  const draft = normalizeLoadedDraft(parsed, sessionId);
  /** Fails IR, bet nav derīgs šim pasūtījumam: tā ir kļūda, ne «melnraksta nav» (citādi nākamais raksts to pārrakstītu). */
  if (!draft) throw new BlobReadFailedError("draft_not_normalizable");
  return draft;
}

/** Izvēlas jaunāko starp diviem draft avotiem pēc `updatedAt`. */
function pickNewerOrderDraft(
  a: OrderDraftState | null,
  b: OrderDraftState | null,
): OrderDraftState | null {
  if (!a) return b;
  if (!b) return a;
  const aTs = Date.parse(a.updatedAt);
  const bTs = Date.parse(b.updatedAt);
  const aOk = Number.isFinite(aTs) ? aTs : 0;
  const bOk = Number.isFinite(bTs) ? bTs : 0;
  return bOk >= aOk ? b : a;
}

export async function readOrderDraftUncached(sessionId: string): Promise<OrderDraftState | null> {
  if (!isSafeOrderDraftSessionId(sessionId)) return null;
  const dir = resolveDraftDir();
  const blob = resolveOrderDraftBlob();
  if (!dir && !blob) return null;

  const fromBlob = blob ? await readOrderDraftFromBlobStore(sessionId, blob) : null;
  const fromFs = dir ? await readOrderDraftFromFilesystem(sessionId, dir) : null;

  /** Vercel /tmp nav uzticams — Blob ir canonical, ja konfigurēts. */
  if (blob && dir && isEphemeralDraftDir(dir)) {
    return fromBlob ?? fromFs;
  }
  return pickNewerOrderDraft(fromFs, fromBlob);
}

/**
 * Svaigs melnraksts (noklusējums): viena pasūtījuma skats, «lasa-maina-raksta», PDF, sūtīšana.
 * 25.12: bez TTL keša - citas Vercel instances ieraksts uzreiz redzams. Vienlaicīgie lasījumi
 * tajā pašā instancē dala vienu krātuves pieprasījumu.
 */
export async function readOrderDraft(sessionId: string): Promise<OrderDraftState | null> {
  return readOrderDraftShared(sessionId, () => readOrderDraftUncached(sessionId));
}

/**
 * Tikai sarakstiem/kopsavilkumiem/statistikai (daudzu pasūtījumu pārlase): līdz 60 s vecs melnraksts pieļaujams.
 * Neizmantot ceļos, kas pēc tam raksta, ģenerē PDF vai sūta klientam.
 */
export async function readOrderDraftForList(sessionId: string): Promise<OrderDraftState | null> {
  return readOrderDraftCached(sessionId, () => readOrderDraftUncached(sessionId));
}

export type { OrderDraftRevisionMeta } from "@/lib/admin-order-draft-types";

function parseDraftRevisionMeta(raw: unknown): OrderDraftRevisionMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const revisionId = typeof o.revisionId === "string" ? o.revisionId : "";
  const updatedAt = typeof o.updatedAt === "string" ? o.updatedAt : "";
  const savedAt = typeof o.savedAt === "string" ? o.savedAt : "";
  const reason = typeof o.reason === "string" ? o.reason : "";
  if (!revisionId || !updatedAt || !savedAt || !reason) return null;
  return { revisionId, updatedAt, savedAt, reason };
}

async function writeOrderDraftRevision(
  dir: string,
  sessionId: string,
  doc: unknown,
  reason: string,
): Promise<void> {
  const revId = makeRevisionId();
  const revDir = revisionSessionDirPath(dir, sessionId);
  await fs.mkdir(revDir, { recursive: true });
  const fp = path.join(revDir, `${revId}.json`);
  await fs.writeFile(
    fp,
    JSON.stringify({
      revisionId: revId,
      savedAt: new Date().toISOString(),
      reason,
      doc,
    }),
    "utf8",
  );

  const files = await fs.readdir(revDir).catch(() => []);
  const jsonFiles = files.filter((f) => f.endsWith(".json")).sort();
  if (jsonFiles.length <= MAX_DRAFT_REVISIONS_PER_SESSION) return;
  const toDelete = jsonFiles.slice(0, jsonFiles.length - MAX_DRAFT_REVISIONS_PER_SESSION);
  await Promise.all(toDelete.map((f) => fs.rm(path.join(revDir, f), { force: true })));
}

export async function listOrderDraftRevisions(
  sessionId: string,
  limit = 20,
): Promise<OrderDraftRevisionMeta[]> {
  if (!isSafeOrderDraftSessionId(sessionId)) return [];
  const out: OrderDraftRevisionMeta[] = [];
  const blob = resolveOrderDraftBlob();
  if (blob) {
    try {
      for (const r of await listBlobRevisions(blob, sessionId, limit)) {
        out.push({ revisionId: r.revisionId, updatedAt: r.updatedAt, savedAt: r.savedAt, reason: r.reason });
      }
    } catch (err) {
      console.warn("[workspace:revision_list_failed]", {
        sessionId,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }
  const dir = resolveDraftDir();
  /** Vercel `/tmp` revīzijas nav uzticamas - rāda tikai Blob. */
  if (dir && !(process.env.VERCEL === "1" && isEphemeralDraftDir(dir))) {
    const revDir = revisionSessionDirPath(dir, sessionId);
    const files = await fs.readdir(revDir).catch(() => []);
    const jsonFiles = files.filter((f) => f.endsWith(".json")).sort().reverse().slice(0, Math.max(1, limit));
    for (const f of jsonFiles) {
      const full = path.join(revDir, f);
      try {
        const raw = await fs.readFile(full, "utf8");
        const parsed = JSON.parse(raw) as unknown;
        const meta = parseDraftRevisionMeta(parsed);
        if (!meta) continue;
        out.push(meta);
      } catch {
        /* ignore bad revision file */
      }
    }
  }
  out.sort((a, b) => (Date.parse(b.savedAt) || 0) - (Date.parse(a.savedAt) || 0));
  return out.slice(0, Math.max(1, limit));
}

export async function restoreOrderDraftRevision(
  sessionId: string,
  revisionId: string,
): Promise<{ ok: true; updatedAt: string; workspaceRevision: number } | { ok: false; error: string }> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };
  return withDraftWriteLockOrError(sessionId, () => restoreOrderDraftRevisionUnlocked(sessionId, revisionId));
}

async function restoreOrderDraftRevisionUnlocked(
  sessionId: string,
  revisionId: string,
): Promise<{ ok: true; updatedAt: string; workspaceRevision: number } | { ok: false; error: string }> {
  const dir = resolveDraftDir();
  const blob = resolveOrderDraftBlob();
  if (!dir && !blob) return { ok: false, error: "store_disabled" };
  if (!/^[a-zA-Z0-9_.-]+$/.test(revisionId) || revisionId.length > 120) {
    return { ok: false, error: "invalid_revision" };
  }
  let doc: unknown = null;
  if (blob && isBlobRevisionId(revisionId)) {
    doc = await readBlobRevisionDoc(blob, sessionId, revisionId);
  }
  if (doc == null && dir) {
    const revFp = path.join(revisionSessionDirPath(dir, sessionId), `${revisionId}.json`);
    try {
      const parsed = JSON.parse(await fs.readFile(revFp, "utf8")) as unknown;
      doc = parsed && typeof parsed === "object" ? ((parsed as { doc?: unknown }).doc ?? null) : null;
    } catch {
      doc = null;
    }
  }
  if (doc == null) return { ok: false, error: "revision_not_found" };
  const normalized = normalizeLoadedDraft(doc, sessionId);
  if (!normalized) return { ok: false, error: "invalid_revision" };
  const current = await readOrderDraftUncached(sessionId);
  const workspaceRevision = nextWorkspaceRevisionAfterRestore(current?.workspaceRevision);
  const updatedAt = new Date().toISOString();
  const workspaceChecksum =
    normalized.workspace != null ? stableWorkspaceChecksum(normalized.workspace) : null;
  /**
   * 25.12: atiestatīts melnraksts (`orderEdits` pilnīgi tukšs, bet revīzijā aizpildīts) - trūkstošos komentārus,
   * rēķina numuru u.c. ņem no revīzijas. Citādi pašreizējais dokuments uzvar kā līdz šim.
   */
  const wasReset =
    current != null &&
    Object.keys(current.orderEdits).length === 0 &&
    Object.keys(normalized.orderEdits).length > 0;
  const nextDoc = {
    sessionId,
    updatedAt,
    workspaceSavedAt: updatedAt,
    workspaceRevision,
    workspaceChecksum,
    /** VIN, numurs, klienta kontakti - no pašreizējā dokumenta; atjauno tikai darba zonu. */
    orderEdits: wasReset ? normalized.orderEdits : (current?.orderEdits ?? normalized.orderEdits),
    workspace: normalized.workspace,
    /** Rēķins / statusi / VIN SCAN - no pašreizējā (jaunākā) dokumenta, nevis vecās revīzijas. */
    ...(wasReset ? extraDraftPersistFields(normalized) : {}),
    ...extraDraftPersistFields(current ?? normalized),
  };
  try {
    // Atjaunošanu var atsaukt: pašreizējā versija vispirms kļūst par revīziju.
    if (blob && current) {
      await writeBlobRevision(blob, sessionId, { sessionId, ...current }, {
        revision: current.workspaceRevision ?? 0,
        reason: "restore",
      });
    }
    const committed = await commitOrderDraftDocument(sessionId, nextDoc, "patch");
    if (!committed.fsOk && !committed.blobOk) return { ok: false, error: "write_failed:fs_and_blob" };
    invalidateOrderDraftCache(sessionId);
    console.info("[workspace:revision_restored]", { sessionId, revisionId, workspaceRevision });
    return { ok: true, updatedAt, workspaceRevision };
  } catch (e) {
    if (isConditionalWriteConflict(e)) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `write_failed:${msg}` };
  }
}

function withDraftWriteLockOrError<T extends { ok: boolean; error?: string }>(
  sessionId: string,
  fn: () => Promise<T>,
): Promise<T | OrderDraftPatchFailure> {
  return withDraftWriteLock(sessionId, fn).catch((err: unknown) => {
    if (isConditionalWriteConflict(err)) {
      console.error("[workspace:persist_failed]", {
        sessionId,
        error: "conditional_write_conflict",
      });
      return { ok: false as const, error: "conditional_write_conflict" };
    }
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[workspace:persist_failed]", { sessionId, error: `patch_failed:${msg}` });
    return { ok: false as const, error: `patch_failed:${msg}` };
  });
}

export async function patchOrderDraft(
  sessionId: string,
  patch: { orderEdits?: OrderDraftOrderEdits; workspace?: OrderDraftWorkspaceBody | null },
  options: OrderDraftPatchOptions = {},
): Promise<OrderDraftPatchSuccess | OrderDraftPatchFailure> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };
  const res = await withDraftWriteLockOrError(sessionId, () => patchOrderDraftUnlocked(sessionId, patch, options));
  if (res.ok && patch.workspace) scheduleOrderPhotoDropboxAfterSave(sessionId, patch.workspace);
  return res;
}

/**
 * Jaunās galeriju bildes -> pasūtījuma Dropbox mape (fonā, Nils 27.11). Dinamisks imports - bez cikla
 * (order-photo-dropbox lasa melnrakstu). Testos un bez Dropbox - nekas.
 */
function scheduleOrderPhotoDropboxAfterSave(sessionId: string, workspace: OrderDraftWorkspaceBody): void {
  if (process.env.VITEST || !(process.env.DROPBOX_ACCESS_TOKEN || process.env.DROPBOX_REFRESH_TOKEN)) return;
  void import("@/lib/order-photo-dropbox")
    .then((m) => m.scheduleOrderPhotoDropboxSync(sessionId, workspace as Parameters<typeof m.scheduleOrderPhotoDropboxSync>[1]))
    .catch(() => undefined);
}

async function patchOrderDraftUnlocked(
  sessionId: string,
  patch: { orderEdits?: OrderDraftOrderEdits; workspace?: OrderDraftWorkspaceBody | null },
  options: OrderDraftPatchOptions = {},
): Promise<OrderDraftPatchSuccess | OrderDraftPatchFailure> {
  try {
  const writeStarted = Date.now();
  const dir = resolveDraftDir();
  const blobCfg = resolveOrderDraftBlob();
  if (!dir && !blobCfg) return { ok: false, error: "store_disabled" };
  if (process.env.VERCEL === "1" && !blobCfg) {
    return { ok: false, error: "store_not_durable" };
  }

  const orderMeta = await getStripeCheckoutSessionMeta(sessionId, () => getCheckoutSessionDetail(sessionId));
  if (!orderMeta) return { ok: false, error: "not_found" };
  if (orderMeta.checkoutLine === "provin_select") {
    return { ok: false, error: "consultation_session" };
  }

  let workspacePatch: OrderDraftWorkspaceBody | null | undefined = patch.workspace;
  if (workspacePatch !== undefined && workspacePatch !== null) {
    const incomingWipes = parseSourceBlockWipes(workspacePatch.sourceBlockWipes);
    const json = JSON.stringify({
      sourceBlocks: deepSanitizeDraftStrings(workspacePatch.sourceBlocks),
      iriss: sanitizeDraftTextForStorage(workspacePatch.iriss),
      apskatesPlāns: sanitizeDraftTextForStorage(workspacePatch.apskatesPlāns),
      tehniskoRiskuAnalize: sanitizeDraftTextForStorage(workspacePatch.tehniskoRiskuAnalize),
      cenasAtbilstiba: sanitizeDraftTextForStorage(workspacePatch.cenasAtbilstiba),
      previewConfirmed: workspacePatch.previewConfirmed,
      pdfVisibility: workspacePatch.pdfVisibility,
      pdfBannerInclude: workspacePatch.pdfBannerInclude,
      manualBanners: workspacePatch.manualBanners,
      vehicleAiExtraction: workspacePatch.vehicleAiExtraction,
      vehicleAiExtractionMeta: workspacePatch.vehicleAiExtractionMeta,
      incidentPhotoGroups: workspacePatch.incidentPhotoGroups,
      incidentPhotos: workspacePatch.incidentPhotos,
      ...sourceBlockWipesSnapshotField(incomingWipes),
      ...deletedPhotoIdsSnapshotField(workspacePatch.deletedPhotoIds),
      ...clearedFieldsSnapshotField(workspacePatch.clearedFields),
      ...technicalRiskMapSnapshotField(workspacePatch.technicalRiskMap),
      ...odometerAnomalyOverridesSnapshotField(workspacePatch.odometerAnomalyOverrides),
      ...contradictionFeedbackSnapshotField(workspacePatch.contradictionFeedback),
      ...dealerMajorWorkOverridesSnapshotField(workspacePatch.dealerMajorWorkOverrides),
      ...dealerSignalsSnapshotField(workspacePatch.dealerSignals),
    });
    const h = hydrateWorkspaceFromStorage(json);
    if (!h) return { ok: false, error: "invalid_workspace" };
    workspacePatch = {
      sourceBlocks: h.sourceBlocks,
      iriss: h.iriss,
      apskatesPlāns: h.apskatesPlāns,
    tehniskoRiskuAnalize: h.tehniskoRiskuAnalize,
      cenasAtbilstiba: h.cenasAtbilstiba,
      previewConfirmed: h.previewConfirmed,
      // Neatsūtīti PDF iestatījumi paliek `undefined` -> apvienošana patur saglabātos.
      pdfVisibility: workspacePatch.pdfVisibility === undefined ? undefined : h.pdfVisibility,
      pdfBannerInclude: workspacePatch.pdfBannerInclude === undefined ? undefined : h.pdfBannerInclude,
      manualBanners: workspacePatch.manualBanners === undefined ? undefined : h.manualBanners,
      vehicleAiExtraction: h.vehicleAiExtraction,
      vehicleAiExtractionMeta: h.vehicleAiExtractionMeta,
      incidentPhotoGroups: h.incidentPhotoGroups,
      incidentPhotos: h.incidentPhotos,
      ...sourceBlockWipesSnapshotField(h.sourceBlockWipes ?? incomingWipes),
      ...deletedPhotoIdsSnapshotField(h.deletedPhotoIds),
      ...clearedFieldsSnapshotField(h.clearedFields),
      ...technicalRiskMapSnapshotField(h.technicalRiskMap),
      ...odometerAnomalyOverridesSnapshotField(h.odometerAnomalyOverrides),
      ...contradictionFeedbackSnapshotField(h.contradictionFeedback),
      ...dealerMajorWorkOverridesSnapshotField(h.dealerMajorWorkOverrides),
      ...dealerSignalsSnapshotField(h.dealerSignals),
    };
  }

  const prev = await readOrderDraftUncached(sessionId);
  const prevRev = prev?.workspaceRevision ?? 0;

  /**
   * 25.12: klients zina saglabātu revīziju (piem. 78), bet serveris nolasīja «nav» vai tukšu - agrāk šis raksts
   * izveidoja jaunu melnrakstu ar revīziju 1 un pazaudēja `orderEdits`, rēķina numuru un VIN SCAN.
   * `write_failed` = 503: teksts paliek pārlūkā, un klients mēģina vēlreiz ar svaigu lasījumu.
   */
  if (patch.workspace !== undefined && (options.expectedWorkspaceRevision ?? 0) > 0 && prevRev === 0) {
    console.error("[workspace:overwrite_blocked]", {
      sessionId,
      reason: "server_draft_missing",
      expectedRevision: options.expectedWorkspaceRevision,
      currentRevision: prevRev,
      saveGeneration: options.saveGeneration,
    });
    return { ok: false, error: "write_failed:server_draft_missing", currentRevision: prevRev };
  }

  if (
    patch.workspace !== undefined &&
    options.expectedWorkspaceRevision != null &&
    prevRev > 0
  ) {
    if (options.expectedWorkspaceRevision !== prevRev) {
      console.warn("[workspace:overwrite_blocked]", {
        sessionId,
        reason: "stale_revision",
        expectedRevision: options.expectedWorkspaceRevision,
        currentRevision: prevRev,
        saveGeneration: options.saveGeneration,
      });
      return { ok: false, error: "stale_revision", currentRevision: prevRev };
    }
  }

  const prevEdits = prev?.orderEdits ?? {};

  if (patch.orderEdits !== undefined && options.expectedOrderEditsEtag != null) {
    if (orderEditsEtag(prevEdits) !== options.expectedOrderEditsEtag) {
      return { ok: false, error: "stale_order_edits", currentRevision: prevRev };
    }
  }
  /** 02.12: lauki, ko klients nav mainījis pret savu bāzi, bet serverī pa to laiku mainīti - paliek servera. */
  let orderEditsPatch = patch.orderEdits;
  if (orderEditsPatch !== undefined && options.orderEditsBase != null) {
    const filtered = filterOrderEditsPatchByBase(prevEdits, orderEditsPatch, options.orderEditsBase);
    if (filtered.kept.length > 0) {
      console.info("[order-edits:kept_server_fields]", { sessionId, fields: filtered.kept });
    }
    orderEditsPatch = filtered.patch;
  }

  /**
   * Klienta `orderEdits` autosaglabāšanā bieži ir tikai daļa lauku (vai `{}` pirms hidratācijas).
   * Agrāk serveris aizvietoja visu `orderEdits` ar tikai PATCH laukiem → pārējie lauki un darba zona
   * pazuda no JSON. Tagad: merge uz iepriekšējo melnrakstu.
   */
  const sanitizedPatch: OrderDraftOrderEdits = {};
  if (orderEditsPatch !== undefined) {
    if (typeof orderEditsPatch.vin === "string") {
      sanitizedPatch.vin = sanitizeDraftTextForStorage(orderEditsPatch.vin, 64);
    }
    if (typeof orderEditsPatch.licensePlate === "string") {
      sanitizedPatch.licensePlate = sanitizeDraftTextForStorage(
        normalizePlateNumber(orderEditsPatch.licensePlate),
        12,
      );
    }
    if (typeof orderEditsPatch.listingUrl === "string") {
      sanitizedPatch.listingUrl = sanitizeDraftTextForStorage(orderEditsPatch.listingUrl, 8000);
    }
    if (typeof orderEditsPatch.customerName === "string") {
      sanitizedPatch.customerName = sanitizeDraftTextForStorage(orderEditsPatch.customerName, 200);
    }
    if (typeof orderEditsPatch.customerEmail === "string") {
      sanitizedPatch.customerEmail = sanitizeDraftTextForStorage(orderEditsPatch.customerEmail, 320);
    }
    if (typeof orderEditsPatch.customerPhone === "string") {
      sanitizedPatch.customerPhone = sanitizeDraftTextForStorage(orderEditsPatch.customerPhone, 64);
    }
    if (typeof orderEditsPatch.contactMethod === "string") {
      sanitizedPatch.contactMethod = sanitizeDraftTextForStorage(orderEditsPatch.contactMethod, 120);
    }
    if (typeof orderEditsPatch.notes === "string") {
      sanitizedPatch.notes = sanitizeDraftTextForStorage(orderEditsPatch.notes);
    }
    if (typeof orderEditsPatch.internalComment === "string") {
      sanitizedPatch.internalComment = sanitizeDraftTextForStorage(orderEditsPatch.internalComment);
    }
    if (typeof orderEditsPatch.mileageComment === "string") {
      sanitizedPatch.mileageComment = sanitizeDraftTextForStorage(orderEditsPatch.mileageComment);
    }
    if (typeof orderEditsPatch.sourcesComparisonComment === "string") {
      sanitizedPatch.sourcesComparisonComment = sanitizeDraftTextForStorage(
        orderEditsPatch.sourcesComparisonComment,
      );
    }
    if (typeof orderEditsPatch.clientLangOverride === "string") {
      const lang = orderEditsPatch.clientLangOverride.trim().toLowerCase();
      sanitizedPatch.clientLangOverride = lang === "lv" || lang === "en" || lang === "ru" || lang === "de" ? lang : "";
    }
    if (orderEditsPatch.adminNote !== undefined) {
      sanitizedPatch.adminNote = parseOrderAdminNote(orderEditsPatch.adminNote);
    }
    if (orderEditsPatch.invoiceBuyer !== undefined) {
      sanitizedPatch.invoiceBuyer = parseInvoiceBuyerOverride(orderEditsPatch.invoiceBuyer);
    }
  }
  const nextOrderEdits: OrderDraftOrderEdits =
    orderEditsPatch !== undefined ? { ...prevEdits, ...sanitizedPatch } : prevEdits;
  // Iekšējā piezīme: `null` = dzēsta (atslēgu JSON neglabā).
  if (nextOrderEdits.adminNote === null) delete nextOrderEdits.adminNote;
  if (nextOrderEdits.invoiceBuyer === null) delete nextOrderEdits.invoiceBuyer;

  let nextWorkspace =
    workspacePatch !== undefined ? workspacePatch : prev?.workspace ?? null;
  if (workspacePatch != null && workspacePatch !== undefined) {
    const coalesced = coalesceOrderDraftWorkspacePatch(
      workspacePatch,
      prev?.workspace && options.clearBlockFields
        ? { ...prev.workspace, sourceBlocks: applyNullClears(prev.workspace.sourceBlocks, options.clearBlockFields) }
        : (prev?.workspace ?? null),
      sessionId,
      { force: options.force === true },
    );
    if (coalesced.blocked) {
      console.warn("[workspace:overwrite_blocked]", {
        sessionId,
        reason: "regressive_incoming",
        changedFields: coalesced.changedFields,
      });
      return { ok: false, error: "overwrite_blocked", currentRevision: prevRev };
    }
    nextWorkspace = coalesced.workspace;
    if (coalesced.regressive) {
      console.warn("[workspace:merge_conflict]", {
        sessionId,
        changedFields: coalesced.changedFields,
      });
    }
  }
  /** 25.11: «tukšāks» saturs pirms rakstīšanas - vienmēr revīzija + `overwrite_shrink` žurnālā (bez satura). */
  let shrinkDetected = false;
  if (workspacePatch != null && prev?.workspace) {
    const prevBody = orderDraftWorkspaceToPersistBody(prev.workspace);
    const incomingShrink = detectWorkspaceShrink(prevBody, orderDraftWorkspaceToPersistBody(workspacePatch));
    const resultShrink =
      nextWorkspace != null ? detectWorkspaceShrink(prevBody, orderDraftWorkspaceToPersistBody(nextWorkspace)) : null;
    shrinkDetected = incomingShrink.shrink || Boolean(resultShrink?.shrink);
    if (shrinkDetected) {
      console.warn("[workspace:overwrite_shrink]", {
        sessionId,
        prevRevision: prevRev,
        prevFields: incomingShrink.prev.fields,
        prevBlocks: incomingShrink.prev.blocks,
        incomingFields: incomingShrink.next.fields,
        incomingBlocks: incomingShrink.next.blocks,
        resultFields: resultShrink?.next.fields ?? null,
        resultBlocks: resultShrink?.next.blocks ?? null,
        expectedRevision: options.expectedWorkspaceRevision,
        saveGeneration: options.saveGeneration,
      });
    }
  }
  if (blobCfg && prev && (workspacePatch !== undefined || patch.orderEdits !== undefined)) {
    if (shouldWriteBlobRevision(sessionId, { force: shrinkDetected || options.forceRevision === true })) {
      try {
        await writeBlobRevision(blobCfg, sessionId, { sessionId, ...prev }, {
          revision: prevRev,
          reason: shrinkDetected ? "overwrite_shrink" : "patch",
        });
      } catch (err) {
        console.error("[workspace:revision_write_failed]", {
          sessionId,
          shrink: shrinkDetected,
          detail: err instanceof Error ? err.message : String(err),
        });
        /** Shrink bez drošības kopijas nerakstām - labāk 503 un dati paliek pārlūkā. */
        if (shrinkDetected) return { ok: false, error: "write_failed:revision_backup" };
      }
    }
  }

  const updatedAt = new Date().toISOString();
  const workspaceSavedAt =
    workspacePatch !== undefined ? updatedAt : (prev?.workspaceSavedAt ?? prev?.updatedAt);
  const workspaceRevision =
    workspacePatch !== undefined && workspacePatch !== null ? prevRev + 1 : prevRev;
  const workspaceChecksum =
    nextWorkspace != null ? stableWorkspaceChecksum(nextWorkspace) : (prev?.workspaceChecksum ?? null);

  const doc = {
    sessionId,
    updatedAt,
    workspaceSavedAt,
    workspaceRevision,
    workspaceChecksum,
    orderEdits: nextOrderEdits,
    workspace: nextWorkspace,
    ...extraDraftPersistFields(prev),
  };

  const committed = await commitOrderDraftDocument(sessionId, doc, "patch");
  const fsOk = committed.fsOk;
  const blobOk = committed.blobOk;
  const writeMeta = describeOrderDraftWriteResult(fsOk, blobOk, committed.dir);

  if (!fsOk && !blobOk) {
    return { ok: false, error: "write_failed:fs_and_blob" };
  }

  /** Vercel: bez Blob rakstīšana uz /tmp nav canonical — atgriež kļūdu. */
  if (process.env.VERCEL === "1" && !writeMeta.durable) {
    console.warn("[workspace:persist_failed]", {
      sessionId,
      error: "store_not_durable",
      storageBackend: writeMeta.storageBackend,
    });
    return { ok: false, error: "store_not_durable" };
  }

  console.info("[workspace:persist_ok]", {
    sessionId,
    storageBackend: writeMeta.storageBackend,
    durable: writeMeta.durable,
    workspaceRevision,
    workspaceChecksum,
    saveGeneration: options.saveGeneration,
    writeLatencyMs: Date.now() - writeStarted,
  });

  invalidateOrderDraftCache(sessionId);

  void upsertDashboardDraftIndexEntry(
    sessionId,
    dashboardDraftEntryFromOrderEdits(
      nextOrderEdits,
      typeof doc.invoicePdfUrl === "string" ? doc.invoicePdfUrl : prev?.invoicePdfUrl ?? null,
      nextWorkspace,
      {
        invoiceNumber: typeof doc.invoiceNumber === "string" ? doc.invoiceNumber : prev?.invoiceNumber ?? null,
        clientReportReadyAt:
          typeof doc.clientReportReadyAt === "string" ? doc.clientReportReadyAt : prev?.clientReportReadyAt ?? null,
      },
    ),
  ).catch(() => {});

  void import("@/lib/admin-ai-historical-context")
    .then((m) => m.invalidateHistoricalReportsIndexCache())
    .catch(() => {});

  void import("@/lib/admin-ai-order-context")
    .then((m) => m.invalidateAiOrderContextCache())
    .catch(() => {});

  void import("@/lib/admin-ai-aggregate-knowledge")
    .then(async (m) => {
      await m.recordAuditAggregateLearningFromDraft(doc as OrderDraftState, sessionId);
      m.invalidateAuditLearningsCache();
    })
    .catch(() => {});

  if (workspacePatch !== undefined && nextWorkspace != null) {
    const expectedChecksum = workspaceChecksum ?? stableWorkspaceChecksum(nextWorkspace);
    const successPayload = {
      ok: true as const,
      updatedAt,
      storageBackend: writeMeta.storageBackend,
      durable: writeMeta.durable,
      workspaceRevision,
      workspaceChecksum: expectedChecksum,
      writeLatencyMs: Date.now() - writeStarted,
      orderEdits: nextOrderEdits,
      orderEditsEtag: orderEditsEtag(nextOrderEdits),
    };

    const runVerify = async () => {
      const verifyStarted = Date.now();
      const readBack = await readOrderDraftUncached(sessionId);
      const verify = verifyWorkspaceIntegrity(readBack?.workspace, readBack?.workspaceRevision, {
        revision: workspaceRevision,
        checksum: expectedChecksum,
        fillScore: workspaceFillScoreFromDraft(nextWorkspace),
      });
      const verifyLatencyMs = Date.now() - verifyStarted;
      if (!verify.ok) {
        console.warn("[workspace:persist_failed]", {
          sessionId,
          error: "persistence_verification_failed",
          reason: verify.reason,
          expected: verify.expected,
          actual: verify.actual,
          verifyLatencyMs,
        });
      }
      return { verify, verifyLatencyMs, readBack };
    };

    if (process.env.ADMIN_WORKSPACE_VERIFY_PERSIST === "1") {
      const { verify, verifyLatencyMs, readBack } = await runVerify();
      if (!verify.ok) {
        return { ok: false, error: "persistence_verification_failed", currentRevision: readBack?.workspaceRevision };
      }
      return {
        ...successPayload,
        workspaceRevision: verify.revision,
        workspaceChecksum: verify.checksum,
        verifyLatencyMs,
      };
    }

    void runVerify().catch((err) => {
      console.warn("[workspace:verify_read_failed]", { sessionId, detail: err instanceof Error ? err.message : String(err) });
    });
    return { ...successPayload, verifyLatencyMs: 0 };
  }

  return {
    ok: true,
    updatedAt,
    storageBackend: writeMeta.storageBackend,
    durable: writeMeta.durable,
    workspaceRevision,
    workspaceChecksum,
    writeLatencyMs: Date.now() - writeStarted,
    verifyLatencyMs: 0,
    orderEdits: nextOrderEdits,
    orderEditsEtag: orderEditsEtag(nextOrderEdits),
  };
  } catch (e) {
    if (isConditionalWriteConflict(e)) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `patch_failed:${msg}` };
  }
}

/** Saglabā rēķina laukus pasūtījuma JSON (numurs, PDF saite). */
export async function upsertOrderDraftInvoiceFields(
  sessionId: string,
  fields: Partial<{
    invoiceNumber: string;
    invoicePdfUrl: string;
    invoicePdfGeneratedAt: string;
    clientReportReadyAt: string;
    clientReportFilename: string;
  }>,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };
  return withDraftWriteLockOrError(sessionId, () => upsertOrderDraftInvoiceFieldsUnlocked(sessionId, fields));
}

/**
 * Piešķir rēķina numuru tikai tad, ja pasūtījumam tā vēl nav, un atgriež numuru, kas tiešām ir melnrakstā
 * (paralēls webhook + lejupielāde: uzvar pirmais). Kļūda tiek mesta.
 */
export async function assignOrderDraftInvoiceNumber(sessionId: string, invoiceNumber: string): Promise<string> {
  if (!isSafeOrderDraftSessionId(sessionId)) throw new Error("invoice_number_store_failed:invalid_session");
  const res = await withDraftWriteLockOrError(sessionId, async () => {
    const existing = (await readOrderDraftUncached(sessionId))?.invoiceNumber;
    if (existing) {
      invalidateOrderDraftCache(sessionId);
      return { ok: true as const, invoiceNumber: existing };
    }
    const saved = await upsertOrderDraftInvoiceFieldsUnlocked(sessionId, { invoiceNumber });
    return saved.ok ? { ok: true as const, invoiceNumber } : saved;
  });
  if (!res.ok) throw new Error(`invoice_number_store_failed:${res.error}`);
  return res.invoiceNumber;
}

async function upsertOrderDraftInvoiceFieldsUnlocked(
  sessionId: string,
  fields: Partial<{
    invoiceNumber: string;
    invoicePdfUrl: string;
    invoicePdfGeneratedAt: string;
    clientReportReadyAt: string;
    clientReportFilename: string;
  }>,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  const dir = resolveDraftDir();
  const blob = resolveOrderDraftBlob();
  if (!dir && !blob) return { ok: false, error: "store_disabled" };

  const prev = await readOrderDraftUncached(sessionId);
  /** 25.12: piešķirtu rēķina numuru nekas nepārraksta (klientam jau ir PDF ar to). */
  if (fields.invoiceNumber && prev?.invoiceNumber && prev.invoiceNumber !== fields.invoiceNumber) {
    return { ok: false, error: "invoice_number_locked" };
  }
  const updatedAt = new Date().toISOString();
  const doc = {
    sessionId,
    updatedAt,
    orderEdits: prev?.orderEdits ?? {},
    workspace: prev?.workspace ?? null,
    ...(prev?.workspaceRevision != null ? { workspaceRevision: prev.workspaceRevision } : {}),
    ...(prev?.workspaceChecksum != null ? { workspaceChecksum: prev.workspaceChecksum } : {}),
    ...extraDraftPersistFields(prev),
    ...fields,
  };

  let fsOk = false;
  let blobOk = false;
  try {
    const committed = await commitOrderDraftDocument(sessionId, doc, "invoice");
    fsOk = committed.fsOk;
    blobOk = committed.blobOk;
  } catch (e) {
    if (isConditionalWriteConflict(e)) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `write_failed:${msg}` };
  }

  if (!fsOk && !blobOk) {
    return { ok: false, error: "write_failed:no_backend" };
  }

  invalidateOrderDraftCache(sessionId);
  const invoicePdfUrl =
    typeof fields.invoicePdfUrl === "string" ? fields.invoicePdfUrl : (prev?.invoicePdfUrl ?? null);
  const invoiceNumber =
    typeof fields.invoiceNumber === "string" ? fields.invoiceNumber : (prev?.invoiceNumber ?? null);
  const clientReportReadyAt =
    typeof fields.clientReportReadyAt === "string"
      ? fields.clientReportReadyAt
      : (prev?.clientReportReadyAt ?? null);
  void upsertDashboardDraftIndexEntry(
    sessionId,
    dashboardDraftEntryFromOrderEdits(doc.orderEdits, invoicePdfUrl, doc.workspace, {
      invoiceNumber,
      clientReportReadyAt,
    }),
  ).catch(() => {});
  return { ok: true, updatedAt };
}

export async function upsertOrderDraftClientReportFields(
  sessionId: string,
  fields: { clientReportReadyAt: string; clientReportFilename: string },
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  return upsertOrderDraftInvoiceFields(sessionId, fields);
}

export async function upsertOrderDraftAutoIngest(
  sessionId: string,
  autoIngest: import("@/lib/admin-auto-ingest").AutoIngestStatus,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };
  return withDraftWriteLockOrError(sessionId, () => upsertOrderDraftAutoIngestUnlocked(sessionId, autoIngest));
}

async function upsertOrderDraftAutoIngestUnlocked(
  sessionId: string,
  autoIngest: import("@/lib/admin-auto-ingest").AutoIngestStatus,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  const parsed = parseAutoIngestStatus(autoIngest);
  if (!parsed) return { ok: false, error: "invalid_auto_ingest" };
  const dir = resolveDraftDir();
  const blob = resolveOrderDraftBlob();
  if (!dir && !blob) return { ok: false, error: "store_disabled" };

  const prev = await readOrderDraftUncached(sessionId);
  const updatedAt = new Date().toISOString();
  const doc = {
    sessionId,
    updatedAt,
    orderEdits: prev?.orderEdits ?? {},
    workspace: prev?.workspace ?? null,
    ...(prev?.workspaceRevision != null ? { workspaceRevision: prev.workspaceRevision } : {}),
    ...(prev?.workspaceChecksum != null ? { workspaceChecksum: prev.workspaceChecksum } : {}),
    ...extraDraftPersistFields(prev),
    autoIngest: parsed,
  };

  let fsOk = false;
  let blobOk = false;
  try {
    const committed = await commitOrderDraftDocument(sessionId, doc);
    fsOk = committed.fsOk;
    blobOk = committed.blobOk;
  } catch (e) {
    if (isConditionalWriteConflict(e)) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `write_failed:${msg}` };
  }

  if (!fsOk && !blobOk) return { ok: false, error: "write_failed:no_backend" };
  invalidateOrderDraftCache(sessionId);
  return { ok: true, updatedAt };
}

export async function upsertOrderDraftVinScan(
  sessionId: string,
  vinScan: import("@/lib/order-vin-scan").OrderVinScanRecord,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };
  return withDraftWriteLockOrError(sessionId, () => upsertOrderDraftVinScanUnlocked(sessionId, vinScan));
}

async function upsertOrderDraftVinScanUnlocked(
  sessionId: string,
  vinScan: import("@/lib/order-vin-scan").OrderVinScanRecord,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  const parsed = parseOrderVinScanRecord(vinScan);
  if (!parsed) return { ok: false, error: "invalid_vin_scan" };
  const dir = resolveDraftDir();
  const blob = resolveOrderDraftBlob();
  if (!dir && !blob) return { ok: false, error: "store_disabled" };

  const prev = await readOrderDraftUncached(sessionId);
  const updatedAt = new Date().toISOString();
  const doc = {
    sessionId,
    updatedAt,
    orderEdits: prev?.orderEdits ?? {},
    workspace: prev?.workspace ?? null,
    ...(prev?.workspaceRevision != null ? { workspaceRevision: prev.workspaceRevision } : {}),
    ...(prev?.workspaceChecksum != null ? { workspaceChecksum: prev.workspaceChecksum } : {}),
    ...extraDraftPersistFields(prev),
    vinScan: parsed,
  };

  let fsOk = false;
  let blobOk = false;
  try {
    const committed = await commitOrderDraftDocument(sessionId, doc);
    fsOk = committed.fsOk;
    blobOk = committed.blobOk;
  } catch (e) {
    if (isConditionalWriteConflict(e)) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `write_failed:${msg}` };
  }

  if (!fsOk && !blobOk) return { ok: false, error: "write_failed:no_backend" };
  invalidateOrderDraftCache(sessionId);
  void upsertDashboardDraftIndexEntry(sessionId, {
    vinScan: orderVinScanDashboardHintFromRecord(parsed),
  }).catch(() => {});
  return { ok: true, updatedAt };
}

export async function upsertOrderDraftVinPlateResolution(
  sessionId: string,
  vinPlateResolution: import("@/lib/order-vin-plate-resolution").OrderVinPlateResolution,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  if (!isSafeOrderDraftSessionId(sessionId)) return { ok: false, error: "invalid_session" };
  return withDraftWriteLockOrError(sessionId, () =>
    upsertOrderDraftVinPlateResolutionUnlocked(sessionId, vinPlateResolution),
  );
}

async function upsertOrderDraftVinPlateResolutionUnlocked(
  sessionId: string,
  vinPlateResolution: import("@/lib/order-vin-plate-resolution").OrderVinPlateResolution,
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  const parsed = parseOrderVinPlateResolution(vinPlateResolution);
  if (!parsed) return { ok: false, error: "invalid_vin_plate_resolution" };
  const dir = resolveDraftDir();
  const blob = resolveOrderDraftBlob();
  if (!dir && !blob) return { ok: false, error: "store_disabled" };

  const prev = await readOrderDraftUncached(sessionId);
  const updatedAt = new Date().toISOString();
  const orderEdits = { ...(prev?.orderEdits ?? {}) };
  if (!orderEdits.licensePlate?.trim()) orderEdits.licensePlate = parsed.plate;

  const doc = {
    sessionId,
    updatedAt,
    orderEdits,
    workspace: prev?.workspace ?? null,
    ...(prev?.workspaceRevision != null ? { workspaceRevision: prev.workspaceRevision } : {}),
    ...(prev?.workspaceChecksum != null ? { workspaceChecksum: prev.workspaceChecksum } : {}),
    ...extraDraftPersistFields(prev),
    vinPlateResolution: parsed,
  };

  let fsOk = false;
  let blobOk = false;
  try {
    const committed = await commitOrderDraftDocument(sessionId, doc);
    fsOk = committed.fsOk;
    blobOk = committed.blobOk;
  } catch (e) {
    if (isConditionalWriteConflict(e)) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `write_failed:${msg}` };
  }

  if (!fsOk && !blobOk) return { ok: false, error: "write_failed:no_backend" };
  invalidateOrderDraftCache(sessionId);
  return { ok: true, updatedAt };
}

/** @deprecated Lietot `upsertOrderDraftInvoiceFields`. */
export async function patchOrderDraftInvoiceMetadata(
  sessionId: string,
  meta: { invoicePdfUrl: string; invoicePdfGeneratedAt: string },
): Promise<{ ok: true; updatedAt: string } | { ok: false; error: string }> {
  return upsertOrderDraftInvoiceFields(sessionId, meta);
}
