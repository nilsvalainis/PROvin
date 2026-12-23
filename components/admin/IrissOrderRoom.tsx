"use client";

import { AdvanceFields, AutoFields, BudgetFields, ClientFields, LinksFields, NeedsFields, NotesFields, TechFields, type IrissOrderFormProps } from "@/components/admin/iriss-order/sections";
import { Alert, GapsRow, Lines, OrderHead, SaveAlert, SaveState } from "@/components/admin/iriss-order/overview";
import order from "@/components/admin/iriss-order/order.module.css";
import { Btn, Gh, Grp, IconBtn, LargeTitle, Page, Row, Sheet, SwitchRow, TopRow, cx, iosStyles } from "@/components/admin/ios/ui";
import { IosSubpagesProvider, useIosSubpages } from "@/components/admin/ios/subpages";
import { useIrissTameRates } from "@/components/admin/useIrissTameRates";
import { AdminPhoneQueryContext, useAdminIsPhone } from "@/lib/use-admin-is-phone";
import { useAdminShellLayout } from "@/components/admin/AdminShellLayoutContext";
import { ADMIN_IOS_MQ } from "@/lib/admin-mobile-shell";
import {
  IRISS_ORDER_SECTION_TITLE,
  irissOrderCarTiles,
  irissOrderClientName,
  irissOrderCriteriaLines,
  irissOrderGaps,
  irissOrderListingsLabel,
  irissOrderMoneyLines,
  irissOrderMoneyTiles,
  irissTileDate,
  isIrissOrderSection,
  type IrissOrderSection,
} from "@/lib/iriss-order-tiles";
import { IRISS_PD_NEW_PATH } from "@/lib/iriss-pd-entry";
import { irissTameInputFromDraft } from "@/lib/iriss-tame-view";
import { offerSourceLabel } from "@/lib/iriss-stock-photos";
import { ChevronRight, FileDown, FileText, Mail, Pencil, Phone, Plus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { irissEffectiveClientFinancingPercent } from "@/lib/iriss-client-financing";
import { irissWhatsAppAppHref } from "@/lib/iriss-order-completion";
import { formatIrissListPhoneText } from "@/lib/iriss-pasutijumi-list-view";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { useAdminScrollLock } from "@/lib/admin-scroll-lock";
import { IrissLazyImage } from "@/components/admin/IrissLazyImage";
import { IrissOrderRoomHitCard } from "@/components/admin/IrissOrderRoomHitCard";
import { DzintarzemeTameSection } from "@/components/admin/DzintarzemeTameSection";
import { parseIrissAdvanceAmount } from "@/lib/iriss-advance";
import { IrissCommunicationTimeline } from "@/components/admin/IrissCommunicationTimeline";
import { IrissOrderPhotoAlbumSection } from "@/components/admin/IrissOrderPhotoAlbumSection";
import { IrissOverflowItem, IrissOverflowMenu } from "@/components/admin/IrissOverflowMenu";
import { IrissListingPlatformsFields } from "@/components/admin/IrissListingPlatformsSection";
import {
  IRISS_SPEC_MULTI_OPTIONS,
  irissSpecMultiCustom,
  irissSpecMultiGroups,
  toggleIrissSpecMulti,
  type IrissSpecMultiKind,
} from "@/lib/iriss-order-spec-selects";
import { IrissMarketplaceLoadPanel } from "@/components/admin/IrissMarketplaceLoadPanel";
import { IrissOfferClientLinkBar } from "@/components/admin/IrissOfferClientLinkBar";
import { IrissOrderMatchBoundary, IrissOrderMatchFallback } from "@/components/admin/IrissOrderMatchBoundary";
import { IrissSectionHeading } from "@/components/admin/IrissSectionHeading";
import { IrissVinDuplicateMark } from "@/components/admin/IrissVinDuplicateMark";
import { AdminChangeHistoryButton } from "@/components/admin/AdminChangeHistoryButton";
import { IrissOrderSectionSaveButton } from "@/components/admin/IrissOrderSectionSaveButton";
import { irissOrderSaveStatus } from "@/lib/iriss-order-save-status";
import { IrissInternalNoteField } from "@/components/admin/IrissInternalNoteField";
import { listingHistoryRecordId } from "@/lib/admin-change-history";
import { listingFmtEur } from "@/lib/iriss-listings-card";
import { listingDisplayImageUrl } from "@/lib/iriss-listing-image";
import { parseIrissOrderBudget, serializeListingOrderFilter } from "@/lib/iriss-listings-orders";
import {
  IRISS_LIST_PREFS_KEY,
  irissListBrowserStorage,
  migrateIrissListPrefs,
  parseIrissListPrefs,
  persistIrissListPrefs,
  safeStorageGet,
} from "@/lib/iriss-listings-operator-prefs";
import {
  formatGeneratedDocumentSize,
  formatGeneratedDocumentWhen,
  generatedDocumentKindLabel,
  sortGeneratedDocumentsNewestFirst,
} from "@/lib/iriss-generated-documents";
import type { IrissOrderSaveResult } from "@/lib/iriss-order-section-save";
import {
  formatIrissOverviewSavedCapsule,
} from "@/lib/iriss-order-overview-view";
import { IrissOrderStageBar, IrissOrderStatusFields } from "@/components/admin/IrissOrderStagePath";
import { irissOrderStage } from "@/lib/iriss-order-stage";
import {
  newIrissCommunicationEvent,
  timelineFromPasutijums,
  type IrissCommFilter,
  type IrissCommunicationEvent,
} from "@/lib/iriss-communication-timeline";
import { type IrissCommTypeFilter } from "@/lib/iriss-order-comm-view";
import { hitMatchesIrissPriceFilter, irissPriceChipFilterLabel, type IrissPriceChipFilter } from "@/lib/iriss-listing-price-chips";
import { formatIrissOffersLinksSummary } from "@/lib/iriss-order-offers-view";
import { formatOfferValidUntilLv } from "@/lib/iriss-offer-valid-until";
import { formatIrissPdPrice, irissPdRowEffectiveStatus } from "@/lib/iriss-piedavajumi";
import { IRISS_PD_STATUS_LV, irissPdNumberLabel, type IrissPdListRow } from "@/lib/iriss-piedavajumi-types";
import { IRISS_SEARCH_BUCKETS, formatIrissHitSourceLine, irissHitAuctionUrl } from "@/lib/iriss-order-search-view";
import {
  IRISS_ORDER_ROOM_TEMPLATES,
  appendIrissOrderRoomNote,
  irissOrderRoomCommunicationCount,
  irissOrderRoomCriteriaChips,
  irissOrderRoomDocumentCount,
  irissOrderRoomExcludeTokens,
  irissOrderRoomHitBucket,
  irissOrderRoomHitPassesCriteria,
  irissOrderRoomListingLinkCount,
  irissOrderRoomMatch,
  irissOrderRoomOfferMatchesHit,
  irissOrderRoomOfferStatus,
  irissOrderRoomOfferThumb,
  irissOrderRoomOfferTotal,
  irissOrderRoomPlatformLabels,
  irissOrderRoomStamp,
  irissOrderRoomVisibleHits,
  type IrissOrderRoomHit,
  type IrissOrderRoomHitBucket,
  type IrissOrderRoomTab,
} from "@/lib/iriss-order-room";
import {
  IRISS_LISTING_HIT_STATUS_LV,
  IRISS_LISTING_HIT_STATUSES,
  isIrissListingHitStatus,
  type IrissListingHitStatus,
} from "@/lib/iriss-listing-match-client";
import {
  coerceIrissDuplicatesByListing,
  coerceIrissHitStatusMap,
  coerceIrissOrderRoomTab,
  irissHitStatusIsUnset,
  irissHitStatusOf,
} from "@/lib/iriss-order-room-match-props";
import type { IrissVinDuplicateLink } from "@/lib/iriss-vin-duplicates";
import { formatIrissOfferLinkStamp, type IrissOfferClientLinkAdminView } from "@/lib/iriss-offer-client-link";
import {
  IRISS_ORDER_STAGE_LV,
  isIrissPasutijumsSearchOn,
  defaultIrissDzintarzemeTameDraft,
  type IrissGeneratedDocument,
  type IrissOfferRecord,
  type IrissOrderStage,
  type IrissOrderStageSignals,
  type IrissPasutijumsRecord,
} from "@/lib/iriss-pasutijumi-types";
import {
  type IrissOrderRangeField,
} from "@/lib/iriss-order-range-fields";

const fieldClass =
  "min-h-[44px] w-full min-w-0 rounded-[10px] border border-[var(--iriss-line)] bg-white px-2.5 py-2 text-[16px] text-[var(--iriss-ink)] outline-none transition focus:border-[#6366f1] focus:ring-2 focus:ring-[#6366f1]/20 sm:min-h-[38px] sm:text-[13px]";

const areaClass = `${fieldClass} min-h-[60px] resize-y py-2 leading-snug sm:min-h-[60px]`;

const cardClass = "min-w-0 rounded-[22px] bg-[var(--s1)] p-4 shadow-[var(--sh)]";

/** Nils: pasūtījumu telpas augšējā „Vēsture” pagaidām izslēgta (kods paliek). */
const IRISS_ORDER_ROOM_SHOW_CHANGE_HISTORY = false;

const roomBtn =
  "inline-flex h-10 min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--iriss-line)] bg-white px-3 text-[12.5px] font-semibold text-[var(--iriss-ink)] shadow-[0_1px_2px_#0000000d] transition hover:bg-[var(--iriss-surface-2)] disabled:opacity-40";

const roomBtnWa =
  "inline-flex h-10 min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[#25D366] bg-[#25D366] px-3 text-[12.5px] font-semibold text-white shadow-sm transition hover:bg-[#20BD5A] hover:brightness-105 disabled:opacity-40";

const roomBtnPrimary =
  "inline-flex h-10 min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--iriss-info)] bg-[var(--iriss-info)] px-3 text-[12.5px] font-semibold text-white shadow-[0_1px_2px_#0000000d] transition hover:brightness-105 disabled:opacity-40";

const roomBtnDark =
  "inline-flex h-10 min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--iriss-ink)] bg-[var(--iriss-graphite)] px-3 text-[12.5px] font-semibold text-white shadow-[0_1px_2px_#0000000d] transition hover:brightness-110 disabled:opacity-40";

type CriteriaDraft = Pick<
  IrissPasutijumsRecord,
  | "totalBudget"
  | "productionYears"
  | "engineType"
  | "transmission"
  | "bodyType"
  | "driveType"
  | "maxMileage"
  | "preferredColors"
  | "nonPreferredColors"
  | "interiorFinish"
  | "equipmentRequired"
  | "equipmentDesired"
  | "modelExtension"
  | "agentNotes"
>;

function criteriaFrom(rec: IrissPasutijumsRecord): CriteriaDraft {
  return {
    totalBudget: rec.totalBudget,
    productionYears: rec.productionYears,
    engineType: rec.engineType,
    transmission: rec.transmission,
    bodyType: rec.bodyType,
    driveType: rec.driveType,
    maxMileage: rec.maxMileage,
    preferredColors: rec.preferredColors,
    nonPreferredColors: rec.nonPreferredColors,
    interiorFinish: rec.interiorFinish,
    equipmentRequired: rec.equipmentRequired,
    equipmentDesired: rec.equipmentDesired,
    modelExtension: rec.modelExtension,
    agentNotes: rec.agentNotes,
  };
}

function CardTitle({ children }: { children: ReactNode }) {
  return <IrissSectionHeading>{children}</IrissSectionHeading>;
}

/** Nils 30.10 (makets «Meklēšanas filtri»): vairākas izvēles - čipi ar ✓; glabājas tajā pašā teksta laukā. */
function MultiChips({
  label,
  kind,
  value,
  onChange,
  filterMark = false,
  note,
}: {
  label: string;
  kind: IrissSpecMultiKind;
  value: string;
  onChange: (value: string) => void;
  filterMark?: boolean;
  note?: string;
}) {
  const groups = irissSpecMultiGroups(kind, value);
  const custom = irissSpecMultiCustom(kind, value);
  return (
    <div className="min-w-0" role="group" aria-label={label}>
      <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">
        {label}
        {filterMark ? (
          <span className="iriss-range-req" aria-hidden="true">
            {" *"}
          </span>
        ) : null}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {IRISS_SPEC_MULTI_OPTIONS[kind].map((o) => {
          const on = groups.includes(o.group);
          return (
            <button
              key={o.group}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(toggleIrissSpecMulti(kind, value, o.group))}
              className={`inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold ${on ? "text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)]"}`}
              style={{
                background: "transparent",
                boxShadow: on ? "inset 0 0 0 1.5px var(--iriss-ink)" : "inset 0 0 0 1px var(--iriss-line-strong)",
              }}
            >
              {on ? <span aria-hidden>✓</span> : null}
              {o.label}
            </button>
          );
        })}
      </div>
      {custom ? <p className="mt-1 text-[12px] text-[var(--iriss-ink-2)]">Ierakstīts: {custom}</p> : null}
      {note ? <p className="mt-1 text-[12px] text-[var(--iriss-ink-2)]">{note}</p> : null}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  autoComplete,
  id,
  warning,
  type = "text",
  className,
  filterMark,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  inputMode?: "tel" | "email" | "text";
  autoComplete?: string;
  id?: string;
  warning?: string | null;
  type?: string;
  className?: string;
  /** `*`: lauks filtrē Meklētāju. */
  filterMark?: boolean;
}) {
  return (
    <label className={`block min-w-0${className ? ` ${className}` : ""}`}>
      <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">
        {label}
        {filterMark ? (
          <span className="iriss-range-req" aria-hidden>
            {" *"}
          </span>
        ) : null}
      </span>
      <input
        id={id}
        type={type}
        className={fieldClass}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
      />
      {warning ? <p className="mt-1 text-[11px] text-amber-800">{warning}</p> : null}
    </label>
  );
}

function offerPortfolioBadge(
  offer: IrissOfferRecord,
  link: IrissOfferClientLinkAdminView | null,
): { label: string; className: string } {
  if (link?.status === "declined") {
    return { label: "Noraidīts", className: "border border-[#fca5a5] bg-[#fee2e2] text-[var(--iriss-bad)]" };
  }
  if (link && link.status !== "revoked" && link.viewCount > 0) {
    return { label: `Atvērts ${link.viewCount}×`, className: "border border-[#93c5fd] bg-[#dbeafe] text-[#1e40af]" };
  }
  if (irissOrderRoomOfferStatus(offer) !== "ready") {
    return { label: "Melnraksts", className: "border border-[var(--iriss-line)] bg-[var(--iriss-surface-2)] text-[var(--iriss-ink-2)]" };
  }
  if (link && link.status !== "revoked") {
    return { label: link.statusLabel, className: "border border-[#93c5fd] bg-[#dbeafe] text-[#1e40af]" };
  }
  return { label: "Sagatavots", className: "border border-[#93c5fd] bg-[#dbeafe] text-[#1e40af]" };
}

function replyHistoryRows(offers: IrissOfferRecord[], links: IrissOfferClientLinkAdminView[]) {
  const rows: { id: string; text: string; side: string }[] = [];
  for (const link of links) {
    const offer = offers.find((item) => item.id === link.offerId);
    const side = offer?.title.trim() || offer?.brandModel.trim() || "Piedāvājums";
    if (link.viewCount > 0) {
      const when = formatIrissOfferLinkStamp(link.statusAt || link.createdAt);
      rows.push({
        id: `${link.offerId}-view`,
        text: [when, `Klients atvēra ${side} (saite)`].filter(Boolean).join(" - "),
        side: link.statusLabel,
      });
    }
    if (link.question.trim()) {
      const when = formatIrissOfferLinkStamp(link.questionAt);
      rows.push({
        id: `${link.offerId}-q`,
        text: [when, link.question.trim()].filter(Boolean).join(" - "),
        side,
      });
    }
    if (link.decision === "approve" || link.decision === "decline") {
      const when = formatIrissOfferLinkStamp(link.decidedAt);
      rows.push({
        id: `${link.offerId}-d`,
        text: [when, link.decision === "decline" ? "Noraidīts" : "Apstiprināts"].filter(Boolean).join(" - "),
        side,
      });
    }
  }
  return rows;
}

const VIEW_TITLE: Record<IrissOrderRoomTab, string> = {
  overview: "Pasūtījums",
  search: "Sludinājumi",
  offers: "Piedāvājumi",
  communication: "Komunikācija",
  documents: "Dokumenti un foto",
};

/** Serverī izkārtojuma efektu nav (React brīdinājums testos). */
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Stabili noklusējumi (nevis `= []` katrā renderī). */
const EMPTY_OFFER_LINKS: IrissOfferClientLinkAdminView[] = [];
const EMPTY_PD_ROWS: IrissPdListRow[] = [];
const EMPTY_PD_COMM: IrissCommunicationEvent[] = [];
const EMPTY_HIT_STATUS: Record<string, IrissListingHitStatus> = {};
const EMPTY_DUPLICATES: Record<string, IrissVinDuplicateLink[]> = {};

type IrissOrderRoomProps = {
  rec: IrissPasutijumsRecord;
  hits: IrissOrderRoomHit[];
  onReadLink?: (url: string) => void;
  readingUrl?: string | null;
  readCountByUrl?: Record<string, string>;
  dismissedHitIds: string[];
  listingsCache: "on" | "off";
  busy: boolean;
  orderPdfBusy: boolean;
  saveMsg: string | null;
  /** Drošā saglabāšana: patiesais stāvoklis galvenē. Bez tā - kā agrāk (pēc busy). */
  saveState?: { dirty: boolean; saving: boolean; error: string | null; offline: boolean };
  orderPdfRetryOpen: boolean;
  phoneWarning: string | null;
  vinWarning: string | null;
  canCall: boolean;
  canEmail: boolean;
  conflict: ReactNode;
  deleted: boolean;
  onPatch: <K extends keyof IrissPasutijumsRecord>(key: K, value: IrissPasutijumsRecord[K]) => void;
  onPatchRange: (field: IrissOrderRangeField, raw: string) => void;
  onPatchRecord: (patch: Partial<IrissPasutijumsRecord>) => void;
  onInactiveReason: (value: string) => void;
  /** P5: posma maiņa ar roku (raksta listStatus + dealWorkflowStatus). */
  onSetStage: (stage: IrissOrderStage) => void;
  /** Meklēšanas slēdzis (makets A): saglabājas ar to pašu autosaglabāšanu kā statuss. */
  onSetSearch: (on: boolean) => void;
  /** P5: PD/Autoparka signāli no servera. */
  stageSignals?: IrissOrderStageSignals | null;
  onSave: () => Promise<IrissOrderSaveResult>;
  onSaveCriteria: (patch: CriteriaDraft) => Promise<IrissOrderSaveResult>;
  onPdf: () => void;
  onRetryPdf: () => void;
  onDismissPdfRetry: () => void;
  onCall: () => void;
  onWhatsappText: (text: string) => void;
  onAppendNote: (text: string) => void;
  onCreateOffer: () => void;
  onEditOffer: (offer: IrissOfferRecord) => void;
  onPrepareOffer: (hit: IrissOrderRoomHit) => void;
  onOpenOfferPdf: (offerId: string, omitImages?: boolean) => void;
  /** "Pagarināt": serveris saglabāja jauno termiņu (validUntilAt) un revīziju. */
  onOfferDeadlineExtended?: (offerId: string, validUntilAt: string, workspaceRevision?: number | null) => void;
  onRestore: () => void;
  onOrderRestored: (record: IrissPasutijumsRecord) => void;
  onDeleteOrder: () => void;
  initialOfferLinks?: IrissOfferClientLinkAdminView[];
  initialHitStatus?: Record<string, IrissListingHitStatus>;
  duplicatesByListing?: Record<string, IrissVinDuplicateLink[]>;
  initialTab?: IrissOrderRoomTab;
  googleContactsConfigured?: boolean;
  googleContactBusy?: boolean;
  onRetryGoogleContact?: () => void;
  onGeneratedDocument?: (doc: IrissGeneratedDocument, workspaceRevision?: number) => void;
  onAlbumFiles?: (album: "inspection" | "documents", files: FileList | null) => void;
  albumBusy?: boolean;
  onMarketplaceLoaded?: () => void | Promise<void>;
  /** P4: šī klienta jaunie PD (sadaļa «Piedāvājumi») - sarakstā pirms vecajiem. */
  pdRows?: IrissPdListRow[];
  /** Nils 20.11 (audits 4): jaunās PD sistēmas notikumi laika joslā. */
  pdCommEvents?: IrissCommunicationEvent[];
  /** P4 (3A): «Jauns PD uz šī bāzes» no vecā /p/ piedāvājuma. */
  onLegacyToPd?: (offer: IrissOfferRecord) => void;
  legacyToPdBusyId?: string;
};

/** Telefona izkārtojums līdz 1023 px, kā pārējās iOS slāņa lapās; čaulas slieksnis IRISS zonā nemainās. */
export function IrissOrderRoom(props: IrissOrderRoomProps) {
  return (
    <AdminPhoneQueryContext.Provider value={ADMIN_IOS_MQ}>
      <IrissOrderRoomNav {...props} />
    </AdminPhoneQueryContext.Provider>
  );
}

function IrissOrderRoomNav(props: IrissOrderRoomProps) {
  const phone = useAdminIsPhone();
  return (
    <IosSubpagesProvider enabled={phone}>
      <IrissOrderRoomInner {...props} />
    </IosSubpagesProvider>
  );
}

function IrissOrderRoomInner({
  rec,
  hits,
  onReadLink,
  readingUrl = null,
  readCountByUrl,
  dismissedHitIds,
  listingsCache,
  busy,
  orderPdfBusy,
  saveMsg,
  saveState,
  orderPdfRetryOpen,
  phoneWarning,
  vinWarning: _vinWarning,
  canCall,
  canEmail,
  conflict,
  deleted,
  onPatch,
  onPatchRange,
  onPatchRecord,
  onInactiveReason,
  onSetStage,
  onSetSearch,
  stageSignals = null,
  onSave,
  onSaveCriteria,
  onPdf,
  onRetryPdf,
  onDismissPdfRetry,
  onCall,
  onWhatsappText,
  onAppendNote,
  onCreateOffer,
  onEditOffer,
  onPrepareOffer,
  onOpenOfferPdf,
  onOfferDeadlineExtended,
  onRestore,
  onOrderRestored,
  onDeleteOrder,
  initialOfferLinks = EMPTY_OFFER_LINKS,
  initialHitStatus = EMPTY_HIT_STATUS,
  duplicatesByListing = EMPTY_DUPLICATES,
  initialTab = "overview",
  googleContactsConfigured = false,
  googleContactBusy = false,
  onRetryGoogleContact,
  onGeneratedDocument,
  onAlbumFiles,
  albumBusy = false,
  onMarketplaceLoaded,
  pdRows = EMPTY_PD_ROWS,
  pdCommEvents = EMPTY_PD_COMM,
  onLegacyToPd,
  legacyToPdBusyId = "",
}: IrissOrderRoomProps) {
  // Telefonā katrs skats un sadaļa ir apakšlapa (vēstures ieraksts), datorā - skats vai panelis blakus.
  const phone = useAdminIsPhone();
  const subpages = useIosSubpages();
  // Esošajiem skatiem ar vērtību "1" CSS uzspiež gaišo tēmu; tumšajā tie ņem IRISS tumšos tokenus.
  const dark = useAdminShellLayout()?.theme === "dark";
  const firstTab = coerceIrissOrderRoomTab(initialTab);
  const [deskTab, setDeskTab] = useState<IrissOrderRoomTab>(firstTab);
  const [deskSection, setDeskSection] = useState<{ id: IrissOrderSection; line: string }>({ id: "auto", line: "auto" });
  const deskScroll = useRef(0);
  const [focusField, setFocusField] = useState<{ field: string; n: number }>({ field: "", n: 0 });
  const tab: IrissOrderRoomTab = phone ? coerceIrissOrderRoomTab(subpages.active) : deskTab;
  const section: IrissOrderSection | null = phone ? (isIrissOrderSection(subpages.active) ? subpages.active : null) : deskSection.id;
  const openedInitial = useRef(false);
  const openSub = subpages.open;
  useIsoLayoutEffect(() => {
    if (!phone || openedInitial.current) return;
    openedInitial.current = true;
    if (firstTab !== "overview") openSub(firstTab);
  }, [phone, firstTab, openSub]);

  /** Atver skatu (Sludinājumi, Piedāvājumi...); «overview» - atpakaļ uz pārskatu iepriekšējā ritinājuma vietā. */
  function setTab(next: IrissOrderRoomTab) {
    if (phone) {
      if (next === "overview") subpages.back();
      else subpages.open(next);
      return;
    }
    if (deskTab === "overview") deskScroll.current = window.scrollY;
    setDeskTab(next);
  }
  function openSection(id: IrissOrderSection, field = "", line = "") {
    setFocusField((prev) => ({ field, n: prev.n + 1 }));
    if (phone) {
      subpages.open(id);
      return;
    }
    setDeskSection({ id, line });
    setTab("overview");
  }
  useIsoLayoutEffect(() => {
    if (!phone) window.scrollTo(0, deskTab === "overview" ? deskScroll.current : 0);
    // Tikai mainot skatu datorā.
     
  }, [deskTab]);
  useEffect(() => {
    if (!focusField.n || !focusField.field) return;
    const el = document.querySelector<HTMLElement>(`[data-order-section] [data-field="${focusField.field}"]`);
    if (!el) return;
    const box = el.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight * 0.8) el.scrollIntoView({ block: "center" });
    // Datorā uzreiz var rakstīt; telefonā tastatūra pati neizlec.
    if (!phone) el.querySelector<HTMLElement>("input, textarea, button")?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusField]);

  const [bucket, setBucket] = useState<IrissOrderRoomHitBucket>("new");
  const [commFilter, setCommFilter] = useState<IrissCommFilter>("all");
  const [commTypeFilter, setCommTypeFilter] = useState<IrissCommTypeFilter>("all");
  const [priceFilter, setPriceFilter] = useState<IrissPriceChipFilter>("all");
  const [priceFilterOpen, setPriceFilterOpen] = useState(false);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const criteriaBackdropClose = useModalBackdropClose(() => setCriteriaOpen(false));
  const [criteriaOn, setCriteriaOn] = useState(false);
  const [criteriaDraft, setCriteriaDraft] = useState<CriteriaDraft>(() => criteriaFrom(rec));
  const [excludeDraft, setExcludeDraft] = useState("");
  const [criteriaBusy, setCriteriaBusy] = useState(false);
  const [favIds, setFavIds] = useState<Set<string>>(() => new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set(stringList(dismissedHitIds)));
  const [roomMsg, setRoomMsg] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [offerLinks, setOfferLinks] = useState<IrissOfferClientLinkAdminView[]>(Array.isArray(initialOfferLinks) ? initialOfferLinks : []);
  const [linkBusyId, setLinkBusyId] = useState<string | null>(null);
  const [hitStatus, setHitStatus] = useState<Record<string, IrissListingHitStatus>>(() => coerceIrissHitStatusMap(initialHitStatus));
  const duplicates = coerceIrissDuplicatesByListing(duplicatesByListing);
  const safeHits = (Array.isArray(hits) ? hits : []).filter((hit) => hit && typeof hit.id === "string");
  useAdminScrollLock(criteriaOpen || priceFilterOpen);
  // QA 29.10: «Visi kritēriji» logs aizveras arī ar Esc.
  useEffect(() => {
    if (!criteriaOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setCriteriaOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [criteriaOpen]);

  useEffect(() => {
    setDismissed(new Set(stringList(dismissedHitIds)));
  }, [dismissedHitIds]);

  useEffect(() => {
    const storage = irissListBrowserStorage();
    if (!storage) return;
    setFavIds(new Set(migrateIrissListPrefs(storage).fav));
  }, []);

  useEffect(() => {
    if (tab !== "offers") return;
    let stop = false;
    async function refreshOfferLinks() {
      try {
        const res = await fetch(`/api/admin/iriss-pasutijumi/${encodeURIComponent(rec.id)}/client-links`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok || stop) return;
        const data = (await res.json()) as { links?: IrissOfferClientLinkAdminView[] };
        if (!stop && Array.isArray(data.links)) setOfferLinks(data.links);
      } catch {
        /* statusa atsvaidzināšana ir klusa */
      }
    }
    void refreshOfferLinks();
    const timer = window.setInterval(() => void refreshOfferLinks(), 20000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [rec.id, tab]);

  async function mutateOfferLink(
    offerId: string,
    body: { action: "create"; expiresInDays: number | null } | { action: "revoke" } | { action: "extend"; validUntilAt: string },
  ) {
    setLinkBusyId(offerId);
    setRoomMsg(null);
    try {
      const res = await fetch(
        `/api/admin/iriss-pasutijumi/${encodeURIComponent(rec.id)}/offer/${encodeURIComponent(offerId)}/client-link`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        link?: IrissOfferClientLinkAdminView;
        validUntilAt?: string;
        workspaceRevision?: number | null;
      };
      if (!res.ok || !data.link) {
        setRoomMsg(
          data.error === "save_first"
            ? "Vispirms saglabājiet pasūtījumu un piedāvājumu."
            : body.action === "extend"
              ? data.error === "decided"
                ? "Klients jau atbildējis - pagarināt nevar. Vajadzības gadījumā: Atsaukt un Jauna saite."
                : data.message || "Termiņu neizdevās pagarināt."
              : body.action === "revoke"
                ? "Saiti neizdevās atsaukt."
                : "Saiti neizdevās izveidot.",
        );
        return;
      }
      setOfferLinks((prev) => [...prev.filter((item) => item.offerId !== offerId), data.link!]);
      if (body.action === "extend" && data.validUntilAt) onOfferDeadlineExtended?.(offerId, data.validUntilAt, data.workspaceRevision);
    } catch {
      setRoomMsg(
        body.action === "extend" ? "Termiņu neizdevās pagarināt." : body.action === "revoke" ? "Saiti neizdevās atsaukt." : "Saiti neizdevās izveidot.",
      );
    } finally {
      setLinkBusyId(null);
    }
  }

  const offeredIds = useMemo(() => {
    const ids = new Set<string>();
    const offers = Array.isArray(rec.offers) ? rec.offers : [];
    for (const hit of safeHits) {
      try {
        if (offers.some((offer) => offer && irissOrderRoomOfferMatchesHit(offer, hit))) ids.add(hit.id);
      } catch {
        /* bojāts trāpījums nepaliek visai istabai */
      }
    }
    return ids;
  }, [rec.offers, safeHits]);

  const visibleHits = useMemo(
    () => irissOrderRoomVisibleHits(safeHits, dismissed, offeredIds),
    [dismissed, offeredIds, safeHits],
  );
  const filteredHits = useMemo(
    () =>
      criteriaOn
        ? visibleHits.filter((hit) => {
            try {
              return irissOrderRoomHitPassesCriteria(rec, hit);
            } catch {
              return false;
            }
          })
        : visibleHits,
    [criteriaOn, rec, visibleHits],
  );

  function bucketOf(hit: IrissOrderRoomHit): IrissOrderRoomHitBucket {
    return irissOrderRoomHitBucket({
      dismissed: dismissed.has(hit.id),
      saved: favIds.has(hit.id),
      offered: offeredIds.has(hit.id),
    });
  }

  const bucketCounts = useMemo(() => {
    const counts: Record<IrissOrderRoomHitBucket, number> = { new: 0, saved: 0, offered: 0, reject: 0 };
    for (const hit of filteredHits) counts[bucketOf(hit)] += 1;
    return counts;
    // bucketOf closes over dismissed/fav/offered, which are already in the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dismissed, favIds, filteredHits, offeredIds]);

  const shownHits = filteredHits.filter(
    (hit) => bucketOf(hit) === bucket && hitMatchesIrissPriceFilter(hit.priceHistory, priceFilter),
  );
  const chips = irissOrderRoomCriteriaChips(rec);
  const orderStage = irissOrderStage(rec, stageSignals);
  const clientName = irissOrderClientName(rec);
  const savedTime = irissOrderRoomStamp(rec.updatedAt).split(" ")[1] ?? "";
  const saveStatus = saveState
    ? irissOrderSaveStatus({ ...saveState, savedTime })
    : { kind: busy || orderPdfBusy ? ("saving" as const) : ("saved" as const), label: formatIrissOverviewSavedCapsule(savedTime) };
  const linkCount = irissOrderRoomListingLinkCount(rec);
  const platforms = irissOrderRoomPlatformLabels(visibleHits);
  const budget = parseIrissOrderBudget(rec.totalBudget);
  // Poga «Skatīt N sludinājumus»: tas, ko tiešām var apskatīt - bez noraidītajiem.
  const listingCount = filteredHits.length - bucketCounts.reject;
  const commTimeline = timelineFromPasutijums(rec, offerLinks, pdCommEvents);
  const commCount = commTimeline.length || irissOrderRoomCommunicationCount((rec.statusHistory ?? []).length, Boolean(rec.notes.trim()));
  const generatedDocs = sortGeneratedDocumentsNewestFirst(rec.generatedDocuments ?? []);
  const latestContract = [...generatedDocs].filter((d) => d.kind === "contract").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  const docCount = irissOrderRoomDocumentCount(rec.offers.length, generatedDocs.length);
  const searchHref = `/admin/iriss/sludinajumi?ord=${encodeURIComponent(serializeListingOrderFilter({ kind: "order", id: rec.id }))}`;
  const rates = useIrissTameRates();
  const carTiles = irissOrderCarTiles(rec, stageSignals);
  const moneyTiles = irissOrderMoneyTiles(rec, stageSignals, rates);
  const allTiles = [...carTiles, ...moneyTiles];
  const missing = new Set(allTiles.flatMap((t) => t.missing));
  const activeLine = phone ? null : deskSection.line;
  // «Jauns» - kā sludinājuma rindā: atzīmēts jauns vai vēl neatzīmēts un tikko atrasts.
  const newCount = filteredHits.filter((hit) => !dismissed.has(hit.id) && (statusOf(hit.id) === "jauns" || (irissHitStatusIsUnset(hitStatus, hit.id) && hit.change === "new"))).length;
  const tameHasCar = irissTameInputFromDraft(rec.dzintarzemeTameDraft, rec.brandModel).autoPrice > 0;
  const financingPercent = irissEffectiveClientFinancingPercent(rec);
  const replies = replyHistoryRows(rec.offers, offerLinks);

  function openCriteria() {
    setCriteriaDraft(criteriaFrom(rec));
    setExcludeDraft("");
    setCriteriaOpen(true);
  }

  async function saveCriteria() {
    setCriteriaBusy(true);
    const result = await onSaveCriteria(criteriaDraft);
    setCriteriaBusy(false);
    if (result.ok) {
      setCriteriaOn(true);
      setCriteriaOpen(false);
    }
  }

  function toggleFav(id: string) {
    const storage = irissListBrowserStorage();
    if (!storage) return;
    const prefs = parseIrissListPrefs(safeStorageGet(storage, IRISS_LIST_PREFS_KEY));
    const fav = prefs.fav.includes(id) ? prefs.fav.filter((x) => x !== id) : [...prefs.fav, id];
    persistIrissListPrefs(storage, { ...prefs, fav });
    setFavIds(new Set(fav));
  }

  function statusOf(hitId: string): IrissListingHitStatus {
    return irissHitStatusOf(hitStatus, hitId);
  }

  async function setListingStatus(hit: IrissOrderRoomHit, status: IrissListingHitStatus) {
    const prev = statusOf(hit.id);
    if (prev === status) return;
    setHitStatus((map) => ({ ...coerceIrissHitStatusMap(map), [hit.id]: status }));
    setRoomMsg(null);
    try {
      const res = await fetch("/api/admin/iriss-listings/match-status", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [{ orderId: rec.id, listingId: hit.id, status }] }),
      });
      if (!res.ok) throw new Error("status");
      window.dispatchEvent(new Event("admin-iriss-matches-changed"));
    } catch {
      setHitStatus((map) => ({ ...coerceIrissHitStatusMap(map), [hit.id]: prev }));
      setRoomMsg("Sludinājuma statusu neizdevās saglabāt.");
    }
  }

  async function setHitHidden(hit: IrissOrderRoomHit, hidden: boolean) {
    setRoomMsg(null);
    setDismissed((prev) => {
      const next = new Set(prev);
      if (hidden) next.add(hit.id);
      else next.delete(hit.id);
      return next;
    });
    try {
      const res = await fetch("/api/admin/iriss-listings/dismiss", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ id: hit.id, platform: hit.platform, externalId: hit.externalId, hidden }],
        }),
      });
      if (!res.ok) throw new Error("dismiss");
    } catch {
      setDismissed(new Set(dismissedHitIds));
      setRoomMsg("Sludinājuma statusu neizdevās saglabāt.");
    }
  }

  function openMail(body: string) {
    if (!rec.email.trim()) return;
    const subject = rec.brandModel.trim() || "Pasūtījums";
    window.location.href = `mailto:${rec.email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  const actionBtn = roomBtn;
  const offerTotal = rec.offers.length + pdRows.length;
  const title = rec.brandModel.trim() || "Pasūtījums";
  const tabs = (
    <div className="iriss-order-tabs mb-3 flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Pasūtījuma istaba">
      {(
        [
          ["overview", "Pārskats", null],
          ["search", "Sludinājumi", listingCount],
          ["offers", "Piedāvājumi", offerTotal],
          ["communication", "Komunikācija", commCount],
          ["documents", "Dokumenti", docCount],
        ] as const
      ).map(([id, label, count]) => {
        const active = tab === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setTab(id)}
            className={`shrink-0 rounded-full px-3 py-2 text-[13px] font-semibold ${
              active
                ? "bg-[var(--chip-active-bg)] text-[var(--chip-active-fg)]"
                : "bg-[var(--s1)] text-[var(--ink2)] shadow-[var(--sh)]"
            }`}
          >
            {label}
            {count != null ? (
              <em className="ml-1.5 rounded-full bg-[color-mix(in_srgb,currentColor_14%,transparent)] px-1.5 py-px text-[11px] font-semibold not-italic">{count}</em>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  /** Skatu atver ar pirmo netukšo grupu, lai «Skatīt 3 sludinājumus» nerādītu tukšu «Jauni». */
  function openListings() {
    if (bucketCounts[bucket] === 0) setBucket((["new", "saved", "offered"] as const).find((id) => bucketCounts[id] > 0) ?? "new");
    setTab("search");
  }

  const form: IrissOrderFormProps = {
    rec,
    onPatch,
    onPatchRange,
    onPatchRecord,
    phoneWarning,
    missing,
    googleContactsConfigured,
    googleContactBusy,
    onRetryGoogleContact,
    onReadLink,
    readingUrl,
    readCountByUrl,
  };

  function sectionBody(id: IrissOrderSection): ReactNode {
    switch (id) {
      case "auto":
        return <AutoFields {...form} />;
      case "budget":
        return <BudgetFields {...form} />;
      case "tech":
        return <TechFields {...form} />;
      case "needs":
        return <NeedsFields {...form} />;
      case "client":
        return (
          <ClientFields
            {...form}
            actions={
              <>
                <Row act tt="Zvanīt" sb={formatIrissListPhoneText(rec.phone)} disabled={!canCall} onClick={onCall} />
                <Row act tt="WhatsApp" disabled={!canCall} onClick={() => onWhatsappText("")} />
                {/* Datorā wa.me atver pārlūku, šī saite - lietotni (Nils 28.10). */}
                {!phone && irissWhatsAppAppHref(rec.phone) ? <Row act tt="WhatsApp lietotne" href={irissWhatsAppAppHref(rec.phone)} /> : null}
                {canEmail ? <Row act tt="Rakstīt e-pastu" sb={rec.email.trim()} onClick={() => openMail("")} /> : null}
              </>
            }
          />
        );
      case "advance":
        return <AdvanceFields {...form} onInvoicePdf={onPdf} invoiceBusy={orderPdfBusy} />;
      case "tame":
        return (
          <DzintarzemeTameSection
            orderId={rec.id}
            draft={rec.dzintarzemeTameDraft ?? defaultIrissDzintarzemeTameDraft()}
            orderBrandModel={rec.brandModel}
            advancePaidEur={parseIrissAdvanceAmount(rec.advance?.amount ?? "")}
            financingPercent={financingPercent}
            rates={rates}
            onDraftChange={(next) => onPatchRecord({ dzintarzemeTameDraft: next })}
            onGeneratedDocument={onGeneratedDocument}
          />
        );
      case "notes":
        return <NotesFields {...form} />;
      case "links":
        return <LinksFields {...form} platforms={platforms} />;
      case "status":
        return (
          <>
            <IrissOrderStatusFields rec={rec} signals={stageSignals} onChange={onSetStage} onInactiveReason={onInactiveReason} onSetSearch={onSetSearch} />
            {IRISS_ORDER_ROOM_SHOW_CHANGE_HISTORY ? (
              <AdminChangeHistoryButton
                kind="iriss-order"
                recordId={rec.id}
                endpoint="/api/admin/change-history"
                onRestored={(body) => {
                  const record = body.record;
                  if (record && typeof record.id === "string") onOrderRestored(record as IrissPasutijumsRecord);
                }}
              />
            ) : null}
          </>
        );
    }
  }

  const status = <SaveState status={saveStatus} onSave={() => void onSave()} />;
  const more = <IconBtn icon="more" label="Vairāk" onClick={() => setMoreOpen(true)} />;
  const parentTitle = subpages.parent
    ? isIrissOrderSection(subpages.parent)
      ? IRISS_ORDER_SECTION_TITLE[subpages.parent]
      : VIEW_TITLE[coerceIrissOrderRoomTab(subpages.parent)]
    : "Pasūtījums";
  const backRow = <TopRow back={phone ? parentTitle : "Pasūtījums"} onBack={() => setTab("overview")} status={status} end={more} />;
  const alerts = (
    <>
      <SaveAlert status={saveStatus} onSave={() => void onSave()} />
      {saveMsg && saveMsg !== "Saglabāts." ? <Alert text={saveMsg} tone={/neizdev|kļūd/i.test(saveMsg) ? "err" : undefined} /> : null}
      {roomMsg ? <Alert text={roomMsg} tone="warn" /> : null}
      {orderPdfRetryOpen ? (
        <Alert text="Pasūtījums saglabāts, bet PDF neizdevās." tone="err">
          <button type="button" onClick={onRetryPdf}>
            Lejupielādēt PDF vēlreiz
          </button>
          <button type="button" onClick={onDismissPdfRetry}>
            Aizvērt
          </button>
        </Alert>
      ) : null}
      {conflict ? <div className={order.banner}>{conflict}</div> : null}
      {deleted ? (
        <Alert text="Šis pasūtījums ir miskastē." tone="warn">
          <button type="button" disabled={busy} onClick={onRestore}>
            Atjaunot
          </button>
        </Alert>
      ) : null}
    </>
  );
  const menuAct = (fn: () => void) => () => {
    setMoreOpen(false);
    fn();
  };
  const menu = (
    <Sheet open={moreOpen} title="Darbības" onClose={() => setMoreOpen(false)}>
      <Grp>
        <Row tt="Saglabāt" onClick={menuAct(() => void onSave())} />
        <Row tt={orderPdfBusy ? "PDF…" : "Līgums PDF"} disabled={orderPdfBusy} onClick={menuAct(onPdf)} />
        <Row tt="Izveidot piedāvājumu" onClick={menuAct(onCreateOffer)} />
        {canEmail ? <Row tt="Rakstīt e-pastu" onClick={menuAct(() => openMail(""))} /> : null}
      </Grp>
      <Grp>
        {orderStage !== "inactive" ? <Row tt="Atzīmēt kā neaktīvu" onClick={menuAct(() => onSetStage("inactive"))} /> : null}
        {deleted ? null : <Row tt="Dzēst pasūtījumu" disabled={busy} onClick={menuAct(onDeleteOrder)} />}
      </Grp>
    </Sheet>
  );
  const ordered = irissTileDate(rec.orderDate);

  if (tab === "overview" && (!phone || section === null)) {
    return (
      <Page bar={false} className={order.page}>
        <div className={order.wrap}>
          <TopRow back="Pasūtījumi" backHref="/admin/iriss/pasutijumi" status={status} end={more} />
          <div className={order.cols}>
            <div>
              <OrderHead title={title} sub={[clientName, ordered].filter(Boolean).join(", ")} canCall={canCall} onCall={onCall} onWhatsapp={() => onWhatsappText("")} />
              {alerts}
              <IrissOrderStageBar rec={rec} signals={stageSignals} onChange={onSetStage} />
              <Grp>
                <Lines lines={irissOrderCriteriaLines(allTiles)} active={activeLine} onOpen={openSection} />
                <GapsRow gaps={irissOrderGaps(allTiles)} onOpen={openSection} />
              </Grp>
              <Grp>
                <Row
                  tt={listingCount > 0 ? "Sludinājumi" : "Meklēt sludinājumus"}
                  val={irissOrderListingsLabel(listingCount, newCount)}
                  chv
                  onClick={openListings}
                  data="search"
                />
                {pdRows.filter((row, i) => i === 0 || row.carConflict).map((row) => (
                  <Row
                    key={row.id}
                    tt={row.title || irissPdNumberLabel(row.number)}
                    sb={[irissPdNumberLabel(row.number), row.price ? formatIrissPdPrice(row.price) : "", row.carConflict ? "Auto aizņemts" : ""].filter(Boolean).join(" · ")}
                    clamp={1}
                    dot={row.carConflict ? "warn" : undefined}
                    val={IRISS_PD_STATUS_LV[irissPdRowEffectiveStatus(row, Date.now())]}
                    href={`/admin/iriss/piedavajumi/${row.id}`}
                    chv
                  />
                ))}
                {offerTotal > 0 ? <Row tt={pdRows.length ? "Visi piedāvājumi" : "Piedāvājumi"} val={offerTotal} chv onClick={() => setTab("offers")} data="offers" /> : null}
                <Row act tt="Izveidot piedāvājumu" onClick={onCreateOffer} />
              </Grp>
              <Grp>
                <Lines lines={irissOrderMoneyLines(allTiles, tameHasCar)} active={activeLine} onOpen={openSection} />
              </Grp>
              <Grp>
                {offerTotal > 0 ? null : <Row tt="Piedāvājumi un atbildes" chv onClick={() => setTab("offers")} data="offers" />}
                <Row tt="Komunikācija" val={commCount || null} chv onClick={() => setTab("communication")} data="communication" />
                <Row tt="Dokumenti un foto" val={docCount || null} chv onClick={() => setTab("documents")} data="documents" />
                <Row tt="Sludinājumu saites" val={linkCount || null} chv on={!phone && deskSection.id === "links"} onClick={() => openSection("links")} data="links" />
                <Row tt="Statuss un vēsture" chv on={!phone && deskSection.id === "status"} onClick={() => openSection("status")} data="status" />
                <SwitchRow label="Meklēt jaunus sludinājumus" checked={isIrissPasutijumsSearchOn(rec)} onChange={onSetSearch} />
              </Grp>
            </div>
            {phone ? null : (
              <aside className={order.panel} data-order-section={deskSection.id} aria-label={IRISS_ORDER_SECTION_TITLE[deskSection.id]}>
                <h2>{IRISS_ORDER_SECTION_TITLE[deskSection.id]}</h2>
                {sectionBody(deskSection.id)}
              </aside>
            )}
          </div>
        </div>
        {menu}
      </Page>
    );
  }

  if (tab === "overview" && section) {
    return (
      <Page bar={false} className={order.page}>
        {backRow}
        <LargeTitle>{IRISS_ORDER_SECTION_TITLE[section]}</LargeTitle>
        {alerts}
        <div data-order-section={section}>{sectionBody(section)}</div>
        {menu}
      </Page>
    );
  }

  return (
    <div className={cx("ios-t", order.view)}>
      <div className={order.wrap}>
      <div className={cx(iosStyles.page, order.viewHead)} data-ios-page="">
        {backRow}
        <OrderHead title={VIEW_TITLE[tab]} sub={[title, clientName].filter(Boolean).join(", ")} canCall={canCall} onCall={onCall} onWhatsapp={() => onWhatsappText("")} />
        {alerts}
      </div>
      <div data-iriss-order-room={dark ? "tumss" : "1"} className={cx("min-w-0", order.viewBody)}>
      {phone ? null : tabs}
      {tab === "search" ? (
        <div className="iriss-mekletajs-view mt-3 min-w-0 space-y-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-[22px] bg-[var(--s1)] px-3 py-2.5 shadow-[var(--sh)]">
            <b className="text-[12px] text-[var(--ink)]">KRITĒRIJI</b>
            {chips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={openCriteria}
                className={`inline-flex h-[26px] max-w-full items-center truncate whitespace-nowrap rounded-full px-3 text-[12px] font-semibold ${
                  chip.tone === "required"
                    ? "bg-[color-mix(in_srgb,var(--bad)_12%,transparent)] text-[var(--bad)]"
                    : "bg-[var(--fill)] text-[var(--ink2)]"
                }`}
              >
                {chip.label}
              </button>
            ))}
            <button type="button" onClick={openCriteria} className={`${roomBtn} ml-auto h-9 min-h-9`}>
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Visi kritēriji
            </button>
            {criteriaOn ? (
              <button type="button" className="inline-flex h-[26px] items-center whitespace-nowrap rounded-full bg-[var(--chip-active-bg)] px-3 text-[12px] font-semibold text-[var(--chip-active-fg)]" onClick={() => setCriteriaOn(false)}>
                Filtrs ieslēgts
              </button>
            ) : null}
            <Link href={searchHref} className="iriss-ink-link text-[13px] font-semibold text-[var(--ink)]">
              Atvērt meklētājā
            </Link>
          </div>
          <p className="text-[12px] leading-snug text-[var(--ink2)]">
            Tie paši jau nolasītie auto, kas Klientu filtros ir piesaistīti šim pasūtījumam. Izsoles nāk no saišu nolasīšanas. mobile.de un AutoScout24 nāk no ielādes zemāk.
          </p>
          <IrissMarketplaceLoadPanel orderId={rec.id} onLoaded={onMarketplaceLoaded} onFixCriteria={openCriteria} />
          {listingsCache === "off" ? (
            <p className="rounded-[18px] bg-[var(--s1)] px-3 py-2 text-[13px] text-[var(--ink)] shadow-[var(--sh)]">
              Sludinājumu kešs nav ieslēgts. Maksas avoti netiek prasīti.
            </p>
          ) : null}
          <div className="flex max-w-full flex-wrap gap-1.5" role="tablist" aria-label="Sludinājumu statuss">
            {IRISS_SEARCH_BUCKETS.map((item) => {
              const active = bucket === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setBucket(item.id)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                    active
                      ? "bg-[var(--chip-active-bg)] text-[var(--chip-active-fg)]"
                      : "bg-[var(--s1)] text-[var(--ink2)] shadow-[var(--sh)]"
                  }`}
                >
                  {item.label}
                  <em className="ml-1.5 rounded-full bg-[color-mix(in_srgb,currentColor_14%,transparent)] px-1.5 py-px text-[11px] font-semibold not-italic">{bucketCounts[item.id]}</em>
                </button>
              );
            })}
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-1.5" role="tablist" aria-label="Cenas filtrs">
            {(["all", "down", "up"] as const).map((id) => {
              const active = priceFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPriceFilter(id)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                    active
                      ? "bg-[var(--chip-active-bg)] text-[var(--chip-active-fg)]"
                      : "bg-[var(--s1)] text-[var(--ink2)] shadow-[var(--sh)]"
                  }`}
                >
                  {id === "all" ? "Cenas visām" : irissPriceChipFilterLabel(id)}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPriceFilterOpen(true)}
              className="rounded-full bg-[var(--s1)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] shadow-[var(--sh)]"
            >
              Cenas filtrs
            </button>
          </div>
          {shownHits.length === 0 ? (
            <p className="rounded-[22px] bg-[var(--s1)] px-4 py-6 text-[14px] text-[var(--ink2)] shadow-[var(--sh)]">
              {listingsCache === "off" ? "Kešā nav ko rādīt." : "Šajā statusā nav sludinājumu."}
            </p>
          ) : (
            <ul className="space-y-3">
              {shownHits.map((hit) => {
                const auctionUrl = irissHitAuctionUrl(hit);
                const extraLinks = (hit.sourceLinks ?? []).filter((link) => link.url && link.url !== auctionUrl);
                return (
                <li key={hit.id} className="min-w-0">
                  <IrissOrderRoomHitCard
                    hit={hit}
                    budget={budget}
                    isFav={favIds.has(hit.id)}
                    dismissed={dismissed.has(hit.id)}
                    auctionUrl={auctionUrl}
                    onToggleFav={() => toggleFav(hit.id)}
                    onDismiss={() => void setHitHidden(hit, true)}
                    onRestore={() => void setHitHidden(hit, false)}
                    matchSection={
                      <IrissOrderMatchBoundary>
                        <IrissOrderHitMatchChrome
                          hit={hit}
                          rec={rec}
                          hitStatus={hitStatus}
                          duplicateLinks={duplicates[hit.id] ?? []}
                          onStatus={(status) => void setListingStatus(hit, status)}
                          onStatusRestored={(status) => setHitStatus((prev) => ({ ...prev, [hit.id]: status }))}
                        />
                      </IrissOrderMatchBoundary>
                    }
                    actions={
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <p className="w-full text-[12px] font-semibold text-[var(--ink2)]">{formatIrissHitSourceLine(hit.platform, hit.countryCode)}</p>
                        <button type="button" onClick={() => onPrepareOffer(hit)} className={roomBtn}>
                          Sagatavot piedāvājumu
                        </button>
                        {auctionUrl ? (
                          <a href={auctionUrl} target="_blank" rel="noopener" className={roomBtnDark}>
                            Atvērt izsolē
                          </a>
                        ) : null}
                        <IrissOverflowMenu label="Vairāk">
                          <IrissOverflowItem href={searchHref}>Atvērt meklētājā</IrissOverflowItem>
                          {extraLinks.map((link) => (
                            <IrissOverflowItem key={link.url} href={link.url}>
                              Atvērt {link.platform === "mobilede" ? "mobile.de" : link.platform === "autoscout24" ? "AutoScout24" : "portālā"}
                            </IrissOverflowItem>
                          ))}
                          {dismissed.has(hit.id) ? (
                            <IrissOverflowItem onClick={() => void setHitHidden(hit, false)}>Rādīt atkal</IrissOverflowItem>
                          ) : (
                            <IrissOverflowItem onClick={() => void setHitHidden(hit, true)}>Nav interesanti</IrissOverflowItem>
                          )}
                        </IrissOverflowMenu>
                      </div>
                    }
                  />
                </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      {tab === "offers" ? (
        <div className="iriss-mekletajs-view mt-3 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[15px] font-semibold text-[var(--ink)]">Piedāvājumi · {rec.offers.length + pdRows.length}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={onCreateOffer} className={roomBtnDark}>
                <Plus className="h-4 w-4" aria-hidden />
                Izveidot piedāvājumu
              </button>
              <IrissOverflowMenu label="Vairāk">
                <IrissOverflowItem href={IRISS_PD_NEW_PATH}>
                  Jauns piedāvājums bez klienta datiem
                </IrissOverflowItem>
              </IrissOverflowMenu>
            </div>
          </div>
          {pdRows.length > 0 ? (
            <ul className="grid min-w-0 gap-3" data-pd-rows="">
              {pdRows.map((row) => {
                const status = irissPdRowEffectiveStatus(row, Date.now());
                return (
                  <li key={row.id} className="min-w-0 overflow-hidden rounded-[22px] bg-[var(--s1)] shadow-[var(--sh)]">
                    <Link href={`/admin/iriss/piedavajumi/${row.id}`} className="flex items-center gap-3 p-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[14px] font-bold leading-snug text-[var(--ink)]">{row.title || irissPdNumberLabel(row.number)}</p>
                          <span className="shrink-0 rounded-full bg-[var(--fill)] px-2 py-0.5 text-[11px] font-bold text-[var(--ink2)]">{IRISS_PD_STATUS_LV[status]}</span>
                        </div>
                        <p className="mt-1 text-[12px] text-[var(--ink2)]">
                          {irissPdNumberLabel(row.number)}
                          {row.validUntil ? ` · līdz ${formatOfferValidUntilLv(row.validUntil)}` : ""}
                        </p>
                        <p className="mt-1 text-[18px] font-extrabold text-[var(--ink)]">{formatIrissPdPrice(row.price) || "Cena nav"}</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {rec.offers.length === 0 ? (
            pdRows.length === 0 ? (
              <p className="rounded-[22px] bg-[var(--s1)] px-4 py-6 text-[14px] text-[var(--ink2)] shadow-[var(--sh)]">Šim klientam vēl nav piedāvājumu.</p>
            ) : null
          ) : (
            <ul className="grid min-w-0 gap-3">
              {rec.offers.map((offer, index) => {
                const total = irissOrderRoomOfferTotal(offer);
                const thumb = irissOrderRoomOfferThumb(offer, rec.id);
                const link = offerLinks.find((item) => item.offerId === offer.id) ?? null;
                const badge = offerPortfolioBadge(offer, link);
                const sent = link ? formatIrissOfferLinkStamp(link.createdAt) : "";
                const opened = link && link.viewCount > 0 ? formatIrissOfferLinkStamp(link.statusAt) : "";
                const source = [offerSourceLabel(offer.sourceRef), offer.auctionPlatform.trim()].filter(Boolean).join(" · ");
                return (
                  <li key={offer.id} className="min-w-0 overflow-hidden rounded-[22px] bg-[var(--s1)] shadow-[var(--sh)]">
                    <div className="flex items-center gap-3 p-3">
                      <div className="relative h-14 w-[70px] shrink-0 overflow-hidden rounded-lg bg-[var(--fill)]">
                        {thumb ? (
                          <IrissLazyImage
                            src={listingDisplayImageUrl({ url: thumb, maxWidth: 480 })}
                            alt=""
                            sizes="70px"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[14px] font-bold leading-snug text-[var(--ink)]">{offer.title || `Piedāvājums ${index + 1}`}</p>
                          <span className="flex shrink-0 items-center gap-1">
                            {/* P4 (Nils 20.11): vecie /p/ piedāvājumi - tikai lasīšanai. */}
                            <span className="rounded-full bg-[var(--fill)] px-2 py-0.5 text-[11px] font-bold text-[var(--ink)]" data-legacy-offer="">Vecā forma</span>
                            <span className="rounded-full bg-[var(--fill)] px-2 py-0.5 text-[11px] font-bold text-[var(--ink2)]">{badge.label}</span>
                          </span>
                        </div>
                        <p className="mt-1 text-[13px] text-[var(--ink)]">{offer.brandModel.trim() || "Marka nav norādīta"}</p>
                        <p className="mt-1 text-[18px] font-extrabold text-[var(--ink)]">{total != null ? listingFmtEur(total) : "Cena nav"}</p>
                        {source ? <p className="mt-1 text-[12px] font-semibold text-[var(--ink2)]">{source}</p> : null}
                        <p className="mt-1 text-[12px] text-[var(--ink2)]">
                          {sent ? `Nosūtīts ${sent}` : "Nav nosūtīts"}
                          {opened ? ` · pēd. atvēra ${opened}` : ""}
                          {link?.viewCount ? ` · Atvērts ${link.viewCount}×` : ""}
                          {link?.question ? ` · ${link.question}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="space-y-2 px-3 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => onEditOffer(offer)} className={roomBtn}>
                          Atvērt
                        </button>
                        {onLegacyToPd ? (
                          <button type="button" onClick={() => onLegacyToPd(offer)} disabled={legacyToPdBusyId !== ""} className={roomBtnDark}>
                            {legacyToPdBusyId === offer.id ? "Veido..." : "Jauns PD uz šī bāzes"}
                          </button>
                        ) : null}
                        <IrissOverflowMenu label="Vairāk">
                          <IrissOverflowItem onClick={() => onOpenOfferPdf(offer.id)}>PDF</IrissOverflowItem>
                          <IrissOverflowItem onClick={() => onOpenOfferPdf(offer.id, true)}>PDF bez attēliem</IrissOverflowItem>
                        </IrissOverflowMenu>
                      </div>
                      <IrissOfferClientLinkBar
                        offerId={offer.id}
                        link={link}
                        phone={rec.phone}
                        email={rec.email}
                        vehicle={offer.brandModel.trim() || offer.title}
                        busy={linkBusyId === offer.id}
                        deadlineAt={offer.validUntilAt ?? ""}
                        deadlineDate={offer.validUntil ?? ""}
                        readOnly
                        onCreate={(expiresInDays) => void mutateOfferLink(offer.id, { action: "create", expiresInDays })}
                        onRevoke={() => void mutateOfferLink(offer.id, { action: "revoke" })}
                        onExtend={(validUntilAt) => void mutateOfferLink(offer.id, { action: "extend", validUntilAt })}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <details className="rounded-[22px] bg-[var(--s1)] p-4 shadow-[var(--sh)]">
            <summary className="cursor-pointer text-[14px] font-semibold text-[var(--ink)]">
              Sludinājumu saites · {irissOrderRoomListingLinkCount(rec)}
            </summary>
            <p className="mt-2 text-[12px] text-[var(--ink2)]">
              {formatIrissOffersLinksSummary(rec)}. Klikšķis atver Nolasīt, filtru, Pievienot saiti, Atjaunot eCarsTrade.
            </p>
            <IrissListingPlatformsFields
              rec={rec}
              onPatch={onPatchRecord}
              onReadLink={onReadLink}
              readingUrl={readingUrl}
              readCountByUrl={readCountByUrl}
            />
            <IrissOrderSectionSaveButton disabled={busy || orderPdfBusy} onSave={onSave} />
          </details>
          {rec.offers.length > 0 ? (
            <section className={cardClass}>
              <CardTitle>Atbilžu vēsture</CardTitle>
              {replies.length === 0 ? (
                <p className="text-[13px] text-[var(--ink2)]">Klientu atbilžu vēl nav.</p>
              ) : (
                <ul>
                  {replies.map((row) => (
                    <li key={row.id} className="flex items-start justify-between gap-3 border-b border-dashed border-[var(--hair)] py-1.5 text-[13px] last:border-0">
                      <span className="min-w-0">{row.text}</span>
                      <span className="shrink-0 text-[12px] text-[var(--ink2)]">{row.side}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === "communication" ? (
        <div className="iriss-komunikacija-view mt-3 grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
          <section className={`${cardClass} flex min-h-[420px] flex-col space-y-2`}>
            <IrissCommunicationTimeline
              items={commTimeline}
              filter={commFilter}
              onFilter={setCommFilter}
              typeFilter={commTypeFilter}
              onTypeFilter={setCommTypeFilter}
            />
            <div className="mt-auto border-t border-[var(--hair)] pt-3">
              <div className="mb-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={actionBtn}
                  onClick={() =>
                    onPatchRecord({
                      communicationEvents: [
                        ...(rec.communicationEvents ?? []),
                        newIrissCommunicationEvent("whatsapp", "Nosūtīts WhatsApp", { status: "sent", body: composer }),
                      ],
                    })
                  }
                >
                  Nosūtīts
                </button>
                <button
                  type="button"
                  className={actionBtn}
                  onClick={() =>
                    onPatchRecord({
                      communicationEvents: [
                        ...(rec.communicationEvents ?? []),
                        newIrissCommunicationEvent("call", "Klienta atbilde", { status: "answered", body: composer }),
                      ],
                    })
                  }
                >
                  Klienta atbilde
                </button>
                <button
                  type="button"
                  className={actionBtn}
                  onClick={() =>
                    onPatchRecord({
                      communicationEvents: [
                        ...(rec.communicationEvents ?? []),
                        newIrissCommunicationEvent("call", "Neatzīmēts zvans", { status: "missed" }),
                      ],
                    })
                  }
                >
                  Neatzīmēt
                </button>
              </div>
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end">
                <label className="block min-w-0 flex-1">
                  <span className="sr-only">Ziņa</span>
                  <textarea className={areaClass} value={composer} placeholder="Rakstīt piezīmi vai WhatsApp melnrakstu…" aria-label="Ziņas teksts" onChange={(e) => setComposer(e.target.value)} />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={actionBtn}
                    onClick={() => {
                      const next = appendIrissOrderRoomNote(rec.notes, composer, new Date().toISOString());
                      if (next === rec.notes) return;
                      onAppendNote(composer);
                      setComposer("");
                    }}
                  >
                    Piezīme
                  </button>
                  <button type="button" className={roomBtnWa} disabled={!canCall} onClick={() => onWhatsappText(composer)}>
                    Atvērt WhatsApp
                  </button>
                  {canEmail ? (
                    <button type="button" className={actionBtn} onClick={() => openMail(composer)}>
                      E-pasts
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
          <aside className="space-y-3">
            <section className={cardClass}>
              <CardTitle>Ātrā saziņa</CardTitle>
              <div className="grid gap-2">
                <p className="text-[14px] font-semibold text-[var(--ink)]">{rec.phone.trim() || "Tālrunis nav"}</p>
                <button type="button" className={`${roomBtn} md:hidden`} disabled={!canCall} onClick={onCall}>
                  <Phone className="h-4 w-4" aria-hidden />
                  Zvanīt
                </button>
                <button type="button" className={`${roomBtnWa} w-full`} disabled={!canCall} onClick={() => onWhatsappText(composer)}>
                  WhatsApp
                </button>
                {canEmail ? (
                  <button type="button" className={roomBtn} onClick={() => openMail(composer)}>
                    <Mail className="h-4 w-4" aria-hidden />
                    {rec.email.trim()}
                  </button>
                ) : null}
              </div>
            </section>
            <section className={`${cardClass} max-lg:hidden`}>
              <CardTitle>Piezīmes</CardTitle>
              <textarea className={areaClass} aria-label="Piezīmes" value={rec.notes} onChange={(e) => onPatch("notes", e.target.value)} />
            </section>
            <section className={cardClass}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <CardTitle>Šabloni</CardTitle>
                <span className="lg:hidden">
                  <IrissOverflowMenu label="Piezīmes">
                    <IrissOverflowItem>
                      <label className="block w-full">
                        <span className="mb-1 block text-[11px] font-semibold text-[var(--ink2)]">Piezīmes</span>
                        <textarea className={areaClass} aria-label="Piezīmes" value={rec.notes} onChange={(e) => onPatch("notes", e.target.value)} />
                      </label>
                    </IrissOverflowItem>
                  </IrissOverflowMenu>
                </span>
              </div>
              <ul>
                {IRISS_ORDER_ROOM_TEMPLATES.map((template) => (
                  <li key={template.id} className="border-b border-dashed border-[var(--hair)] last:border-0">
                    <button type="button" className="flex w-full items-center justify-between py-2 text-left text-[13px] text-[var(--ink)]" onClick={() => setComposer(template.text)}>
                      <span>{template.label}</span>
                      <ChevronRight className="h-4 w-4 text-[var(--ink3)]" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      ) : null}

      {tab === "documents" ? (
        <div className="iriss-dokumenti-view mt-3 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[15px] font-semibold text-[var(--ink)]">Saglabātie dokumenti</p>
            <IrissOverflowMenu label="Ģenerēt" triggerClassName="inline-flex h-10 items-center rounded-full bg-[var(--chip-active-bg)] px-3.5 text-[13px] font-semibold text-[var(--chip-active-fg)]">
              <IrissOverflowItem disabled={orderPdfBusy} onClick={onPdf}>
                {orderPdfBusy ? "PDF..." : "Līgums"}
              </IrissOverflowItem>
              <IrissOverflowItem onClick={() => openSection("tame")}>
                Tāme
              </IrissOverflowItem>
              <IrissOverflowItem onClick={onCreateOffer}>Piedāvājums</IrissOverflowItem>
            </IrissOverflowMenu>
          </div>
          <ul className="space-y-2">
            {generatedDocs.filter((doc) => doc.kind !== "contract").map((doc) => (
              <li key={doc.id} className={`${cardClass} flex flex-wrap items-center gap-2`}>
                <FileText className="h-5 w-5 text-[var(--ink3)]" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-[var(--ink)]">{doc.name}</p>
                  <p className="text-[11.5px] text-[var(--ink2)]">
                    {generatedDocumentKindLabel(doc.kind)}
                    {formatGeneratedDocumentWhen(doc.createdAt) ? ` · ${formatGeneratedDocumentWhen(doc.createdAt)}` : ""}
                    {doc.size ? ` · ${formatGeneratedDocumentSize(doc.size)}` : ""}
                  </p>
                </div>
                <a
                  className={roomBtn}
                  href={`/api/admin/iriss-pasutijumi/${encodeURIComponent(rec.id)}/generated-document/${encodeURIComponent(doc.id)}`}
                >
                  Atvērt
                </a>
                <a
                  className={roomBtn}
                  href={`/api/admin/iriss-pasutijumi/${encodeURIComponent(rec.id)}/generated-document/${encodeURIComponent(doc.id)}`}
                >
                  <FileDown className="h-4 w-4" aria-hidden />
                  Lejupielādēt
                </a>
              </li>
            ))}
            {/* Nils 29.10: līgums vienā rindā - «Atvērt» saglabāto, «Ģenerēt no jauna» izveido jaunu (agrāk divas rindas). */}
            <li className={`${cardClass} flex flex-wrap items-center gap-2`}>
              <FileText className="h-5 w-5 text-[var(--ink3)]" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-[var(--ink)]">Pasūtījuma līgums</p>
                <p className="text-[11.5px] text-[var(--ink2)]">
                  {latestContract
                    ? [latestContract.name, formatGeneratedDocumentWhen(latestContract.createdAt), latestContract.size ? formatGeneratedDocumentSize(latestContract.size) : ""]
                        .filter(Boolean)
                        .join(" · ")
                    : "Vēl nav ģenerēts"}
                </p>
              </div>
              {latestContract ? (
                <a
                  className={roomBtn}
                  href={`/api/admin/iriss-pasutijumi/${encodeURIComponent(rec.id)}/generated-document/${encodeURIComponent(latestContract.id)}`}
                >
                  Atvērt
                </a>
              ) : null}
              <button type="button" className={roomBtn} onClick={onPdf} disabled={orderPdfBusy}>
                <FileDown className="h-4 w-4" aria-hidden />
                {orderPdfBusy ? "Ģenerē..." : latestContract ? "Ģenerēt no jauna" : "Ģenerēt"}
              </button>
            </li>
            <li className={`${cardClass} flex flex-wrap items-center gap-2`}>
              <FileText className="h-5 w-5 text-[var(--ink3)]" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[var(--ink)]">Izmaksu tāme</p>
                <p className="text-[11.5px] text-[var(--ink2)]">Dzintarzeme Auto</p>
              </div>
              <button
                type="button"
                className={roomBtn}
                onClick={() => openSection("tame")}
              >
                Atvērt
              </button>
            </li>
            {rec.offers.map((offer, index) => (
              <li key={offer.id} className={`${cardClass} flex flex-wrap items-center gap-2`}>
                <FileText className="h-5 w-5 text-[var(--ink3)]" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-[var(--ink)]">{offer.title || `Piedāvājums ${index + 1}`} PDF</p>
                  <p className="text-[11.5px] text-[var(--ink2)]">{offer.brandModel.trim() || "PDF no saglabātā piedāvājuma"}</p>
                </div>
                <button type="button" className={roomBtn} onClick={() => onOpenOfferPdf(offer.id)}>
                  Atvērt
                </button>
                <button type="button" className={roomBtn} onClick={() => onOpenOfferPdf(offer.id)} aria-label="Lejupielādēt piedāvājumu">
                  <FileDown className="h-4 w-4" aria-hidden />
                  Lejupielādēt
                </button>
              </li>
            ))}
          </ul>
          <p className="sr-only">Ģenerēt</p>
          <IrissOrderPhotoAlbumSection
            albumId="inspection"
            album={rec.inspectionPhotos}
            onChange={(next) => onPatchRecord({ inspectionPhotos: next })}
            onFiles={(files) => onAlbumFiles?.("inspection", files)}
            busy={albumBusy}
            onCopyToOffer={() => {
              const last = rec.offers[rec.offers.length - 1];
              if (!last || !rec.inspectionPhotos?.attachments.length) return;
              onPatchRecord({
                offers: rec.offers.map((offer) =>
                  offer.id === last.id
                    ? { ...offer, attachments: [...offer.attachments, ...rec.inspectionPhotos!.attachments].slice(0, 60) }
                    : offer,
                ),
              });
            }}
          />
          <IrissOrderPhotoAlbumSection
            albumId="documents"
            album={rec.documentPhotos}
            onChange={(next) => onPatchRecord({ documentPhotos: next })}
            onFiles={(files) => onAlbumFiles?.("documents", files)}
            busy={albumBusy}
            onCopyToOffer={() => {
              const last = rec.offers[rec.offers.length - 1];
              if (!last || !rec.documentPhotos?.attachments.length) return;
              onPatchRecord({
                offers: rec.offers.map((offer) =>
                  offer.id === last.id
                    ? { ...offer, attachments: [...offer.attachments, ...rec.documentPhotos!.attachments].slice(0, 60) }
                    : offer,
                ),
              });
            }}
          />
        </div>
      ) : null}
      {criteriaOpen ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-end bg-[#0f172a66] md:items-stretch" role="presentation" {...criteriaBackdropClose}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="iriss-room-criteria-title"
            className="flex max-h-[88dvh] w-full max-w-[440px] flex-col rounded-t-[22px] bg-white shadow-xl md:h-full md:max-h-none md:rounded-l-[22px] md:rounded-tr-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[var(--iriss-line)] px-4 py-3">
              <div>
                <h2 id="iriss-room-criteria-title" className="text-[16px] font-semibold">
                  Klienta kritēriji
                </h2>
                <p className="text-[12px] text-[var(--color-provin-muted)]">Izmaiņas saglabājas pasūtījumā un sašaurina jau nolasītos auto.</p>
              </div>
              <button type="button" aria-label="Aizvērt" onClick={() => setCriteriaOpen(false)} className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-3 overflow-y-auto px-4 py-3 sm:grid-cols-2">
              {(
                [
                  ["totalBudget", "Budžets līdz"],
                  ["productionYears", "Gadi"],
                  ["preferredColors", "Krāsa"],
                  ["maxMileage", "Max km"],
                  ["interiorFinish", "Salons"],
                  ["modelExtension", "Modeļa paplašinājums"],
                ] as const
              ).map(([key, label]) => (
                <Field
                  key={key}
                  label={label}
                  value={criteriaDraft[key]}
                  onChange={(value) => setCriteriaDraft((prev) => ({ ...prev, [key]: value }))}
                />
              ))}
              {/* Nils 30.10: tās pašas vairāku izvēļu pogas kā filtru kartītē (vienas izvēles saraksts pārrakstītu «Dīzelis, Benzīns»). */}
              <div className="sm:col-span-2">
                <MultiChips label="Degviela" kind="fuel" value={criteriaDraft.engineType} onChange={(value) => setCriteriaDraft((prev) => ({ ...prev, engineType: value }))} />
              </div>
              <div className="sm:col-span-2">
                <MultiChips label="Ātrumkārba" kind="gearbox" value={criteriaDraft.transmission} onChange={(value) => setCriteriaDraft((prev) => ({ ...prev, transmission: value }))} />
              </div>
              <div className="sm:col-span-2">
                <MultiChips label="Virsbūve" kind="body" value={criteriaDraft.bodyType} onChange={(value) => setCriteriaDraft((prev) => ({ ...prev, bodyType: value }))} />
              </div>
              <div className="sm:col-span-2">
                <MultiChips label="Piedziņa" kind="drive" value={criteriaDraft.driveType} onChange={(value) => setCriteriaDraft((prev) => ({ ...prev, driveType: value }))} />
              </div>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">Obligātās prasības</span>
                <textarea className={areaClass} value={criteriaDraft.equipmentRequired} onChange={(e) => setCriteriaDraft((prev) => ({ ...prev, equipmentRequired: e.target.value }))} />
              </label>
              <div className="sm:col-span-2">
                <IrissInternalNoteField
                  label="Piezīmes aģentam"
                  value={criteriaDraft.agentNotes}
                  onChange={(value) => setCriteriaDraft((prev) => ({ ...prev, agentNotes: value }))}
                  className={areaClass}
                />
              </div>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">Vēlamās prasības</span>
                <textarea className={areaClass} value={criteriaDraft.equipmentDesired} onChange={(e) => setCriteriaDraft((prev) => ({ ...prev, equipmentDesired: e.target.value }))} />
              </label>
              <div className="sm:col-span-2">
                <p className="mb-1 text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">Izslēgt</p>
                <div className="flex flex-wrap gap-1.5">
                  {irissOrderRoomExcludeTokens(criteriaDraft.nonPreferredColors).map((token) => (
                    <button
                      key={token}
                      type="button"
                      className="rounded-full bg-rose-50 px-2 py-1 text-[12px] font-medium text-rose-800"
                      onClick={() =>
                        setCriteriaDraft((prev) => ({
                          ...prev,
                          nonPreferredColors: irissOrderRoomExcludeTokens(prev.nonPreferredColors)
                            .filter((item) => item !== token)
                            .join(", "),
                        }))
                      }
                    >
                      {token} ×
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <input className={fieldClass} value={excludeDraft} aria-label="Pievienot izņēmumu" onChange={(e) => setExcludeDraft(e.target.value)} />
                  <button
                    type="button"
                    className={actionBtn}
                    onClick={() => {
                      const token = excludeDraft.trim();
                      if (!token) return;
                      const next = [...irissOrderRoomExcludeTokens(criteriaDraft.nonPreferredColors), token];
                      setCriteriaDraft((prev) => ({ ...prev, nonPreferredColors: next.join(", ") }));
                      setExcludeDraft("");
                    }}
                  >
                    Pievienot
                  </button>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--iriss-line)] px-4 py-3">
              <button type="button" className={actionBtn} onClick={() => setCriteriaOpen(false)}>
                Atcelt
              </button>
              <button type="button" disabled={criteriaBusy} onClick={() => void saveCriteria()} className={roomBtnPrimary}>
                {criteriaBusy ? "Saglabā…" : "Saglabāt un filtrēt"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {priceFilterOpen ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[rgba(20,24,35,0.2)] p-3 md:items-center" role="presentation">
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-[22px] bg-[var(--s1)] p-4 shadow-[var(--gsh)]">
            <p className="text-[15px] font-semibold text-[var(--ink)]">Cenas filtrs</p>
            <div className="mt-3 flex flex-col gap-2">
              {(["all", "down", "up"] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setPriceFilter(id);
                    setPriceFilterOpen(false);
                  }}
                  className={`rounded-[14px] px-3 py-2.5 text-left text-[13px] font-semibold ${
                    priceFilter === id
                      ? "bg-[var(--chip-active-bg)] text-[var(--chip-active-fg)]"
                      : "bg-[var(--fill)] text-[var(--ink)]"
                  }`}
                >
                  {id === "all" ? "Cenas visām" : irissPriceChipFilterLabel(id)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-full bg-[var(--fill)] text-[13px] font-semibold"
              onClick={() => setPriceFilterOpen(false)}
            >
              Atcelt
            </button>
          </div>
        </div>
      ) : null}
      </div>
      {menu}
      </div>
    </div>
  );
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

function IrissOrderHitMatchChrome({
  hit,
  rec,
  hitStatus,
  duplicateLinks,
  onStatus,
  onStatusRestored,
}: {
  hit: IrissOrderRoomHit;
  rec: IrissPasutijumsRecord;
  hitStatus: Record<string, IrissListingHitStatus>;
  duplicateLinks: IrissVinDuplicateLink[];
  onStatus: (status: IrissListingHitStatus) => void;
  onStatusRestored: (status: IrissListingHitStatus) => void;
}) {
  let match: ReturnType<typeof irissOrderRoomMatch> | null = null;
  try {
    match = irissOrderRoomMatch(rec, hit);
  } catch {
    return <IrissOrderMatchFallback />;
  }
  const status = irissHitStatusOf(hitStatus, hit.id);
  const showNew = status === "jauns" || (irissHitStatusIsUnset(hitStatus, hit.id) && hit.change === "new");
  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {showNew ? <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900">Jauns</span> : null}
        <IrissVinDuplicateMark links={duplicateLinks} />
        {hit.change === "price_changed" ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">Cena</span> : null}
        {match.badges.map((badge) => (
          <span key={badge.id} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.pass ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
            {badge.pass ? "✓ " : ""}
            {badge.label}
          </span>
        ))}
        {match.percent != null ? (
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">atbilst {match.percent}%</span>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-1" role="group" aria-label="Sludinājuma statuss">
        {IRISS_LISTING_HIT_STATUSES.map((item) => {
          const on = status === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={on}
              onClick={() => onStatus(item)}
              className={`min-h-11 rounded-full px-3 py-2 text-[13px] font-semibold ${
                on ? "bg-[var(--iriss-graphite)] text-white" : "bg-white text-[var(--iriss-ink)] ring-1 ring-[var(--iriss-line)]"
              }`}
            >
              {IRISS_LISTING_HIT_STATUS_LV[item]}
            </button>
          );
        })}
      </div>
      <AdminChangeHistoryButton
        kind="iriss-listing"
        recordId={listingHistoryRecordId(rec.id, hit.id)}
        endpoint="/api/admin/change-history"
        className="mt-2"
        onRestored={(body) => {
          const status = body.record?.status;
          if (typeof status === "string" && isIrissListingHitStatus(status)) onStatusRestored(status);
        }}
      />
    </>
  );
}

