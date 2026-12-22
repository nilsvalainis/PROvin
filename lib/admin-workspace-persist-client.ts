/**
 * Klienta darba zonas canonical persist — serveris ir source of truth.
 */
import type { ProvinBannerPdfInclude, ProvinManualBanner } from "@/lib/provin-alert-banners";
import { mergeProvinManualBanners } from "@/lib/provin-alert-banners";
import type { PdfVisibilitySettings } from "@/lib/pdf-visibility";
import type { OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import {
  buildOrderDraftWorkspaceBody,
  coalesceOrderWorkspacePersistBody,
  normalizeOrderWorkspacePersistBody,
  workspaceHydrationFillScore,
  type OrderWorkspacePersistBody,
} from "@/lib/admin-order-workspace-persist";
import { hydrateWorkspaceFromStorage } from "@/lib/admin-source-blocks";
import { workspaceDebugLog, workspaceDebugPayloadMeta } from "@/lib/admin-workspace-debug-log";
import { stableWorkspaceChecksum } from "@/lib/admin-workspace-integrity";
import { enqueueWorkspacePersist } from "@/lib/admin-workspace-persist-queue";

export type CanonicalWorkspaceLoad = {
  workspace: OrderDraftWorkspaceBody | null;
  workspaceSavedAt: string | null;
  updatedAt: string | null;
  workspaceRevision: number;
  workspaceChecksum: string | null;
  storageBackend?: string;
  durable?: boolean;
};

export type PersistWorkspaceStateOptions = {
  sessionId: string;
  body: OrderWorkspacePersistBody;
  baseline: OrderWorkspacePersistBody | null;
  pdfVisibility: PdfVisibilitySettings;
  pdfBannerInclude: ProvinBannerPdfInclude;
  manualBanners?: ProvinManualBanner[];
  expectedWorkspaceRevision?: number;
  saveGeneration?: number;
  logContext?: string;
  /** Navigācijas flush — ļauj PATCH pabeigties pēc lapas atstāšanas. */
  fetchKeepalive?: boolean;
  /** Apvienošana aizstāj svešu tekstu: serveris vispirms saglabā iepriekšējo versiju rezerves izvēlnē. */
  keepServerRevision?: boolean;
};

/** Redzama kļūda adminā, kad servera saglabāšana neizdodas. */
export const WORKSPACE_SAVE_FAILED_LABEL = "Nav saglabāts!";

export type PersistWorkspaceStateResult =
  | {
      ok: true;
      workspaceSavedAt: string;
      generation: number;
      durable: boolean;
      storageBackend: string;
      workspaceRevision: number;
      workspaceChecksum: string;
      writeLatencyMs?: number;
      verifyLatencyMs?: number;
    }
  | { ok: false; error: string; generation: number; currentRevision?: number };

let globalSaveGeneration = 0;

/** Šīs cilnes pēdējā veiksmīgā workspace revīzija pa sessionId (pašraksts). */
const lastOkRevisionBySession = new Map<string, number>();

/**
 * Šīs cilnes pašas rakstītā satura kontrolsummas (arī pirms pārlādes - `sessionStorage`). Tikai tās pasaka,
 * vai jaunāka servera revīzija ir mūsu pašu ieraksts. Agrāk jebkuru +1..+3 lēcienu uzskatīja par «savu» un
 * akli pārrakstīja - tā pazuda API / aģenta labojumi, kamēr pasūtījums bija atvērts.
 */
const OWN_CHECKSUMS_MAX = 8;
const ownChecksumsBySession = new Map<string, string[]>();
const ownChecksumsKey = (sessionId: string) => `provin-own-workspace-writes:${sessionId}`;

function readOwnChecksums(sessionId: string): string[] {
  const mem = ownChecksumsBySession.get(sessionId);
  if (mem) return mem;
  try {
    const raw = JSON.parse(sessionStorage.getItem(ownChecksumsKey(sessionId)) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function noteOwnWorkspaceChecksum(sessionId: string, checksum: string | null | undefined): void {
  if (!checksum) return;
  const next = [...readOwnChecksums(sessionId).filter((c) => c !== checksum), checksum].slice(-OWN_CHECKSUMS_MAX);
  ownChecksumsBySession.set(sessionId, next);
  try {
    sessionStorage.setItem(ownChecksumsKey(sessionId), JSON.stringify(next));
  } catch {
    /* nav sessionStorage - pietiek ar atmiņu */
  }
}

export function clearOwnWorkspaceChecksums(): void {
  ownChecksumsBySession.clear();
}

/** Vai servera saturu ar šo kontrolsummu rakstīja šī pati cilne. */
export function isOwnWorkspaceChecksum(sessionId: string, checksum: string | null | undefined): boolean {
  return Boolean(checksum) && readOwnChecksums(sessionId).includes(checksum!);
}

/**
 * Pēdējais zināmais servera workspace stāvoklis (kontrolsumma + revīzija) pa sessionId.
 * FABLE v3: tikai atverot pasūtījumu, hidratācijas efekti 2-3x sūtīja PATCH ar NEMAINĪTU saturu - revīzija auga
 * (25→27, tā pati kontrolsumma), citas cilnes saņēma «stale_revision». Nemainītu saturu vairs nesūta.
 */
const knownServerWorkspaceBySession = new Map<string, { checksum: string; revision: number }>();

export function noteKnownServerWorkspace(sessionId: string, checksum: string | null | undefined, revision: number): void {
  const c = (checksum ?? "").trim();
  if (!c) return;
  knownServerWorkspaceBySession.set(sessionId, { checksum: c, revision: Math.max(0, Math.floor(revision)) });
}

/** SSR `serverWorkspaceJson` → servera kontrolsumma (vai null). */
export function serverWorkspaceChecksumFromJson(json: string | null | undefined): string | null {
  if (!json) return null;
  try {
    const o = JSON.parse(json) as { workspaceChecksum?: unknown };
    return typeof o.workspaceChecksum === "string" && o.workspaceChecksum.trim() ? o.workspaceChecksum : null;
  } catch {
    return null;
  }
}

export function clearKnownServerWorkspace(sessionId?: string): void {
  if (sessionId) knownServerWorkspaceBySession.delete(sessionId);
  else knownServerWorkspaceBySession.clear();
}

/** Nemainīts saturs pret pēdējo zināmo servera stāvokli - PATCH nav vajadzīgs. */
export function isUnchangedWorkspaceWrite(sessionId: string, checksum: string): boolean {
  const known = knownServerWorkspaceBySession.get(sessionId);
  return Boolean(known && checksum && known.checksum === checksum);
}

export function bumpWorkspaceSaveGeneration(): number {
  globalSaveGeneration += 1;
  return globalSaveGeneration;
}

export function getWorkspaceSaveGeneration(): number {
  return globalSaveGeneration;
}

export function noteLastOkWorkspaceRevision(sessionId: string, revision: number): void {
  const n = Math.max(0, Math.floor(revision));
  const prev = lastOkRevisionBySession.get(sessionId) ?? 0;
  if (n >= prev) lastOkRevisionBySession.set(sessionId, n);
}

export function getLastOkWorkspaceRevision(sessionId: string): number | null {
  return lastOkRevisionBySession.has(sessionId) ? (lastOkRevisionBySession.get(sessionId) ?? 0) : null;
}

export function clearLastOkWorkspaceRevision(sessionId?: string): void {
  if (sessionId) lastOkRevisionBySession.delete(sessionId);
  else lastOkRevisionBySession.clear();
}

/** Rindā nākamais PATCH lieto max(ielasītā revīzija, pašu tikko saglabātais). */
export function resolveExpectedWorkspaceRevision(
  captured: number | undefined,
  lastOk: number | null,
): number | undefined {
  if (lastOk == null) return captured;
  if (captured == null || !Number.isFinite(captured)) return lastOk;
  return Math.max(Math.floor(captured), lastOk);
}

/**
 * Vienas cilnes secīgi saglabājumi: serveris ir tieši uz mūsu pašu pēdējo rakstu. Jebkura cita jaunāka
 * revīzija ir svešs ieraksts (cita cilne, API, fona darbs) - to apvieno, nevis pārraksta.
 */
export function isOwnWriteRevisionConflict(opts: {
  error: string | undefined | null;
  currentRevision: number | undefined;
  lastOkRevision: number | null;
}): boolean {
  return (
    opts.error === "stale_revision" && opts.lastOkRevision != null && opts.currentRevision === opts.lastOkRevision
  );
}

export async function fetchCanonicalWorkspace(sessionId: string): Promise<CanonicalWorkspaceLoad> {
  workspaceDebugLog("server_fetch", { sessionId, source: "server_fetch" });
  const url = `/api/admin/order-draft?sessionId=${encodeURIComponent(sessionId)}&workspace=1`;
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!res.ok) {
    workspaceDebugLog("persist_failed", { sessionId, source: "server_fetch", error: `http_${res.status}` });
    return {
      workspace: null,
      workspaceSavedAt: null,
      updatedAt: null,
      workspaceRevision: 0,
      workspaceChecksum: null,
    };
  }
  const data = (await res.json().catch(() => ({}))) as {
    workspace?: OrderDraftWorkspaceBody | null;
    workspaceSavedAt?: string | null;
    updatedAt?: string | null;
    workspaceRevision?: number;
    workspaceChecksum?: string | null;
    storageBackend?: string;
    durable?: boolean;
  };
  const body = data.workspace ? workspacePersistFromDraftWorkspace(data.workspace) : null;
  noteKnownServerWorkspace(sessionId, data.workspaceChecksum, data.workspaceRevision ?? 0);
  workspaceDebugLog("server_response", {
    sessionId,
    source: "server_fetch",
    fillScore: body ? workspaceHydrationFillScore(body) : 0,
    revision: data.workspaceRevision,
    checksum: data.workspaceChecksum ?? undefined,
    storageBackend: data.storageBackend,
    durable: data.durable,
    ...workspaceDebugPayloadMeta(data.workspace),
  });
  return {
    workspace: data.workspace ?? null,
    workspaceSavedAt: data.workspaceSavedAt ?? null,
    updatedAt: data.updatedAt ?? null,
    workspaceRevision: data.workspaceRevision ?? 0,
    workspaceChecksum: data.workspaceChecksum ?? null,
    storageBackend: data.storageBackend,
    durable: data.durable,
  };
}

async function patchWorkspaceOnce(opts: PersistWorkspaceStateOptions): Promise<PersistWorkspaceStateResult> {
  const gen = opts.saveGeneration ?? bumpWorkspaceSaveGeneration();
  const normalized = normalizeOrderWorkspacePersistBody(opts.body);
  const merged = coalesceOrderWorkspacePersistBody(normalized, opts.baseline);
  const draftBody = buildOrderDraftWorkspaceBody(
    merged,
    opts.pdfVisibility,
    opts.pdfBannerInclude,
    opts.baseline,
    opts.manualBanners ?? [],
  );
  const expectedChecksum = stableWorkspaceChecksum(draftBody);
  const expectedFill = workspaceHydrationFillScore(merged);
  if (isUnchangedWorkspaceWrite(opts.sessionId, expectedChecksum)) {
    const known = knownServerWorkspaceBySession.get(opts.sessionId)!;
    workspaceDebugLog("persist_ok", {
      sessionId: opts.sessionId,
      source: "client_patch",
      revision: known.revision,
      checksum: expectedChecksum,
      extra: { context: `${opts.logContext ?? "client"}:unchanged_skip`, generation: gen },
    });
    return {
      ok: true,
      workspaceSavedAt: new Date().toISOString(),
      generation: gen,
      durable: true,
      storageBackend: "unchanged",
      workspaceRevision: known.revision,
      workspaceChecksum: expectedChecksum,
    };
  }

  workspaceDebugLog("persist_start", {
    sessionId: opts.sessionId,
    source: "client_patch",
    fillScore: expectedFill,
    checksum: expectedChecksum,
    revision: opts.expectedWorkspaceRevision,
    ...workspaceDebugPayloadMeta(draftBody),
    extra: { context: opts.logContext ?? "client", generation: gen },
  });

  const patchBody: Record<string, unknown> = {
    sessionId: opts.sessionId,
    workspace: draftBody,
    saveGeneration: gen,
  };
  if (opts.expectedWorkspaceRevision != null && Number.isFinite(opts.expectedWorkspaceRevision)) {
    patchBody.expectedWorkspaceRevision = Math.max(0, Math.floor(opts.expectedWorkspaceRevision));
  }
  if (opts.keepServerRevision) patchBody.keepServerRevision = true;
  // Pirms sūtīšanas: aizverot lapu, atbildi vairs neredzam, bet ieraksts ir mūsu.
  noteOwnWorkspaceChecksum(opts.sessionId, expectedChecksum);
  const res = await fetch("/api/admin/order-draft", {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    keepalive: opts.fetchKeepalive === true,
    body: JSON.stringify(patchBody),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    updatedAt?: string;
    error?: string;
    detail?: string;
    durable?: boolean;
    storageBackend?: string;
    workspaceRevision?: number;
    workspaceChecksum?: string;
    writeLatencyMs?: number;
    verifyLatencyMs?: number;
    currentRevision?: number;
  };

  if (!res.ok || data.ok !== true) {
    const errCode = typeof data.error === "string" ? data.error : `http_${res.status}`;
    workspaceDebugLog("persist_failed", {
      sessionId: opts.sessionId,
      source: "client_patch",
      error: errCode,
      revision: data.currentRevision,
      durable: data.durable,
      storageBackend: data.storageBackend,
      extra: { context: opts.logContext },
    });
    return { ok: false, error: errCode, generation: gen, currentRevision: data.currentRevision };
  }
  if (data.durable === false) {
    return { ok: false, error: "store_not_durable", generation: gen };
  }

  workspaceDebugLog("persist_ok", {
    sessionId: opts.sessionId,
    source: "client_patch",
    revision: data.workspaceRevision,
    checksum: data.workspaceChecksum,
    fillScore: expectedFill,
    durable: data.durable ?? true,
    storageBackend: data.storageBackend,
    writeLatencyMs: data.writeLatencyMs,
    verifyLatencyMs: data.verifyLatencyMs,
    extra: { context: opts.logContext, generation: gen },
  });

  const savedRevision = data.workspaceRevision ?? (opts.expectedWorkspaceRevision ?? 0) + 1;
  noteKnownServerWorkspace(opts.sessionId, data.workspaceChecksum ?? expectedChecksum, savedRevision);
  noteOwnWorkspaceChecksum(opts.sessionId, data.workspaceChecksum);
  return {
    ok: true,
    workspaceSavedAt: typeof data.updatedAt === "string" ? data.updatedAt : new Date().toISOString(),
    generation: gen,
    durable: data.durable ?? true,
    storageBackend: data.storageBackend ?? "unknown",
    workspaceRevision: savedRevision,
    workspaceChecksum: data.workspaceChecksum ?? expectedChecksum,
    writeLatencyMs: data.writeLatencyMs,
    verifyLatencyMs: data.verifyLatencyMs,
  };
}

export function isWorkspaceRevisionConflict(error: string | undefined | null): boolean {
  return error === "stale_revision" || error === "overwrite_blocked";
}

export function isWorkspacePersistHardFailure(error: string | undefined | null): boolean {
  if (!error) return false;
  return (
    error === "conditional_write_conflict" ||
    error === "store_not_durable" ||
    error === "write_failed" ||
    error.startsWith("write_failed") ||
    error === "patch_failed" ||
    error.startsWith("patch_failed") ||
    error === "server_error" ||
    error === "persistence_verification_failed" ||
    error.startsWith("http_")
  );
}

/** Droša lauku apvienošana (tukšais neēd pilno). Operatoram jāapstiprina pirms PATCH. */
export function buildSafeMergePersistBody(
  local: OrderWorkspacePersistBody,
  serverWorkspace: OrderDraftWorkspaceBody | null,
  baseline: OrderWorkspacePersistBody | null = null,
): OrderWorkspacePersistBody {
  return coalesceOrderWorkspacePersistBody(
    normalizeOrderWorkspacePersistBody(local),
    serverWorkspace ? workspacePersistFromDraftWorkspace(serverWorkspace) : baseline,
  );
}

/** Queued persist. Konfliktu (stale / overwrite) neatrisina klusi. UI piedāvā pārlādēt vai apvienot. */
export async function persistWorkspaceState(
  opts: PersistWorkspaceStateOptions,
): Promise<PersistWorkspaceStateResult> {
  workspaceDebugLog("merge_start", {
    sessionId: opts.sessionId,
    source: "client_patch",
    fillScore: workspaceHydrationFillScore(normalizeOrderWorkspacePersistBody(opts.body)),
    revision: opts.expectedWorkspaceRevision,
    extra: { context: opts.logContext, generation: opts.saveGeneration },
  });

  return enqueueWorkspacePersist(opts.sessionId, async () => {
    const lastOk = getLastOkWorkspaceRevision(opts.sessionId);
    const expected = resolveExpectedWorkspaceRevision(opts.expectedWorkspaceRevision, lastOk);
    const first = await patchWorkspaceOnce({ ...opts, expectedWorkspaceRevision: expected });
    if (first.ok) {
      noteLastOkWorkspaceRevision(opts.sessionId, first.workspaceRevision);
      return first;
    }
    if (
      isOwnWriteRevisionConflict({
        error: first.error,
        currentRevision: first.currentRevision,
        lastOkRevision: lastOk,
      })
    ) {
      const retryExpected = first.currentRevision ?? lastOk ?? expected;
      workspaceDebugLog("persist_start", {
        sessionId: opts.sessionId,
        source: "client_patch",
        revision: retryExpected,
        extra: { context: `${opts.logContext ?? "client"}:own_write_retry`, generation: opts.saveGeneration },
      });
      const retry = await patchWorkspaceOnce({
        ...opts,
        expectedWorkspaceRevision: retryExpected,
        logContext: `${opts.logContext ?? "client"}:own_write_retry`,
      });
      if (retry.ok) noteLastOkWorkspaceRevision(opts.sessionId, retry.workspaceRevision);
      return retry;
    }
    return first;
  });
}

/** Operatora apstiprināta droša apvienošana ar servera kanonu, tad PATCH ar svaigu revision. */
export async function persistWorkspaceSafeMerge(
  opts: PersistWorkspaceStateOptions,
): Promise<PersistWorkspaceStateResult & { mergedBody: OrderWorkspacePersistBody }> {
  const fresh = await fetchCanonicalWorkspace(opts.sessionId);
  const mergedBody = buildSafeMergePersistBody(opts.body, fresh.workspace, opts.baseline);
  const result = await persistWorkspaceState({
    ...opts,
    body: mergedBody,
    baseline: fresh.workspace ? workspacePersistFromDraftWorkspace(fresh.workspace) : opts.baseline,
    expectedWorkspaceRevision: fresh.workspaceRevision,
    logContext: opts.logContext ?? "safe_merge",
  });
  return { ...result, mergedBody };
}

export function workspacePersistFromDraftWorkspace(
  w: OrderDraftWorkspaceBody,
): OrderWorkspacePersistBody | null {
  const json = JSON.stringify({
    sourceBlocks: w.sourceBlocks,
    iriss: w.iriss,
    apskatesPlāns: w.apskatesPlāns,
    tehniskoRiskuAnalize: w.tehniskoRiskuAnalize,
    cenasAtbilstiba: w.cenasAtbilstiba,
    previewConfirmed: w.previewConfirmed,
    pdfVisibility: w.pdfVisibility,
    pdfBannerInclude: w.pdfBannerInclude,
    manualBanners: mergeProvinManualBanners(w.manualBanners),
    vehicleAiExtraction: w.vehicleAiExtraction,
    vehicleAiExtractionMeta: w.vehicleAiExtractionMeta,
    incidentPhotoGroups: w.incidentPhotoGroups,
    incidentPhotos: w.incidentPhotos,
    ...(w.sourceBlockWipes?.length ? { sourceBlockWipes: w.sourceBlockWipes } : {}),
    ...(w.deletedPhotoIds?.length ? { deletedPhotoIds: w.deletedPhotoIds } : {}),
    ...(w.clearedFields && Object.keys(w.clearedFields).length ? { clearedFields: w.clearedFields } : {}),
    ...(w.technicalRiskMap ? { technicalRiskMap: w.technicalRiskMap } : {}),
    ...(w.odometerAnomalyOverrides != null
      ? { odometerAnomalyOverrides: w.odometerAnomalyOverrides }
      : {}),
    ...(w.contradictionFeedback != null ? { contradictionFeedback: w.contradictionFeedback } : {}),
    ...(w.dealerMajorWorkOverrides != null
      ? { dealerMajorWorkOverrides: w.dealerMajorWorkOverrides }
      : {}),
    ...(w.dealerSignals != null ? { dealerSignals: w.dealerSignals } : {}),
  });
  const h = hydrateWorkspaceFromStorage(json);
  if (!h) return null;
  return {
    sourceBlocks: h.sourceBlocks,
    iriss: h.iriss,
    apskatesPlāns: h.apskatesPlāns,
    tehniskoRiskuAnalize: h.tehniskoRiskuAnalize,
    cenasAtbilstiba: h.cenasAtbilstiba,
    previewConfirmed: h.previewConfirmed,
    vehicleAiExtraction: h.vehicleAiExtraction,
    vehicleAiExtractionMeta: h.vehicleAiExtractionMeta,
    incidentPhotoGroups: h.incidentPhotoGroups,
    incidentPhotos: h.incidentPhotos,
    ...(h.sourceBlockWipes?.length ? { sourceBlockWipes: h.sourceBlockWipes } : {}),
    ...(h.deletedPhotoIds?.length ? { deletedPhotoIds: h.deletedPhotoIds } : {}),
    ...(h.clearedFields && Object.keys(h.clearedFields).length ? { clearedFields: h.clearedFields } : {}),
    ...(h.technicalRiskMap ? { technicalRiskMap: h.technicalRiskMap } : {}),
    ...(h.odometerAnomalyOverrides != null
      ? { odometerAnomalyOverrides: h.odometerAnomalyOverrides }
      : {}),
    ...(h.contradictionFeedback != null ? { contradictionFeedback: h.contradictionFeedback } : {}),
    ...(h.dealerMajorWorkOverrides != null
      ? { dealerMajorWorkOverrides: h.dealerMajorWorkOverrides }
      : {}),
    ...(h.dealerSignals != null ? { dealerSignals: h.dealerSignals } : {}),
  };
}
