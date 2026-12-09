import "server-only";

import { readUrgentRefundRecord } from "@/lib/urgent-order-store";
import { getCheckoutSessionDetail } from "@/lib/admin-orders";
import { aiAllowsOrder } from "@/lib/admin-ai-access";
import type { OrderDraftState } from "@/lib/admin-order-draft-types";
import { isOrderDraftStorageDurable, readOrderDraft } from "@/lib/admin-order-draft-store";
import { hydrateWorkspaceFromStorage } from "@/lib/admin-source-blocks";
import { safeJsonStringify } from "@/lib/safe-json-stringify";
import type { AdminOrderDetailClientModel } from "@/components/admin/AdminOrderDetailView";
import { toAdminOrderDetailClientModel } from "@/lib/admin-order-detail-client-model";
import { emptyCustomerHistory, type CustomerHistory } from "@/lib/admin-customer-history";
import { loadCustomerHistoryForOrder } from "@/lib/admin-customer-history-load";
import { getAuditResultColor } from "@/lib/admin-audit-result-color-store";
import { upsellListOverlay } from "@/lib/order-upsell";
import { readSessionUpsellDoc, toOfferSnapshot } from "@/lib/order-upsell-store";
import type { AuditResultColor } from "@/lib/admin-audit-result-color";
import { adminPartnerCompanyDisplay } from "@/lib/admin-partner-display";
import { getB2bPartnerById } from "@/lib/b2b-partner-store";
import { oneautoBlockedCountry } from "@/lib/oneauto-region";
import {
  parsePartnerAuditPurposeFromNotes,
  parsePartnerCheckoutLineFromNotes,
  parsePartnerCompanyFromNotes,
  parsePartnerIdFromNotes,
} from "@/lib/b2b-partner-orders";

export type { AdminOrderDetailClientModel };
export { toAdminOrderDetailClientModel };

export type AdminOrderDetailPageLoadSuccess = {
  ok: true;
  sessionId: string;
  order: AdminOrderDetailClientModel;
  serverOrderDraft: Pick<OrderDraftState, "orderEdits" | "autoIngest" | "vinScan" | "vinPlateResolution"> | null;
  serverWorkspaceJson: string | null;
  orderDraftPersistenceEnabled: boolean;
  aiAllowed: boolean;
  customerHistory: CustomerHistory;
  auditResultColor: AuditResultColor | null;
};

export type AdminOrderDetailPageLoadFailure = {
  ok: false;
  sessionId: string;
  phase: "params" | "order" | "draft" | "serialize" | "unknown";
  code?: "not_found";
  message: string;
  detail?: string;
};

export type AdminOrderDetailPageLoadResult =
  | AdminOrderDetailPageLoadSuccess
  | AdminOrderDetailPageLoadFailure;

function buildServerWorkspaceJson(draft: OrderDraftState | null): string | null {
  if (draft?.workspace == null) return null;
  const w = draft.workspace;
  const raw = safeJsonStringify({
    sourceBlocks: w.sourceBlocks,
    iriss: w.iriss,
    apskatesPlāns: w.apskatesPlāns,
    tehniskoRiskuAnalize: w.tehniskoRiskuAnalize,
    cenasAtbilstiba: w.cenasAtbilstiba,
    previewConfirmed: w.previewConfirmed,
    pdfVisibility: w.pdfVisibility,
    pdfBannerInclude: w.pdfBannerInclude,
    manualBanners: w.manualBanners,
    vehicleAiExtraction: w.vehicleAiExtraction,
    vehicleAiExtractionMeta: w.vehicleAiExtractionMeta,
    incidentPhotoGroups: w.incidentPhotoGroups,
    incidentPhotos: w.incidentPhotos,
    ...(w.technicalRiskMap ? { technicalRiskMap: w.technicalRiskMap } : {}),
    ...(w.odometerAnomalyOverrides != null
      ? { odometerAnomalyOverrides: w.odometerAnomalyOverrides }
      : {}),
    ...(w.contradictionFeedback != null ? { contradictionFeedback: w.contradictionFeedback } : {}),
    ...(w.dealerMajorWorkOverrides != null
      ? { dealerMajorWorkOverrides: w.dealerMajorWorkOverrides }
      : {}),
    ...(w.dealerSignals != null ? { dealerSignals: w.dealerSignals } : {}),
    workspaceRevision: draft.workspaceRevision ?? 0,
    workspaceChecksum: draft.workspaceChecksum ?? null,
    savedAt: draft.workspaceSavedAt ?? draft.updatedAt,
  });
  if (!raw) return null;
  const hydrated = hydrateWorkspaceFromStorage(raw);
  if (!hydrated) return null;
  return safeJsonStringify({
    sourceBlocks: hydrated.sourceBlocks,
    iriss: hydrated.iriss,
    apskatesPlāns: hydrated.apskatesPlāns,
    tehniskoRiskuAnalize: hydrated.tehniskoRiskuAnalize,
    cenasAtbilstiba: hydrated.cenasAtbilstiba,
    previewConfirmed: hydrated.previewConfirmed,
    pdfVisibility: hydrated.pdfVisibility,
    pdfBannerInclude: hydrated.pdfBannerInclude,
    manualBanners: hydrated.manualBanners,
    vehicleAiExtraction: hydrated.vehicleAiExtraction,
    vehicleAiExtractionMeta: hydrated.vehicleAiExtractionMeta,
    incidentPhotoGroups: hydrated.incidentPhotoGroups,
    incidentPhotos: hydrated.incidentPhotos,
    ...(hydrated.technicalRiskMap ? { technicalRiskMap: hydrated.technicalRiskMap } : {}),
    ...(hydrated.odometerAnomalyOverrides != null
      ? { odometerAnomalyOverrides: hydrated.odometerAnomalyOverrides }
      : {}),
    ...(hydrated.contradictionFeedback != null ? { contradictionFeedback: hydrated.contradictionFeedback } : {}),
    ...(hydrated.dealerMajorWorkOverrides != null
      ? { dealerMajorWorkOverrides: hydrated.dealerMajorWorkOverrides }
      : {}),
    ...(hydrated.dealerSignals != null ? { dealerSignals: hydrated.dealerSignals } : {}),
    workspaceRevision: draft.workspaceRevision ?? 0,
    workspaceChecksum: draft.workspaceChecksum ?? null,
    savedAt: draft.workspaceSavedAt ?? draft.updatedAt,
  });
}

export async function loadAdminOrderDetailPageData(
  sessionId: string,
): Promise<AdminOrderDetailPageLoadResult> {
  const sid = typeof sessionId === "string" ? sessionId.trim() : "";
  if (!sid) {
    return { ok: false, sessionId: sid || "?", phase: "params", message: "Trūkst pasūtījuma ID" };
  }

  try {
    // Neatkarīgās lasīšanas sāk uzreiz paralēli Stripe pieprasījumam (agrāk – viena pēc otras).
    const draftP = readOrderDraft(sid).then(
      (v) => ({ ok: true as const, v }),
      (e: unknown) => ({ ok: false as const, e }),
    );
    const upsellP = readSessionUpsellDoc(sid).then(
      (v) => ({ ok: true as const, v }),
      (e: unknown) => ({ ok: false as const, e }),
    );
    const colorP = getAuditResultColor(sid).then(
      (v) => ({ ok: true as const, v }),
      (e: unknown) => ({ ok: false as const, e }),
    );
    let order: Awaited<ReturnType<typeof getCheckoutSessionDetail>>;
    try {
      order = await getCheckoutSessionDetail(sid);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return {
        ok: false,
        sessionId: sid,
        phase: "order",
        message: "Neizdevās ielādēt pasūtījumu no Stripe",
        detail: msg.slice(0, 500),
      };
    }

    if (!order) {
      return {
        ok: false,
        sessionId: sid,
        phase: "order",
        code: "not_found",
        message: "Pasūtījums nav atrasts vai nav apmaksāts",
      };
    }

    let serverOrderDraft: OrderDraftState | null = null;
    const draftRes = await draftP;
    if (draftRes.ok) serverOrderDraft = draftRes.v;
    else {
      const e = draftRes.e;
      const msg = e instanceof Error ? e.message : String(e);
      return {
        ok: false,
        sessionId: sid,
        phase: "draft",
        message: "Neizdevās nolasīt servera melnrakstu",
        detail: msg.slice(0, 500),
      };
    }

    const serverWorkspaceJson = buildServerWorkspaceJson(serverOrderDraft);
    const draftEdits = serverOrderDraft?.orderEdits ?? {};
    const mergedNotes = draftEdits.notes || order.notes || "";
    const partnerId = order.partnerId || parsePartnerIdFromNotes(mergedNotes);
    const partnerRecord = partnerId ? await getB2bPartnerById(partnerId).catch(() => null) : null;
    const partnerCompanyName = adminPartnerCompanyDisplay({
      partnerId,
      resolvedName:
        parsePartnerCompanyFromNotes(mergedNotes) || order.companyName?.trim() || partnerRecord?.companyName.trim(),
      partnerLookupAttempted: Boolean(partnerId),
      partnerFound: Boolean(partnerRecord),
    });
    // OneAuto licences 9. p.: RU/BY klientam OneAuto josla rāda «nav pieejams» (serveris arī bloķē).
    const oneautoRegionBlocked = oneautoBlockedCountry({
      billingCountry: order.billingCountry ?? null,
      companyAddress: order.companyAddress ?? null,
      companyReg: order.companyReg ?? null,
      phones: [draftEdits.customerPhone, order.phone, order.customerDetailsPhone],
      partnerCompanyAddress: partnerRecord?.companyAddress ?? null,
      partnerCompanyReg: partnerRecord?.companyReg ?? null,
      partnerPhone: partnerRecord?.phone ?? null,
    });
    const partnerLine = parsePartnerCheckoutLineFromNotes(mergedNotes);
    const partnerAuditPurpose =
      parsePartnerAuditPurposeFromNotes(mergedNotes) ||
      (order.auditPurpose === "client" || order.auditPurpose === "internal" ? order.auditPurpose : null);
    const upsellRes = await upsellP;
    if (!upsellRes.ok) throw upsellRes.e;
    const upsellDoc = upsellRes.v;
    const upsellOverlay = upsellListOverlay(
      upsellDoc
        ? Object.values(upsellDoc.offers)
            .filter((o): o is NonNullable<typeof o> => Boolean(o))
            .map(toOfferSnapshot)
        : [],
    );
    const clientOrder = toAdminOrderDetailClientModel({
      ...(order as unknown as Record<string, unknown>),
      ...(upsellOverlay
        ? { amountTotal: upsellOverlay.targetCents, checkoutLine: upsellOverlay.targetLine }
        : {}),
      ...(partnerLine ? { checkoutLine: partnerLine } : {}),
      ...(partnerId ? { partnerId } : {}),
      ...(partnerCompanyName ? { partnerCompanyName } : {}),
      ...(partnerAuditPurpose ? { partnerAuditPurpose } : {}),
      ...(oneautoRegionBlocked ? { oneautoRegionBlocked } : {}),
      ...(order.urgent && (await readUrgentRefundRecord(sid).catch(() => null))?.status === "refunded"
        ? { urgentRefunded: true }
        : {}),
    });

    let customerHistory = emptyCustomerHistory();
    try {
      customerHistory = await loadCustomerHistoryForOrder({
        sessionId: sid,
        emails: [clientOrder.customerEmail, clientOrder.customerDetailsEmail, draftEdits.customerEmail],
        phones: [clientOrder.phone, clientOrder.customerDetailsPhone, draftEdits.customerPhone],
        amountTotal: clientOrder.amountTotal,
      });
    } catch (e) {
      console.warn("[admin-order-detail] customer history failed", e);
    }

    let auditResultColor: AuditResultColor | null = null;
    const colorRes = await colorP;
    if (colorRes.ok) auditResultColor = colorRes.v;
    else console.warn("[admin-order-detail] audit result color failed", colorRes.e);

    return {
      ok: true,
      sessionId: sid,
      order: clientOrder,
      serverOrderDraft: serverOrderDraft
        ? {
            orderEdits: serverOrderDraft.orderEdits ?? {},
            ...(serverOrderDraft.autoIngest ? { autoIngest: serverOrderDraft.autoIngest } : {}),
            ...(serverOrderDraft.vinScan ? { vinScan: serverOrderDraft.vinScan } : {}),
            ...(serverOrderDraft.vinPlateResolution
              ? { vinPlateResolution: serverOrderDraft.vinPlateResolution }
              : {}),
          }
        : null,
      serverWorkspaceJson,
      orderDraftPersistenceEnabled: isOrderDraftStorageDurable(),
      aiAllowed: aiAllowsOrder(Boolean(order.isDemo)),
      customerHistory,
      auditResultColor,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return {
      ok: false,
      sessionId: sid,
      phase: "unknown",
      message: "Neapstrādāta kļūda ielādējot pasūtījuma lapu",
      detail: msg.slice(0, 500),
    };
  }
}
