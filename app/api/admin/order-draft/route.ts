/**
 * Pasūtījuma draft saglabāšana (JSON uz disku). Nav AI, nav smagu cilpu —
 * tikai validācija + `patchOrderDraft` (`orderEdits` merge ar iepriekšējo JSON, ne pilna aizvietošana).
 * 503 parasti nozīmē `store_disabled` vai rakstīšanas kļūdu (skat. `ADMIN_ORDER_DRAFT_DIR`).
 */
import { contradictionFeedbackSnapshotField, parseContradictionFeedback } from "@/lib/contradiction-feedback";
import { NextResponse, after } from "next/server";
import { parseOrderAdminNote } from "@/lib/order-admin-note";
import { getOrBuildInvoicePdfForSession } from "@/lib/invoice-storage";
import { parseInvoiceBuyerOverride } from "@/lib/invoice-buyer";
import { orderEditsEtag } from "@/lib/admin-order-edits-merge";
import { getAdminSession } from "@/lib/admin-auth";
import { syncDealerJobWithDraftData } from "@/lib/dealer-manual-data-sync";
import { listOrderDraftRevisions, patchOrderDraft, readOrderDraft, restoreOrderDraftRevision, isOrderDraftStorageDurable, upsertOrderDraftVinScan } from "@/lib/admin-order-draft-store";
import { isManualOrderId } from "@/lib/admin-manual-orders";
import { runManualOrderFreeIntake } from "@/lib/manual-order-free-intake";
import { isPlaceholderVin, isPlausibleListingUrl, isValidVin, normalizeVin } from "@/lib/order-field-validation";
import { parseOrderVinScanRecord, shouldStartOrderVinScanOnDraftPatch } from "@/lib/order-vin-scan";
import { orderVinScanRunningIsStuck } from "@/lib/order-vin-scan-run-decision";
import { runOrderFreeVinScan } from "@/lib/order-vin-scan-run";
import type { OrderDraftOrderEdits, OrderDraftWorkspaceBody } from "@/lib/admin-order-draft-types";
import { mergePdfVisibility } from "@/lib/pdf-visibility";
import { mergeProvinBannerPdfInclude, mergeProvinManualBanners } from "@/lib/provin-alert-banners";
import { parseVehicleAiFromWorkspaceRecord } from "@/lib/vehicle-ai-extraction-parse";
import { emptyFieldsNotCleared, extractNullClears, nullTextFields } from "@/lib/admin-order-draft-null-clear";
import { sourceBlockWipesSnapshotField } from "@/lib/admin-source-block-wipes";
import { deletedPhotoIdsSnapshotField } from "@/lib/admin-photo-tombstones";
import { clearedFieldsSnapshotField } from "@/lib/admin-cleared-fields";
import { explicitClearedFieldsFromWorkspaceBody } from "@/lib/admin-order-draft-explicit-clear";
import {
  parseTechnicalRiskMap,
  technicalRiskMapSnapshotField,
} from "@/lib/admin-ai-technical-risk-map-types";
import {
  odometerAnomalyOverridesSnapshotField,
  parseOdometerAnomalyOverrides,
} from "@/lib/odometer-anomaly-classify";
import {
  dealerMajorWorkOverridesSnapshotField,
  parseDealerMajorWorkOverrides,
} from "@/lib/dealer-major-works-override-persist";
import { dealerSignalsSnapshotField, parseDealerSignals } from "@/lib/dealer-signals-persist";

export const maxDuration = 300;
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const url = new URL(req.url);
    const sessionId = (url.searchParams.get("sessionId") ?? "").trim();
    if (!sessionId) {
      return NextResponse.json({ error: "missing_sessionId" }, { status: 400 });
    }
    const workspaceOnly = url.searchParams.get("workspace") === "1";
    if (workspaceOnly) {
      const draft = await readOrderDraft(sessionId);
      const durable = isOrderDraftStorageDurable();
      let vinScan = draft?.vinScan ?? null;
      const running = parseOrderVinScanRecord(vinScan);
      if (running?.status === "running" && orderVinScanRunningIsStuck(running.at)) {
        const stuck = {
          ...running,
          status: "error" as const,
          error: running.error || "Skenēšana apstājās (ilgāk par 10 min)",
        };
        vinScan = stuck;
        after(() => upsertOrderDraftVinScan(sessionId, stuck).catch(() => null));
      }
      return NextResponse.json({
        ok: true,
        workspace: draft?.workspace ?? null,
        workspaceSavedAt: draft?.workspaceSavedAt ?? draft?.updatedAt ?? null,
        updatedAt: draft?.updatedAt ?? null,
        workspaceRevision: draft?.workspaceRevision ?? 0,
        workspaceChecksum: draft?.workspaceChecksum ?? null,
        // 02.12: fona AI darbs var ierakstīt `orderEdits` (nobraukuma komentārs u.c.) - lapa tos apvieno pa laukiem.
        orderEdits: draft?.orderEdits ?? {},
        orderEditsEtag: orderEditsEtag(draft?.orderEdits),
        autoIngest: draft?.autoIngest ?? null,
        vinScan,
        durable,
        storageBackend: durable ? (process.env.ADMIN_ORDER_DRAFT_BLOB_PREFIX?.trim() ? "blob" : "filesystem") : "none",
      });
    }

    const limitRaw = Number(url.searchParams.get("limit") ?? "20");
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, Math.floor(limitRaw))) : 20;
    const revisions = await listOrderDraftRevisions(sessionId, limit);
    return NextResponse.json({ ok: true, revisions });
  } catch (e) {
    console.error("[order-draft] GET", e);
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "server_error", detail: msg }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "invalid_json" }, { status: 400 });
    }
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }
    const b = body as Record<string, unknown>;
    const action = typeof b.action === "string" ? b.action.trim() : "";
    if (action !== "restore_revision") {
      return NextResponse.json({ error: "invalid_action" }, { status: 400 });
    }
    const sessionId = typeof b.sessionId === "string" ? b.sessionId.trim() : "";
    const revisionId = typeof b.revisionId === "string" ? b.revisionId.trim() : "";
    if (!sessionId) {
      return NextResponse.json({ error: "missing_sessionId" }, { status: 400 });
    }
    if (!revisionId) {
      return NextResponse.json({ error: "missing_revisionId" }, { status: 400 });
    }
    const result = await restoreOrderDraftRevision(sessionId, revisionId);
    if (!result.ok) {
      const err = result.error;
      if (err === "store_disabled") {
        return NextResponse.json({ error: err }, { status: 503 });
      }
      if (err === "invalid_session" || err === "invalid_revision") {
        return NextResponse.json({ error: err }, { status: 400 });
      }
      if (err === "revision_not_found") {
        return NextResponse.json({ error: err }, { status: 404 });
      }
      if (err.startsWith("write_failed")) {
        return NextResponse.json({ error: "write_failed", detail: err }, { status: 503 });
      }
      return NextResponse.json({ error: err }, { status: 500 });
    }
    return NextResponse.json({
      ok: true,
      updatedAt: result.updatedAt,
      workspaceRevision: result.workspaceRevision,
    });
  } catch (e) {
    console.error("[order-draft] POST", e);
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "server_error", detail: msg }, { status: 500 });
  }
}

function parseOrderEditsObject(v: unknown): OrderDraftOrderEdits | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const out: OrderDraftOrderEdits = {};
  if (typeof o.vin === "string") out.vin = o.vin;
  if (typeof o.listingUrl === "string") out.listingUrl = o.listingUrl;
  if (typeof o.customerName === "string") out.customerName = o.customerName;
  if (typeof o.customerEmail === "string") out.customerEmail = o.customerEmail;
  if (typeof o.customerPhone === "string") out.customerPhone = o.customerPhone;
  if (typeof o.contactMethod === "string") out.contactMethod = o.contactMethod;
  if (typeof o.notes === "string") out.notes = o.notes;
  if (typeof o.internalComment === "string") out.internalComment = o.internalComment;
  if (typeof o.mileageComment === "string") out.mileageComment = o.mileageComment;
  if (typeof o.sourcesComparisonComment === "string") out.sourcesComparisonComment = o.sourcesComparisonComment;
  if (typeof o.clientLangOverride === "string") out.clientLangOverride = o.clientLangOverride;
  if ("adminNote" in o) {
    if (o.adminNote === null) out.adminNote = null;
    else {
      const note = parseOrderAdminNote(o.adminNote);
      if (!note) return null;
      out.adminNote = note;
    }
  }
  if ("invoiceBuyer" in o) {
    if (o.invoiceBuyer === null) out.invoiceBuyer = null;
    else {
      const ib = parseInvoiceBuyerOverride(o.invoiceBuyer);
      if (!ib) return null;
      out.invoiceBuyer = ib;
    }
  }
  return out;
}

function parseWorkspaceBody(v: unknown, hasExpectedRevision = true): OrderDraftWorkspaceBody | undefined {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  if (!o.sourceBlocks || typeof o.sourceBlocks !== "object") return undefined;
  const { extraction: vehicleAiExtraction, meta: vehicleAiExtractionMeta } =
    parseVehicleAiFromWorkspaceRecord(o);
  return {
    sourceBlocks: extractNullClears(o.sourceBlocks).blocks,
    iriss: typeof o.iriss === "string" ? o.iriss : "",
    apskatesPlāns: typeof o.apskatesPlāns === "string" ? o.apskatesPlāns : "",
    tehniskoRiskuAnalize: typeof o.tehniskoRiskuAnalize === "string" ? o.tehniskoRiskuAnalize : "",
    cenasAtbilstiba: typeof o.cenasAtbilstiba === "string" ? o.cenasAtbilstiba : "",
    previewConfirmed: Boolean(o.previewConfirmed),
    // Daļējs PATCH bez šiem laukiem nedrīkst atiestatīt saglabātos PDF iestatījumus uz noklusējumu.
    ...(o.pdfVisibility !== undefined ? { pdfVisibility: mergePdfVisibility(o.pdfVisibility) } : {}),
    ...(o.pdfBannerInclude !== undefined ? { pdfBannerInclude: mergeProvinBannerPdfInclude(o.pdfBannerInclude) } : {}),
    ...(o.manualBanners !== undefined ? { manualBanners: mergeProvinManualBanners(o.manualBanners) } : {}),
    vehicleAiExtraction,
    vehicleAiExtractionMeta,
    incidentPhotoGroups: Array.isArray(o.incidentPhotoGroups) ? o.incidentPhotoGroups : undefined,
    incidentPhotos: Array.isArray(o.incidentPhotos) ? o.incidentPhotos : undefined,
    ...sourceBlockWipesSnapshotField(o.sourceBlockWipes),
    ...deletedPhotoIdsSnapshotField(o.deletedPhotoIds),
    ...clearedFieldsSnapshotField(explicitClearedFieldsFromWorkspaceBody(o, hasExpectedRevision, Date.now())),
    ...technicalRiskMapSnapshotField(parseTechnicalRiskMap(o.technicalRiskMap)),
    ...odometerAnomalyOverridesSnapshotField(parseOdometerAnomalyOverrides(o.odometerAnomalyOverrides)),
    ...contradictionFeedbackSnapshotField(parseContradictionFeedback(o.contradictionFeedback)),
    ...dealerMajorWorkOverridesSnapshotField(parseDealerMajorWorkOverrides(o.dealerMajorWorkOverrides)),
    ...dealerSignalsSnapshotField(parseDealerSignals(o.dealerSignals)),
  };
}

export async function PATCH(req: Request) {
  try {
    const ok = await getAdminSession();
    if (!ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "invalid_json" }, { status: 400 });
    }

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }

    const b = body as Record<string, unknown>;
    const sessionId = typeof b.sessionId === "string" ? b.sessionId.trim() : "";
    if (!sessionId) {
      return NextResponse.json({ error: "missing_sessionId" }, { status: 400 });
    }

    const patch: {
      orderEdits?: OrderDraftOrderEdits;
      workspace?: OrderDraftWorkspaceBody | null;
    } = {};

    if ("orderEdits" in b) {
      const oe = parseOrderEditsObject(b.orderEdits);
      if (oe === null) {
        return NextResponse.json({ error: "invalid_orderEdits" }, { status: 400 });
      }
      patch.orderEdits = oe;
    }

    if ("workspace" in b) {
      if (b.workspace === null) {
        patch.workspace = null;
      } else {
        const w = parseWorkspaceBody(b.workspace, typeof b.expectedWorkspaceRevision === "number");
        if (!w) {
          return NextResponse.json({ error: "invalid_workspace" }, { status: 400 });
        }
        patch.workspace = w;
      }
    }

    if (!("orderEdits" in patch) && patch.workspace === undefined) {
      return NextResponse.json({ error: "empty_patch" }, { status: 400 });
    }

    const expectedWorkspaceRevision =
      typeof b.expectedWorkspaceRevision === "number" && Number.isFinite(b.expectedWorkspaceRevision) ?
        Math.max(0, Math.floor(b.expectedWorkspaceRevision))
      : undefined;
    const saveGeneration =
      typeof b.saveGeneration === "number" && Number.isFinite(b.saveGeneration) ?
        Math.floor(b.saveGeneration)
      : undefined;

    // 02.12: `orderEdits` pa laukiem - klients sūta tikai mainītos laukus + to bāzi (sk. admin-order-edits-merge).
    const orderEditsBase =
      "orderEdits" in patch && b.orderEditsBase && typeof b.orderEditsBase === "object" ? b.orderEditsBase : undefined;

    const rawWorkspace = b.workspace && typeof b.workspace === "object" ? (b.workspace as Record<string, unknown>) : null;
    const nullClears = rawWorkspace ? extractNullClears(rawWorkspace.sourceBlocks).clears : {};
    const hasNullClears = Object.keys(nullClears).length > 0 || (rawWorkspace ? nullTextFields(rawWorkspace).length > 0 : false);

    const prevDraft = await readOrderDraft(sessionId).catch(() => null);
    const result = await patchOrderDraft(sessionId, patch, {
      expectedWorkspaceRevision,
      saveGeneration,
      // Admina cilne apvienošanā aizstāj svešu tekstu - iepriekšējā versija vienmēr paliek atjaunojama.
      ...(b.keepServerRevision === true || hasNullClears ? { forceRevision: true } : {}),
      ...(hasNullClears ? { clearBlockFields: nullClears } : {}),
      ...(orderEditsBase ? { orderEditsBase } : {}),
    });

    if (!result.ok) {
      const err = result.error;
      if (err === "invalid_session") {
        return NextResponse.json({ error: err }, { status: 400 });
      }
      if (err === "not_found") {
        return NextResponse.json({ error: err }, { status: 404 });
      }
      if (err === "store_disabled") {
        return NextResponse.json({ error: err }, { status: 503 });
      }
      if (err === "store_not_durable") {
        return NextResponse.json({ error: err, durable: false }, { status: 503 });
      }
      if (err === "stale_order_edits") {
        return NextResponse.json({ error: err }, { status: 409 });
      }
      if (err === "stale_revision" || err === "overwrite_blocked") {
        return NextResponse.json(
          { error: err, currentRevision: result.currentRevision, durable: false },
          { status: 409 },
        );
      }
      if (err === "conditional_write_conflict") {
        console.error("[order-draft] PATCH conflict retries exhausted", { sessionId });
        return NextResponse.json({ error: err, ok: false }, { status: 409 });
      }
      if (err === "persistence_verification_failed") {
        return NextResponse.json(
          { error: err, currentRevision: result.currentRevision, durable: false },
          { status: 503 },
        );
      }
      if (err === "invalid_workspace") {
        return NextResponse.json({ error: err }, { status: 400 });
      }
      if (err.startsWith("write_failed")) {
        return NextResponse.json({ error: "write_failed", detail: err }, { status: 503 });
      }
      if (err.startsWith("patch_failed")) {
        return NextResponse.json({ error: "patch_failed", detail: err }, { status: 500 });
      }
      return NextResponse.json({ error: err }, { status: 500 });
    }

    const incomingVin = typeof patch.orderEdits?.vin === "string" ? normalizeVin(patch.orderEdits.vin) : "";
    const prevVin = normalizeVin(prevDraft?.orderEdits?.vin ?? "");
    const vinChanged =
      Boolean(incomingVin) &&
      isValidVin(incomingVin) &&
      !isPlaceholderVin(incomingVin) &&
      shouldStartOrderVinScanOnDraftPatch(prevVin, incomingVin);
    const prevListing = (prevDraft?.orderEdits?.listingUrl ?? "").trim();
    const incomingListing = typeof patch.orderEdits?.listingUrl === "string" ? patch.orderEdits.listingUrl.trim() : prevListing;
    const listingUrl = incomingListing || prevListing || null;
    if (isManualOrderId(sessionId)) {
      // Manuālajam nav Stripe webhook ielases: CSDD un sludinājumu (bez maksas) ielasa, kad tos ieraksta.
      const listingChanged = incomingListing !== prevListing && isPlausibleListingUrl(incomingListing);
      if (vinChanged || listingChanged) {
        after(() =>
          runManualOrderFreeIntake(sessionId, {
            vin: incomingVin || prevVin,
            listingUrl: incomingListing,
            skipVinScan: !vinChanged,
          }).catch((err) => console.error("[order-draft] manual intake:", err)),
        );
      }
    } else if (vinChanged) {
      after(() =>
        runOrderFreeVinScan(sessionId, { vin: incomingVin, listingUrl }).then(
          (r) => console.info("[order-draft] free VIN SCAN", { sessionId, ...r }),
          (err) => console.error("[order-draft] free VIN SCAN:", err),
        ),
      );
    }

    if (patch.orderEdits && "invoiceBuyer" in patch.orderEdits) {
      // Rēķina pircējs mainīts: pārģenerē kešoto PDF (numurs paliek), lai visi lejupielādes ceļi rāda jauno.
      after(() =>
        getOrBuildInvoicePdfForSession(sessionId, { refresh: true }).then(
          () => undefined,
          (err) => console.error("[order-draft] invoice PDF refresh:", err),
        ),
      );
    }

    if (patch.workspace) {
      // Manuāli ievadīti dīlera dati «datu nav» darbam -> statuss «Ielasīts» (BF 27.11, S7; bez naudas kustības).
      after(() => syncDealerJobWithDraftData(sessionId).then(() => undefined));
    }

    // API / aģents (bez revīzijas) atsūtīja "" laukam, kas palika aizpildīts - to pasaka atbildē (notīra ar `null`).
    const notCleared =
      rawWorkspace && expectedWorkspaceRevision === undefined && emptyFieldsNotCleared(rawWorkspace.sourceBlocks, prevDraft?.workspace?.sourceBlocks).length > 0
        ? emptyFieldsNotCleared(rawWorkspace.sourceBlocks, (await readOrderDraft(sessionId).catch(() => null))?.workspace?.sourceBlocks)
        : [];

    return NextResponse.json({
      ok: true,
      ...(notCleared.length > 0 ? { notCleared } : {}),
      updatedAt: result.updatedAt,
      durable: result.durable,
      storageBackend: result.storageBackend,
      workspaceRevision: result.workspaceRevision,
      workspaceChecksum: result.workspaceChecksum,
      writeLatencyMs: result.writeLatencyMs,
      verifyLatencyMs: result.verifyLatencyMs,
      ...("orderEdits" in patch && result.orderEdits ? { orderEdits: result.orderEdits, orderEditsEtag: result.orderEditsEtag } : {}),
    });
  } catch (e) {
    console.error("[order-draft] PATCH", e);
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "server_error", detail: msg }, { status: 500 });
  }
}
