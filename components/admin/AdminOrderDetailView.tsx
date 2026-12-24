"use client";

import { AdminUrgentBadge } from "@/components/admin/AdminUrgentBadge";
import { adminPhoneProductLabel } from "@/lib/admin-mobile-ds";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminPdfIncludeToggle } from "@/components/admin/AdminPdfIncludeToggle";
import { defaultPdfVisibilityForOrder, type PdfVisibilitySettings } from "@/lib/pdf-visibility";
import { AdminProvinLucide } from "@/components/admin/AdminProvinLucide";
import { META_ORDER_LUCIDE } from "@/lib/admin-lucide-registry";
import { AdminListingUrlEndAdornment } from "@/components/admin/AdminListingUrlToolbar";
import { AdminSavableTextField } from "@/components/admin/AdminSavableTextField";
import { whatsappPrefillForOrder } from "@/lib/admin-whatsapp-messages";
import { AdminVinCopyButton, AdminVinServiceLinkRow } from "@/components/admin/AdminVinClipboardAndLinks";
import { AdminVinNotSeventeenFlag } from "@/components/admin/AdminVinNotSeventeenFlag";
import { sanitizeVinInput } from "@/lib/order-field-validation";
import { AdminVinHandoffBinder } from "@/components/admin/AdminVinHandoffBinder";
import { AdminCollapsibleShell } from "@/components/admin/AdminCollapsibleShell";
import { AdminCollapsedMenuButton } from "@/components/admin/AdminCollapsedMenuButton";
import { OrderDetailWorkspace } from "@/components/admin/OrderDetailWorkspace";
import { AdminCustomerCard } from "@/components/admin/AdminCustomerCard";
import { AdminCustomerHistoryPanel } from "@/components/admin/AdminCustomerHistoryPanel";
import { AdminOrderVinHistoryPanel } from "@/components/admin/AdminOrderVinHistoryPanel";
import { ClientHydrationGate } from "@/components/admin/ClientHydrationGate";
import { formatMoneyEur } from "@/lib/format-money";
import { reportPurposeAdminLabel, type ReportPurpose } from "@/lib/report-purpose";
import { isMiniHighlightAdminOrder, paidProductLabel } from "@/lib/admin-customer-identity";
import { b2bPaidServiceLabelLv } from "@/lib/b2b-paid-service-label";
import { b2bChosenReportLangLabel } from "@/lib/b2b-report-lang-lock";
import { AdminManualOrderPaymentPanel } from "@/components/admin/AdminManualOrderPaymentPanel";
import type { ClientLangStoredSignals } from "@/lib/client-lang-detect";
import { AdminOrderUpsellPanel } from "@/components/admin/AdminOrderUpsellPanel";
import {
  isPartnerVinAdminOrder,
  PARTNER_VIN_AMOUNT_LABEL_LV,
  partnerAuditPurposeLabelLv,
} from "@/lib/b2b-partner-orders";
import { formatOrderTimestampSec } from "@/lib/format-order-datetime";
import { SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS } from "@/lib/admin-source-blocks";
import type { OrderDraftState } from "@/lib/admin-order-draft-types";
import { stripHeardAboutFromClientNotes } from "@/lib/stripe-session";
import type { CustomerHistory } from "@/lib/admin-customer-history";
import { pickOrderEditsForHydration, serializeOrderEditsForLocalStorage } from "@/lib/admin-order-edits-persist";
import { diffOrderEditsForPatch, rebaseLocalOrderEdits, type OrderEditsTextField } from "@/lib/admin-order-edits-merge";
import type { OrderDraftOrderEdits } from "@/lib/admin-order-draft-types";
import { ORDER_DRAFT_SERVER_UPDATED_EVENT, type OrderDraftServerUpdatedDetail } from "@/lib/admin-bg-jobs-client";
import { AdminAuditResultColorControl } from "@/components/admin/AdminAuditResultColorControl";
import { AdminOrderNoteChip, useAdminOrderNote } from "@/components/admin/AdminOrderNote";
import { AdminReviewAskPanel } from "@/components/admin/AdminReviewAskPanel";
import { cx, iosStyles, Row } from "@/components/admin/ios/ui";
import { IOS_OVERVIEW, IosSub, IosSubpagesProvider, useIosSubpages } from "@/components/admin/ios/subpages";
import { OrderDeadlineRow, OrderResultRow, type OrderPhoneItem } from "@/components/admin/mobile/OrderPhoneOverview";
import { orderAdminNoteOneLine } from "@/lib/order-admin-note";
import "@/components/admin/ios/legacy.css";
import { useAdminMobileViewport } from "@/components/admin/useAdminMobileViewport";
import { AdminCheckThisRegTaskCard } from "@/components/admin/AdminCheckThisRegTask";
import { AdminPartnerArchivePdfButton } from "@/components/admin/AdminPartnerArchivePdfButton";
import type { AuditResultColor } from "@/lib/admin-audit-result-color";
import { AdminAuditSlaOrderBanner } from "@/components/admin/AdminAuditSlaWarningBanner";
import { orderPreparationWindowMs } from "@/lib/admin-audit-deadline";
import { AdminOrderVinPlateResolutionBanner } from "@/components/admin/AdminOrderVinPlateResolutionBanner";
import { orderVinPlateResolutionIsFailed } from "@/lib/order-vin-plate-resolution";
import { AD_CHANNEL_LABELS_LV, isAdChannel } from "@/lib/ad-attribution";
import {
  adminNotesEditorValue,
  adminNotesFromEditor,
  adminPaymentStatusLv,
  splitOrderNotesForAdmin,
} from "@/lib/admin-order-meta-view";

export function AdminOrderAttributionLines({
  attribution,
}: {
  attribution?: AdminOrderDetailClientModel["attribution"];
}) {
  if (!attribution) {
    return (
      <p className="px-0.5 text-[11px] text-[var(--color-provin-muted)]">
        Reklāmas avots: <span className="font-medium text-[var(--color-apple-text)]">nav datu</span>
        <span className="ml-1.5 text-[10px]">(tikai jaunie pasūtījumi pēc piekrišanas)</span>
      </p>
    );
  }
  const channelLabel =
    attribution.channel && isAdChannel(attribution.channel)
      ? AD_CHANNEL_LABELS_LV[attribution.channel]
      : attribution.channel || "nav datu";
  return (
    <div className="space-y-0.5 px-0.5 text-[11px] text-[var(--color-provin-muted)]">
      <p>
        Reklāmas avots: <span className="font-medium text-[var(--color-apple-text)]">{channelLabel}</span>
        {attribution.campaign ? ` · kampaņa ${attribution.campaign}` : ""}
        {attribution.term ? ` · atslēgvārds ${attribution.term}` : ""}
        {attribution.content ? ` · Reklāma (utm_content) ${attribution.content}` : ""}
      </p>
      <p className="break-all">
        Pirmā lapa: {attribution.firstLanding || "nav datu"}
      </p>
      <p className="break-all">
        Pēdējā lapa: {attribution.lastLanding || attribution.landing || "nav datu"}
      </p>
    </div>
  );
}

/** Servera pasūtījums, serializējams uz klientu (bez server-only importiem). */
export type AdminOrderDetailClientModel = {
  id: string;
  created: number;
  amountTotal: number | null;
  currency: string | null;
  paymentStatus: string;
  customerEmail: string | null;
  customerDetailsEmail: string | null;
  phone: string | null;
  customerDetailsPhone: string | null;
  customerName: string | null;
  contactMethod: string | null;
  vin: string | null;
  listingUrl: string | null;
  notes: string | null;
  /** Iekšēji: kur klients uzzināja par PROVIN. Nav PDF. */
  heardAbout?: string | null;
  /** Dīlera dati: klienta atbilde «Kāpēc pārbaudi šo auto?». Vecākiem pasūtījumiem nav. */
  reportPurpose?: ReportPurpose;
  /** Jauns pasūtījums: first-party avots. Veciem: nav datu. */
  attribution?: {
    channel: string | null;
    campaign: string | null;
    term: string | null;
    content: string | null;
    firstLanding: string | null;
    lastLanding: string | null;
    landing: string | null;
  } | null;
  internalComment?: string | null;
  attachments?: { label: string; fileName: string }[];
  isDemo?: boolean;
  /** Admin panelī manuāli izveidots pasūtījums (ne no Stripe). */
  isManual?: boolean;
  fulfillment?: string | null;
  partnerId?: string | null;
  partnerCompanyName?: string | null;
  partnerAuditPurpose?: "client" | "internal" | null;
  /** OneAuto licences 9. p.: RU/BY klients - OneAuto netiek izsaukts. */
  oneautoRegionBlocked?: "RU" | "BY" | null;
  /** Stripe `metadata.checkout_line` — MINI vs AUDITS PDF nosaukumam. */
  checkoutLine?: string | null;
  /** «Steidzami» piepirkums: solītais termiņš (ISO), fiksēts pasūtījuma brīdī. */
  urgentDeadlineIso?: string;
  /** Piemaksa atmaksāta automātiski. */
  urgentRefunded?: boolean;
  /** Stripe `session.locale` - vietnes valoda pasūtot (klienta PDF / e-pastu noklusētā valoda). */
  locale?: string | null;
  /** Latvijas signāli klienta valodai (valstu kodi, numurzīme). */
  clientLangSignals?: ClientLangStoredSignals | null;
  selectBrandModel?: string | null;
  selectProductionYearsDpf?: string | null;
  selectPlannedBudget?: string | null;
  selectEngineType?: string | null;
  selectTransmission?: string | null;
  selectMaxMileage?: string | null;
  selectExteriorColor?: string | null;
  selectInteriorMaterial?: string | null;
  selectRequiredEquipment?: string | null;
  selectDesiredEquipment?: string | null;
  /** Stripe atmaksa / strīds (piem. „Atmaksāts”, „Strīds”). */
  paymentAdjustmentLabel?: string | null;
  /** Rēķins izrakstīts pirms atmaksas/strīda: kredītrēķins vēl jāveido. */
  invoiceNeedsCreditNote?: boolean;
  /** Pilnībā atmaksāts vai zaudēts strīds (isAdminOrderInactive) - termiņa vietā statuss. */
  fullyReversed?: boolean;
};

type OrderEdits = {
  vin?: string;
  listingUrl?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  contactMethod?: string;
  notes?: string;
  internalComment?: string;
  mileageComment?: string;
  sourcesComparisonComment?: string;
};

function orderEditsFromServerDraft(serverOrderDraft: Pick<OrderDraftState, "orderEdits"> | null): OrderEdits {
  const picked = pickOrderEditsForHydration(serverOrderDraft, null);
  return {
    ...(typeof picked.vin === "string" ? { vin: picked.vin } : {}),
    ...(typeof picked.listingUrl === "string" ? { listingUrl: picked.listingUrl } : {}),
    ...(typeof picked.customerName === "string" ? { customerName: picked.customerName } : {}),
    ...(typeof picked.customerEmail === "string" ? { customerEmail: picked.customerEmail } : {}),
    ...(typeof picked.customerPhone === "string" ? { customerPhone: picked.customerPhone } : {}),
    ...(typeof picked.contactMethod === "string" ? { contactMethod: picked.contactMethod } : {}),
    ...(typeof picked.notes === "string" ? { notes: picked.notes } : {}),
    ...(typeof picked.internalComment === "string" ? { internalComment: picked.internalComment } : {}),
    ...(typeof picked.mileageComment === "string" ? { mileageComment: picked.mileageComment } : {}),
    ...(typeof picked.sourcesComparisonComment === "string"
      ? { sourcesComparisonComment: picked.sourcesComparisonComment }
      : {}),
  };
}

/** Lapas pārvaldītie `orderEdits` lauki (pārējos - valoda, piezīme - saglabā atsevišķi). */
const VIEW_ORDER_EDITS_FIELDS: readonly OrderEditsTextField[] = [
  "vin",
  "listingUrl",
  "customerName",
  "customerEmail",
  "customerPhone",
  "contactMethod",
  "notes",
  "internalComment",
  "mileageComment",
  "sourcesComparisonComment",
];

function storageKeyOrderEdits(sessionId: string) {
  return `provin-admin-order-edits-v1-${sessionId}`;
}

function editFieldStr(v: string | undefined | null): string {
  return typeof v === "string" ? v : "";
}

type AdminOrderDetailViewProps = {
  order: AdminOrderDetailClientModel;
  serverOrderDraft: Pick<OrderDraftState, "orderEdits" | "autoIngest" | "vinScan" | "vinPlateResolution"> | null;
  serverWorkspaceJson: string | null;
  orderDraftPersistenceEnabled: boolean;
  aiAllowed: boolean;
  customerHistory: CustomerHistory | null;
  auditResultColor?: AuditResultColor | null;
};

export function AdminOrderDetailView(props: AdminOrderDetailViewProps) {
  const phone = useAdminMobileViewport();
  return (
    <IosSubpagesProvider enabled={phone}>
      <AdminOrderDetailBody {...props} phone={phone} />
    </IosSubpagesProvider>
  );
}

function AdminOrderDetailBody({
  phone,
  order,
  serverOrderDraft,
  serverWorkspaceJson,
  orderDraftPersistenceEnabled,
  aiAllowed,
  customerHistory,
  auditResultColor = null,
}: AdminOrderDetailViewProps & { phone: boolean }) {
  const [edits, setEdits] = useState<OrderEdits>(() => orderEditsFromServerDraft(serverOrderDraft));
  /** Iekšēja piezīme (makets B 27.11) - saglabājas atsevišķi, nav `edits` (nekad PDF / klientam). */
  const [adminNote, setAdminNote, adminNoteStatus] = useAdminOrderNote(
    order.id,
    serverOrderDraft?.orderEdits?.adminNote ?? null,
    orderDraftPersistenceEnabled && !order.isDemo,
  );
  const [hydrated, setHydrated] = useState(false);
  const [vinCopyFlash, setVinCopyFlash] = useState(false);
  const [listingCopyFlash, setListingCopyFlash] = useState(false);
  const [orderEditsAutosaveFlash, setOrderEditsAutosaveFlash] = useState(false);
  const [orderEditsSaveServerOk, setOrderEditsSaveServerOk] = useState(true);
  const skipOrderEditsAutosaveFlash = useRef(true);
  const editsRef = useRef(edits);
  editsRef.current = edits;
  /**
   * Pēdējais zināmais servera `orderEdits` stāvoklis. 02.12: serverim sūta TIKAI laukus, kas atšķiras no tā
   * (+ bāzi), lai fona AI darba ierakstītais lauks (nobraukuma komentārs u.c.) netiktu pārrakstīts ar veco vērtību.
   */
  const lastServerEditsRef = useRef<OrderDraftOrderEdits>({});
  const [pdfVisibility, setPdfVisibility] = useState<PdfVisibilitySettings>(() =>
    defaultPdfVisibilityForOrder({
      checkoutLine: order.checkoutLine,
      amountTotalCents: order.amountTotal,
      partnerId: order.partnerId,
      notes: order.notes,
    }),
  );
  const patchPdfVisibility = useCallback((patch: Partial<PdfVisibilitySettings>) => {
    setPdfVisibility((prev) => ({ ...prev, ...patch }));
  }, []);
  const [adminDark, setAdminDark] = useState(false);

  /**
   * Hidrācija tikai jaunas sesijas ID gadījumā. `serverOrderDraft` apzināti nav atkarībās:
   * `router.refresh()` atjauninātu props un pārrakstītu `edits` ar vecāku melnrakstu (race ar autosaglabāšanu),
   * kas var „nozagt” pēdējo VIN rakstzīmi.
   */
  useEffect(() => {
    const key = storageKeyOrderEdits(order.id);
    let localRaw: string | null = null;
    try {
      localRaw = localStorage.getItem(key);
    } catch {
      /* ignore */
    }
    const picked = pickOrderEditsForHydration(serverOrderDraft, localRaw);
    // Servera stāvoklis: ja lokālais = serveris, atverot neko nesūta; ja lokāli ir jaunāks - sūta (tikai mainītos laukus).
    lastServerEditsRef.current = { ...(serverOrderDraft?.orderEdits ?? {}) };
    setEdits({
      ...(typeof picked.vin === "string" ? { vin: picked.vin } : {}),
      ...(typeof picked.listingUrl === "string" ? { listingUrl: picked.listingUrl } : {}),
      ...(typeof picked.customerName === "string" ? { customerName: picked.customerName } : {}),
      ...(typeof picked.customerEmail === "string" ? { customerEmail: picked.customerEmail } : {}),
      ...(typeof picked.customerPhone === "string" ? { customerPhone: picked.customerPhone } : {}),
      ...(typeof picked.contactMethod === "string" ? { contactMethod: picked.contactMethod } : {}),
      ...(typeof picked.notes === "string" ? { notes: picked.notes } : {}),
      ...(typeof picked.internalComment === "string" ? { internalComment: picked.internalComment } : {}),
      ...(typeof picked.mileageComment === "string" ? { mileageComment: picked.mileageComment } : {}),
      ...(typeof picked.sourcesComparisonComment === "string"
        ? { sourcesComparisonComment: picked.sourcesComparisonComment }
        : {}),
    });
    try {
      localStorage.setItem(key, serializeOrderEditsForLocalStorage(picked, lastServerEditsRef.current));
    } catch {
      /* quota */
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- skat. komentāru augšā (`serverOrderDraft` + refresh)
  }, [order.id]);

  useEffect(() => {
    skipOrderEditsAutosaveFlash.current = true;
  }, [order.id]);

  useEffect(() => {
    try {
      const s = localStorage.getItem("provin-admin-dark");
      if (s === "1") setAdminDark(true);
      else if (s === "0") setAdminDark(false);
      else setAdminDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
    } catch {
      setAdminDark(false);
    }
  }, []);

  /**
   * 02.12: sūta tikai mainītos laukus + bāzi (serveris apvieno pa laukiem). Atbildē - apvienotie servera lauki:
   * lauki, ko šī lapa nav mainījusi (piem. fona AI darbs ierakstīja), tiek pieņemti.
   */
  const sendOrderEditsPatch = useCallback(
    async (opts: { keepalive?: boolean } = {}): Promise<boolean> => {
      if (!orderDraftPersistenceEnabled) return true;
      const prevServer = lastServerEditsRef.current;
      const sent = editsRef.current;
      const diff = diffOrderEditsForPatch(sent, prevServer);
      if (!diff.changed) return true;
      try {
        const res = await fetch("/api/admin/order-draft", {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          keepalive: opts.keepalive ?? true,
          body: JSON.stringify({ sessionId: order.id, orderEdits: diff.patch, orderEditsBase: diff.base }),
        });
        if (!res.ok) return false;
        const data = (await res.json().catch(() => ({}))) as { orderEdits?: OrderDraftOrderEdits };
        const server = data.orderEdits && typeof data.orderEdits === "object" ? data.orderEdits : null;
        // Nosūtītās vērtības = zināmais servera stāvoklis (serveris tās var nedaudz attīrīt - nesūtām atkārtoti).
        lastServerEditsRef.current = { ...prevServer, ...(server ?? {}), ...diff.patch };
        if (server) {
          const others = VIEW_ORDER_EDITS_FIELDS.filter((f) => !(f in diff.patch));
          const { adopted } = rebaseLocalOrderEdits(editsRef.current, prevServer, server, others);
          if (adopted.length > 0) {
            setEdits((cur) => rebaseLocalOrderEdits(cur, prevServer, server, adopted).next);
          }
        }
        return true;
      } catch {
        return false;
      }
    },
    [order.id, orderDraftPersistenceEnabled],
  );

  /** Fona AI darbam: pirms sākuma saglabā `orderEdits` (serveris lauka maiņu pārbauda pret saglabāto). */
  const flushOrderEditsNow = useCallback(() => sendOrderEditsPatch({ keepalive: false }), [sendOrderEditsPatch]);

  /** Vai serverī ir jaunāks lauks, ko šī lapa nav mainījusi (sūtāmā PDF svaiguma pārbaude). */
  const serverOrderEditsNewer = useCallback(
    (server: OrderDraftOrderEdits) =>
      rebaseLocalOrderEdits(editsRef.current, lastServerEditsRef.current, server, VIEW_ORDER_EDITS_FIELDS).adopted.length > 0,
    [],
  );

  /** Ielādē servera `orderEdits` un pieņem laukus, ko lapa nav mainījusi. `false` - neizdevās. */
  const pullServerOrderEdits = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch(`/api/admin/order-draft?sessionId=${encodeURIComponent(order.id)}&workspace=1`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return false;
      const data = (await res.json().catch(() => ({}))) as { orderEdits?: OrderDraftOrderEdits };
      if (!data.orderEdits || typeof data.orderEdits !== "object") return false;
      const server = data.orderEdits;
      const prevServer = lastServerEditsRef.current;
      lastServerEditsRef.current = { ...server };
      const { adopted } = rebaseLocalOrderEdits(editsRef.current, prevServer, server, VIEW_ORDER_EDITS_FIELDS);
      if (adopted.length > 0) setEdits((cur) => rebaseLocalOrderEdits(cur, prevServer, server, adopted).next);
      return true;
    } catch {
      return false; // nākamais notikums / saglabāšana
    }
  }, [order.id]);

  /** 02.12: fona darbs ierakstīja melnrakstā. */
  useEffect(() => {
    if (!orderDraftPersistenceEnabled) return;
    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<OrderDraftServerUpdatedDetail>).detail;
      if (detail?.sessionId === order.id) void pullServerOrderEdits();
    };
    window.addEventListener(ORDER_DRAFT_SERVER_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(ORDER_DRAFT_SERVER_UPDATED_EVENT, onUpdated);
  }, [order.id, orderDraftPersistenceEnabled, pullServerOrderEdits]);

  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          localStorage.setItem(storageKeyOrderEdits(order.id), serializeOrderEditsForLocalStorage(edits, lastServerEditsRef.current));
        } catch {
          /* quota */
        }
        const srvOk = await sendOrderEditsPatch();
        if (skipOrderEditsAutosaveFlash.current) {
          skipOrderEditsAutosaveFlash.current = false;
        } else {
          setOrderEditsSaveServerOk(srvOk);
          setOrderEditsAutosaveFlash(true);
        }
      })();
    }, 800);
    return () => {
      window.clearTimeout(t);
      try {
        localStorage.setItem(
          storageKeyOrderEdits(order.id),
          serializeOrderEditsForLocalStorage(editsRef.current, lastServerEditsRef.current),
        );
      } catch {
        /* quota */
      }
      // Servera flush aizejot - atsevišķā efektā zemāk (tikai, ja ir nenosūtītas izmaiņas), ne pie katras izmaiņas.
    };
  }, [edits, hydrated, order.id, sendOrderEditsPatch]);

  useEffect(() => {
    if (!orderEditsAutosaveFlash) return;
    const u = window.setTimeout(() => setOrderEditsAutosaveFlash(false), 1400);
    return () => window.clearTimeout(u);
  }, [orderEditsAutosaveFlash]);

  const persistEdits = useCallback((patch: Partial<OrderEdits>) => {
    setEdits((prev) => ({ ...prev, ...patch }));
  }, []);

  const flushOrderEditsToStorage = useCallback(() => {
    try {
      localStorage.setItem(
        storageKeyOrderEdits(order.id),
        serializeOrderEditsForLocalStorage(editsRef.current, lastServerEditsRef.current),
      );
    } catch {
      /* quota */
    }
  }, [order.id]);

  useEffect(() => {
    const onLeave = () => flushOrderEditsToStorage();
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("pagehide", onLeave);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [flushOrderEditsToStorage]);

  /** SPA navigācija — saglabāt orderEdits (kopsavilkuma lauki u.c.) pirms komponenta noņemšanas. */
  useEffect(() => {
    return () => {
      try {
        localStorage.setItem(
          storageKeyOrderEdits(order.id),
          serializeOrderEditsForLocalStorage(editsRef.current, lastServerEditsRef.current),
        );
      } catch {
        /* quota */
      }
      // Tikai mainītie lauki + bāze (02.12) - fona darba ierakstītie lauki netiek pārrakstīti.
      void sendOrderEditsPatch({ keepalive: true });
    };
  }, [order.id, sendOrderEditsPatch]);

  const formatOrderCreated = (createdSec: number): string => formatOrderTimestampSec(createdSec);

  const vinPlateResolutionFailed = orderVinPlateResolutionIsFailed(serverOrderDraft?.vinPlateResolution);
  const mergedVin =
    edits.vin !== undefined
      ? editFieldStr(edits.vin)
      : vinPlateResolutionFailed
        ? ""
        : editFieldStr(order.vin);
  const mergedListing = edits.listingUrl !== undefined ? editFieldStr(edits.listingUrl) : editFieldStr(order.listingUrl);
  const mergedCustomerName = edits.customerName !== undefined ? editFieldStr(edits.customerName) : editFieldStr(order.customerName);
  const mergedCustomerEmail =
    edits.customerEmail !== undefined
      ? editFieldStr(edits.customerEmail)
      : editFieldStr(order.customerEmail ?? order.customerDetailsEmail);
  const mergedCustomerPhone =
    edits.customerPhone !== undefined
      ? editFieldStr(edits.customerPhone)
      : editFieldStr(order.phone ?? order.customerDetailsPhone);
  const mergedContactMethod = edits.contactMethod !== undefined ? editFieldStr(edits.contactMethod) : editFieldStr(order.contactMethod);
  const mergedNotes =
    stripHeardAboutFromClientNotes(
      edits.notes !== undefined ? editFieldStr(edits.notes) : editFieldStr(order.notes),
    ) ?? "";
  const mergedInternalComment =
    edits.internalComment !== undefined ? editFieldStr(edits.internalComment) : editFieldStr(order.internalComment);
  const mergedMileageComment =
    edits.mileageComment !== undefined ? editFieldStr(edits.mileageComment) : "";
  const mergedSourcesComparisonComment =
    edits.sourcesComparisonComment !== undefined ? editFieldStr(edits.sourcesComparisonComment) : "";

  const isPartnerVin = isPartnerVinAdminOrder({
    isManual: order.isManual,
    fulfillment: order.fulfillment,
    checkoutLine: order.checkoutLine,
    vin: mergedVin,
    partnerId: order.partnerId,
    notes: mergedNotes,
  });
  const partnerPaidLabel = b2bPaidServiceLabelLv({ notes: mergedNotes, checkoutLine: order.checkoutLine });
  /** 02.12 (6): komentāra laukā tikai klienta teksts; servera atzīmes - «Tehniskie dati» pie maksājuma. */
  const notesView = splitOrderNotesForAdmin(mergedNotes);
  const notesHaveTechnical = notesView.technical.length > 0;
  const partnerReportLangLabel = b2bChosenReportLangLabel(mergedNotes);

  const orderFieldResetKey = `${order.id}-${hydrated ? 1 : 0}`;

  /** Levitējošs meta bloks — caurspīdīgs, bez rāmja. */
  const metaAccordionShellClass =
    "rounded-xl border-0 bg-transparent shadow-[0_2px_22px_rgba(15,23,42,0.055)]";
  const sectionTitle = `font-medium uppercase tracking-wide text-[var(--color-provin-muted)] ${SOURCE_BLOCK_ADMIN_TITLE_SIZE_CLASS}`;
  const metaValue = "text-[11px] text-[var(--color-apple-text)]";

  const dashboardSlot = (
    <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 sm:gap-4" data-ios-wrap="">
      <div className="flex min-w-0 flex-col gap-3" data-ios-wrap="">
        <IosSub as="section" sub="klienta-komentars" id="admin-order-section-komentars" className="min-w-0">
          <AdminCollapsibleShell
            sessionId={order.id}
            blockId="meta-notes"
            className={metaAccordionShellClass}
            header={
              <h2 className={`${sectionTitle} flex flex-wrap items-center gap-x-2 gap-y-0 px-2 py-2`}>
                <AdminProvinLucide icon={META_ORDER_LUCIDE.notes} />
                <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0">
                  <span>Klienta komentārs</span>
                  {orderEditsAutosaveFlash ? (
                    <span
                      className={`text-[10px] font-semibold normal-case tracking-normal ${
                        orderDraftPersistenceEnabled && !orderEditsSaveServerOk ? "text-amber-800" : "text-emerald-700"
                      }`}
                      role="status"
                    >
                      {!orderDraftPersistenceEnabled
                        ? "Saglabāts"
                        : orderEditsSaveServerOk
                          ? "Saglabāts serverī"
                          : "Saglabāts lokāli (serveris nav pieejams)"}
                    </span>
                  ) : null}
                </span>
              </h2>
            }
            headerActions={
              <AdminPdfIncludeToggle
                checked={pdfVisibility.notes}
                onChange={(next) => patchPdfVisibility({ notes: next })}
              />
            }
          >
            <div className="space-y-1 px-2 pb-2">
              <div className="mt-0">
                <AdminSavableTextField
                  id="edit-notes"
                  value={adminNotesEditorValue(mergedNotes, edits.notes !== undefined)}
                  onChange={(v) => persistEdits({ notes: adminNotesFromEditor(mergedNotes, v) })}
                  placeholder="Klienta ziņojums…"
                  multiline
                  multilineRich
                  compact
                  hideToolbar
                  minHeightClass="min-h-[56px]"
                  resetVersion={orderFieldResetKey}
                />
              </div>
              {order.reportPurpose ? (
                <p className="px-0.5 text-[11px] text-[var(--color-provin-muted)]" data-report-purpose={order.reportPurpose}>
                  Kāpēc pārbauda:{" "}
                  <span className="font-medium text-[var(--color-apple-text)]">{reportPurposeAdminLabel(order.reportPurpose)}</span>
                </p>
              ) : null}
              {order.heardAbout?.trim() ? (
                <p className="px-0.5 text-[11px] text-[var(--color-provin-muted)]">
                  Kur uzzināja: <span className="font-medium text-[var(--color-apple-text)]">{order.heardAbout.trim()}</span>
                  <span className="ml-1.5 text-[10px]">(tikai admin, nav PDF)</span>
                </p>
              ) : null}
              <AdminOrderAttributionLines attribution={order.attribution} />
            </div>
          </AdminCollapsibleShell>
        </IosSub>

        <IosSub sub="vesture" className="min-w-0 space-y-2">
          <AdminOrderVinHistoryPanel sessionId={order.id} vin={mergedVin} listingUrl={mergedListing} />
          <AdminCustomerHistoryPanel
            sessionId={order.id}
            history={customerHistory}
            shellClassName={metaAccordionShellClass}
          />
        </IosSub>

        <IosSub as="section" sub="maksajums" id="admin-order-section-maksajums" className="min-w-0">
            <AdminCollapsibleShell
              sessionId={order.id}
              blockId="meta-payment"
              className={metaAccordionShellClass}
              header={
                <h2 className={`${sectionTitle} flex flex-wrap items-center gap-x-2 gap-y-0 px-2 py-2`}>
                  <AdminProvinLucide icon={META_ORDER_LUCIDE.payment} />
                  Maksājums
                </h2>
              }
              headerActions={
                <AdminPdfIncludeToggle
                  checked={pdfVisibility.payment}
                  onChange={(next) => patchPdfVisibility({ payment: next })}
                />
              }
            >
              <div className="space-y-1 px-2 pb-2">
                {/* 02.12 (5): summa · laiks · statuss · rēķins vienā rindā, statuss latviski. */}
                <p className={`${metaValue} flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5`} data-admin-payment-row>
                  <span className="font-medium tabular-nums">
                    {isPartnerVin ? (
                      PARTNER_VIN_AMOUNT_LABEL_LV
                    ) : (
                      <ClientHydrationGate>{() => formatMoneyEur(order.amountTotal, order.currency)}</ClientHydrationGate>
                    )}
                  </span>
                  <span className="text-[var(--color-provin-muted)]" aria-hidden>·</span>
                  <span className="tabular-nums">
                    <ClientHydrationGate>{() => formatOrderCreated(order.created)}</ClientHydrationGate>
                  </span>
                  {isPartnerVin ? null : (
                    <>
                      <span className="text-[var(--color-provin-muted)]" aria-hidden>·</span>
                      <span>{adminPaymentStatusLv(order.paymentStatus)}</span>
                    </>
                  )}
                  {order.paymentAdjustmentLabel ? (
                    <span className="font-semibold text-[#c62828]">{order.paymentAdjustmentLabel}</span>
                  ) : null}
                  {order.urgentDeadlineIso ? (
                    <AdminUrgentBadge deadlineIso={order.urgentDeadlineIso} refunded={order.urgentRefunded} />
                  ) : null}
                  {order.paymentStatus === "paid" && order.amountTotal != null && !isPartnerVin ? (
                    <>
                      <span className="text-[var(--color-provin-muted)]" aria-hidden>·</span>
                      <a
                        href={`/api/admin/invoice/${encodeURIComponent(order.id)}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-nav-link font-medium text-[var(--color-apple-text)] underline decoration-[#d1d1d6] underline-offset-2"
                      >
                        Rēķins PDF ↗
                      </a>
                      {order.invoiceNeedsCreditNote ? (
                        <span className="text-[12px] text-[#c62828]">Vajag kredītrēķinu</span>
                      ) : null}
                    </>
                  ) : null}
                </p>
                {notesHaveTechnical ? (
                  <details className="text-[11px] text-[var(--color-provin-muted)]" data-admin-order-technical>
                    <summary className="cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden">
                      Tehniskie dati ›
                    </summary>
                    <ul className="mt-1 space-y-0.5 break-all font-mono text-[10.5px] text-[var(--color-apple-text)]">
                      {notesView.technical.map((t, i) => (
                        <li key={`${i}-${t}`}>{t}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            </AdminCollapsibleShell>
          </IosSub>
      </div>

      <div className="flex min-w-0 flex-col gap-3" data-ios-wrap="">
          <IosSub as="section" sub="klients" id="admin-order-section-klienta" className="min-w-0">
            <AdminCollapsibleShell
              sessionId={order.id}
              blockId="meta-client"
              className={metaAccordionShellClass}
              header={
                <h2 className={`${sectionTitle} flex flex-wrap items-center gap-x-2 gap-y-0 px-2 py-2`}>
                  <AdminProvinLucide icon={META_ORDER_LUCIDE.client} />
                  Klients
                </h2>
              }
              headerActions={
                <AdminPdfIncludeToggle
                  checked={pdfVisibility.client}
                  onChange={(next) => patchPdfVisibility({ client: next })}
                />
              }
            >
              <div className="space-y-1">
                <AdminCustomerCard
                  history={customerHistory}
                  name={mergedCustomerName}
                  email={mergedCustomerEmail}
                  phone={mergedCustomerPhone}
                  contactMethod={mergedContactMethod}
                  onName={(v) => persistEdits({ customerName: v })}
                  onEmail={(v) => persistEdits({ customerEmail: v })}
                  onPhone={(v) => persistEdits({ customerPhone: v })}
                  onContactMethod={(v) => persistEdits({ contactMethod: v })}
                  whatsappPrefill={whatsappPrefillForOrder({
                    checkoutLine: order.checkoutLine,
                    amountTotalCents: order.amountTotal,
                    vin: mergedVin,
                  })}
                  resetVersion={orderFieldResetKey}
                />
                <div
                  id={`admin-portfolio-slot-${order.id}`}
                  className="min-h-0 min-w-0 rounded-md px-2 has-[*]:bg-white/70 has-[*]:ring-1 has-[*]:ring-slate-200/70"
                />
              </div>
            </AdminCollapsibleShell>
          </IosSub>

          <IosSub as="section" sub="auto" id="admin-order-section-transports" className="min-w-0">
            <AdminCollapsibleShell
              sessionId={order.id}
              blockId="meta-vehicle"
              className={metaAccordionShellClass}
              header={
                <h2 className={`${sectionTitle} flex flex-wrap items-center gap-x-2 gap-y-0 px-2 py-2`}>
                  <AdminProvinLucide icon={META_ORDER_LUCIDE.vehicle} />
                  <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0">
                    <span>Transportlīdzeklis un sludinājums</span>
                    {orderEditsAutosaveFlash ? (
                      <span
                        className={`text-[10px] font-semibold normal-case tracking-normal ${
                          orderDraftPersistenceEnabled && !orderEditsSaveServerOk ? "text-amber-800" : "text-emerald-700"
                        }`}
                        role="status"
                      >
                        {!orderDraftPersistenceEnabled
                          ? "Saglabāts"
                          : orderEditsSaveServerOk
                            ? "Saglabāts serverī"
                            : "Saglabāts lokāli (serveris nav pieejams)"}
                      </span>
                    ) : null}
                  </span>
                </h2>
              }
              headerActions={
                <AdminPdfIncludeToggle
                  checked={pdfVisibility.vehicle}
                  onChange={(next) => patchPdfVisibility({ vehicle: next })}
                />
              }
            >
              <div className="space-y-1 px-2 pb-2">
            <AdminOrderVinPlateResolutionBanner
              sessionId={order.id}
              resolution={serverOrderDraft?.vinPlateResolution}
              licensePlate={serverOrderDraft?.orderEdits?.licensePlate}
            />
            <div className="mt-0 flex min-h-0 min-w-0 max-w-full flex-col gap-2">
              <div
                className={`min-w-0 max-w-full overflow-hidden rounded-md px-0.5 py-0.5 transition-[box-shadow,background-color] duration-500 ease-out ${
                  vinCopyFlash
                    ? "bg-emerald-50/90 shadow-[inset_0_0_0_2px_rgb(16,185,129)]"
                    : ""
                }`}
              >
                <AdminSavableTextField
                  id="edit-vin"
                  label="VIN"
                  value={mergedVin}
                  onChange={(v) => persistEdits({ vin: sanitizeVinInput(v) })}
                  placeholder="17 zīmes…"
                  mono
                  compact
                  hideToolbar
                  resetVersion={orderFieldResetKey}
                  endAdornment={
                    <AdminVinCopyButton
                      value={mergedVin}
                      onCopied={() => {
                        setVinCopyFlash(true);
                        window.setTimeout(() => setVinCopyFlash(false), 500);
                      }}
                    />
                  }
                />
                <AdminVinNotSeventeenFlag vin={mergedVin} />
                <AdminVinServiceLinkRow vin={mergedVin} />
              </div>
              <div
                className={`min-w-0 max-w-full overflow-hidden rounded-md px-0.5 py-0.5 transition-[box-shadow,background-color] duration-500 ease-out ${
                  listingCopyFlash
                    ? "bg-emerald-50/90 shadow-[inset_0_0_0_2px_rgb(16,185,129)]"
                    : ""
                }`}
              >
                <AdminSavableTextField
                  id="edit-listing"
                  label="Sludinājuma saite"
                  value={mergedListing}
                  onChange={(v) => persistEdits({ listingUrl: v })}
                  placeholder="https://…"
                  inputType="url"
                  compact
                  hideToolbar
                  resetVersion={orderFieldResetKey}
                  endAdornment={
                    <AdminListingUrlEndAdornment
                      listingUrl={mergedListing}
                      onCopySuccess={() => {
                        setListingCopyFlash(true);
                        window.setTimeout(() => setListingCopyFlash(false), 500);
                      }}
                    />
                  }
                />
                {mergedListing.trim() ? (
                  <a
                    href={mergedListing.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-flex text-[10px] font-medium text-[var(--color-provin-accent)] hover:underline"
                  >
                    Atvērt jaunā cilnē →
                  </a>
                ) : null}
              </div>
            </div>
              </div>
            </AdminCollapsibleShell>
          </IosSub>
      </div>
    </div>
  );

  const isMobileViewport = phone;
  const [resultColor, setResultColor] = useState<AuditResultColor | null>(auditResultColor);
  const productLabel =
    partnerPaidLabel ?? adminPhoneProductLabel(paidProductLabel({ checkoutLine: order.checkoutLine, amountTotalCents: order.amountTotal }));
  const { open: openSub } = useIosSubpages();
  const showUpsell = isMiniHighlightAdminOrder({ checkoutLine: order.checkoutLine, amountTotalCents: order.amountTotal });
  const showManualPayment = Boolean(order.isManual) && !isPartnerVin;
  const hasPartner = Boolean(order.partnerCompanyName?.trim() || order.partnerId);
  /** 03.12: atsauksmes rinda - datorā OrderDetailWorkspace joslas 3. rinda, telefonā lapas beigās. */
  const reviewPanel =
    !isPartnerVin && !order.isDemo ? (
      <AdminReviewAskPanel
        sessionId={order.id}
        vin={order.vin}
        phone={mergedCustomerPhone}
        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-[var(--color-apple-text)] max-md:mb-2"
      />
    ) : null;

  /** Telefona pārskata pirmās rindas: termiņš, rezultāts, produkts, piezīme, partneris. */
  const phoneTop = phone ? (
    <>
      <OrderDeadlineRow
        createdUnix={order.created}
        windowMs={orderPreparationWindowMs({ checkoutLine: order.checkoutLine, amountTotalCents: order.amountTotal })}
        urgentDeadlineIso={order.urgentDeadlineIso}
        inactiveLabel={order.fullyReversed ? order.paymentAdjustmentLabel || "Atmaksāts" : undefined}
      />
      <OrderResultRow sessionId={order.id} color={resultColor} onColor={setResultColor} />
      <Row
        tt={productLabel}
        sb={[isPartnerVin ? "" : adminPaymentStatusLv(order.paymentStatus), order.paymentAdjustmentLabel ?? "", partnerReportLangLabel ?? ""].filter(Boolean).join(" · ") || undefined}
        val={isPartnerVin ? PARTNER_VIN_AMOUNT_LABEL_LV : formatMoneyEur(order.amountTotal, order.currency)}
        chv
        onClick={() => openSub("maksajums")}
        data="maksajums"
      />
      <Row tt="Piezīme" sb={adminNote ? orderAdminNoteOneLine(adminNote) : undefined} val={adminNote ? undefined : "Pievienot"} chv onClick={() => openSub("piezime")} data="piezime" />
      {hasPartner ? <Row tt="Partneris" sb={order.partnerCompanyName?.trim() || "B2B partneris"} chv onClick={() => openSub("partneris")} data="partneris" /> : null}
    </>
  ) : null;
  const phoneOrderItems: OrderPhoneItem[] = [
    { sub: "klients", title: "Klients", sb: mergedCustomerName || mergedCustomerEmail || mergedCustomerPhone || undefined },
    { sub: "klienta-komentars", title: "Klienta komentārs", val: mergedNotes.trim() ? "Ir" : "Nav" },
    { sub: "auto", title: "Auto un sludinājums", val: mergedListing.trim() ? undefined : "Bez saites" },
    { sub: "vesture", title: "VIN un klienta vēsture" },
    { sub: "atsauksme", title: "Atsauksme", hidden: !reviewPanel },
    { sub: "apmaksa", title: "Apmaksas pieprasījums", hidden: !showManualPayment },
    { sub: "piepirkums", title: "Piepirkums", hidden: !showUpsell },
  ];

  return (
    <div
      className={`admin-order-page min-h-screen ${phone ? cx("ios-t ios-legacy", iosStyles.page, iosStyles.pageBar) : "provin-pro bg-[var(--color-canvas)] text-[var(--color-apple-text)] transition-[background-color,color] duration-200 lg:pr-[3.75rem]"} ${adminDark ? "dark" : ""}`}
      data-ios-page={phone ? "" : undefined}
    >
      <AdminVinHandoffBinder vin={mergedVin} />
      <div className={phone ? "w-full min-w-0" : "mx-auto w-full max-w-[min(76.8rem,calc(100vw-1.25rem))] px-3 pt-0 sm:px-5"}>
      {phone ? <div id={`ios-order-head-${order.id}`} /> : null}
      {phone ? (
        <IosSub sub="piezime">
          <AdminOrderNoteChip note={adminNote} onChange={setAdminNote} status={adminNoteStatus} variant="mobile" alwaysOpen />
        </IosSub>
      ) : null}
      {/* 03.12 (Nila makets A «trīs rindas»): datorā 1. rinda - Atpakaļ, Pasūtījums, Rezultāts, Piezīme, cena, 24 h josla pa labi;
          2. rinda (rīkjosla + Rādīt kartītes/laukus) un 3. rinda (Atsauksme) ir OrderDetailWorkspace joslā.
          Telefonā atpakaļ ir mobilajā galvenē ("‹"), virsraksts - pasūtījuma galvenē, tāpēc šī rinda tikai datorā. */}
      {phone ? null : (
      <div
        className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5"
        data-order-topbar
      >
        <AdminCollapsedMenuButton />
        <Link
          href="/admin/dashboard"
          className="inline-flex items-center gap-1 rounded-full border border-slate-200/90 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-provin-accent)] shadow-sm transition hover:border-[var(--color-provin-accent)]/30 hover:bg-[var(--color-provin-accent-soft)]/50"
        >
          <span aria-hidden>←</span> Atpakaļ
        </Link>
        <h1 className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold tracking-tight text-[var(--color-apple-text)]">
          <span>Pasūtījums</span>
          <AdminAuditResultColorControl sessionId={order.id} initialColor={auditResultColor} />
          <AdminOrderNoteChip note={adminNote} onChange={setAdminNote} status={adminNoteStatus} />
        </h1>
        <p
          className="inline-flex items-center gap-1.5 border-l border-[var(--admin-border-subtle)] pl-2.5 text-[11px] font-semibold text-[var(--color-provin-muted)]"
          title="Pasūtītais produkts"
          data-order-product
        >
          <span className="uppercase tracking-wide text-[var(--color-apple-text)]">
            {partnerPaidLabel ??
              paidProductLabel({
                checkoutLine: order.checkoutLine,
                amountTotalCents: order.amountTotal,
              })}
          </span>
          {partnerReportLangLabel ? (
            <span className="inline-flex items-center rounded-[5px] border border-[#e5e5ea] px-1.5 py-px text-[11px] font-medium normal-case tracking-normal text-[#8e8e93]">
              {partnerReportLangLabel}
            </span>
          ) : null}
          {isPartnerVin ? (
            <span className="text-[13px] font-bold text-violet-900">{PARTNER_VIN_AMOUNT_LABEL_LV}</span>
          ) : order.amountTotal != null && order.amountTotal > 0 ? (
            <span className="text-[13px] font-bold tabular-nums text-[var(--color-apple-text)]">
              {formatMoneyEur(order.amountTotal, order.currency)}
            </span>
          ) : null}
        </p>
        <div className="ml-auto min-w-0">
          <AdminAuditSlaOrderBanner
            variant="pill"
            createdUnixSec={order.created}
            windowMs={orderPreparationWindowMs({ checkoutLine: order.checkoutLine, amountTotalCents: order.amountTotal })}
            inactiveLabel={order.fullyReversed ? order.paymentAdjustmentLabel || "Atmaksāts" : undefined}
          />
        </div>
      </div>
      )}

      {hasPartner ? (
        <IosSub
          sub="partneris"
          className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border border-violet-200/90 bg-violet-50 px-3 py-1.5 text-sm text-violet-950 ring-1 ring-violet-100/80"
          data-admin-partner-bar
        >
          <p className="min-w-0 text-[13px] leading-snug">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-violet-800">Partneris</span>
            <span className="ml-2 font-semibold text-violet-950">{order.partnerCompanyName?.trim() || "B2B partneris"}</span>
            {partnerAuditPurposeLabelLv(order.partnerAuditPurpose) ? (
              <span className="ml-2 font-medium text-violet-900">· {partnerAuditPurposeLabelLv(order.partnerAuditPurpose)}</span>
            ) : null}
          </p>
          <AdminPartnerArchivePdfButton sessionId={order.id} />
        </IosSub>
      ) : null}

      {order.isDemo ? (
        <IosSub sub={IOS_OVERVIEW} data-ios-last="" className="mb-3 rounded-xl border border-amber-200/90 bg-gradient-to-br from-amber-50/95 to-white px-3 py-2.5 text-sm text-amber-950 shadow-sm ring-1 ring-amber-100/80">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-800/90">Parauga pasūtījums</p>
          <p className="mt-2 leading-relaxed text-amber-950/90">
            {order.paymentStatus === "unpaid" ? (
              <>
                Šis paraugs imitē klientu, kas vēl <strong className="font-semibold">nav pabeidzis maksājumu</strong>{" "}
                Stripe Checkout - nav īsts neapmaksāts sesijas ieraksts, bet tā pati informācija (VIN, kontakti,
                komentāri, pielikumu saraksts), ko redzēsi pēc turpmākās integrācijas.
              </>
            ) : (
              <>
                Šī ir parauga datu kopa - nav īsts Stripe maksājums. Tā parāda, kā izskatīsies tavi
                komentāri un pielikumu saraksts pēc turpmākās integrācijas.
              </>
            )}
          </p>
        </IosSub>
      ) : null}

      {/* Telefonā šeit paliek tikai atsauksmes rinda - tā iet lapas beigās, nevis virs pasūtījuma galvenes ar «‹»
          (QA 03.12). Datorā tā ir joslā zem rīkjoslas (reviewRow). */}
      {reviewPanel && isMobileViewport ? (
        <IosSub sub="atsauksme">{reviewPanel}</IosSub>
      ) : null}

      {/* CheckThisReg uzdevums (28.11 makets C): sistēma pati izlemj, kad rādīt. */}
      {!order.isDemo ? (
        <IosSub sub={IOS_OVERVIEW}>
          <AdminCheckThisRegTaskCard sessionId={order.id} vin={mergedVin} />
        </IosSub>
      ) : null}

      {showManualPayment ? (
        <IosSub sub="apmaksa">
          <AdminManualOrderPaymentPanel sessionId={order.id} />
        </IosSub>
      ) : null}

      {showUpsell ? (
        <IosSub sub="piepirkums">
          <AdminOrderUpsellPanel sessionId={order.id} placement="mini" />
        </IosSub>
      ) : null}

      <div id={`admin-order-alerts-slot-${order.id}`} className="min-w-0" />

      <OrderDetailWorkspace
        adminDark={adminDark}
        internalCommentDraft={mergedInternalComment}
        onInternalCommentChange={(v) => setEdits((prev) => ({ ...prev, internalComment: v }))}
        mileageCommentDraft={mergedMileageComment}
        onMileageCommentChange={(v) => setEdits((prev) => ({ ...prev, mileageComment: v }))}
        sourcesComparisonCommentDraft={mergedSourcesComparisonComment}
        onSourcesComparisonCommentChange={(v) =>
          setEdits((prev) => ({ ...prev, sourcesComparisonComment: v }))
        }
        onOrderEditsPatch={(patch) => setEdits((prev) => ({ ...prev, ...patch }))}
        flushOrderEdits={flushOrderEditsNow}
        serverOrderEditsNewer={serverOrderEditsNewer}
        pullServerOrderEdits={pullServerOrderEdits}
        dashboardSlot={dashboardSlot}
        phoneTop={phoneTop}
        phoneOrderItems={phoneOrderItems}
        phoneHeadDomId={phone ? `ios-order-head-${order.id}` : undefined}
        portfolioPortalDomId={`admin-portfolio-slot-${order.id}`}
        portfolioPortalTargetInParent
        serverWorkspaceJson={serverWorkspaceJson}
        orderDraftPersistenceEnabled={orderDraftPersistenceEnabled}
        pdfVisibility={pdfVisibility}
        onPdfVisibilityChange={patchPdfVisibility}
        alertsPortalDomId={`admin-order-alerts-slot-${order.id}`}
        reviewRow={isMobileViewport ? undefined : reviewPanel}
        payload={{
          sessionId: order.id,
          isDemo: Boolean(order.isDemo),
          aiAllowed,
          vin: mergedVin.trim() || null,
          created: order.created,
          amountTotal: order.amountTotal,
          currency: order.currency,
          paymentStatus: order.paymentStatus,
          isManual: Boolean(order.isManual),
          checkoutLine: order.checkoutLine ?? null,
          locale: order.locale ?? null,
          clientLangSignals: order.clientLangSignals ?? null,
          clientLangOverride: serverOrderDraft?.orderEdits?.clientLangOverride ?? null,
          licensePlate: serverOrderDraft?.orderEdits?.licensePlate ?? null,
          partnerCompanyName: order.partnerCompanyName?.trim() || null,
          partnerId: order.partnerId?.trim() || null,
          oneautoRegionBlocked: order.oneautoRegionBlocked ?? null,
          listingUrl: mergedListing.trim() || null,
          customerEmail: mergedCustomerEmail.trim() || null,
          customerPhone: mergedCustomerPhone.trim() || null,
          customerName: mergedCustomerName.trim() || null,
          contactMethod: mergedContactMethod.trim() || null,
          notes: mergedNotes.trim() ? mergedNotes : null,
          serverInternalComment: order.internalComment ?? null,
          serverAttachments: order.attachments ?? [],
          autoIngest: serverOrderDraft?.autoIngest ?? null,
          vinScan: serverOrderDraft?.vinScan ?? null,
        }}
      />
      </div>
    </div>
  );
}
