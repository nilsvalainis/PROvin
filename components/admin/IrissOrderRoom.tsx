"use client";

import { IRISS_PD_NEW_PATH } from "@/lib/iriss-pd-entry";
import { offerSourceLabel } from "@/lib/iriss-stock-photos";
import { AdminSaveButton, useSaveMessageState } from "@/components/admin/AdminSaveButton";
import { ChevronRight, FileDown, FileText, Mail, Pencil, Phone, Plus, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { IRISS_EQUIPMENT_CHIPS, IRISS_ORDER_STEPS, equipmentHas, seatsRange, seatsValue, toggleEquipment } from "@/lib/iriss-order-steps";
import { irissMergedInternalNotes, irissOrderProgress, irissOrderStepStatuses, irissWhatsAppAppHref, type IrissOrderStepStatus } from "@/lib/iriss-order-completion";
import {
  IRISS_CLIENT_FINANCING_PRESETS,
  irissClientFinancingEuroFromBudget,
  irissClientFinancingPatchFromPercent,
  irissEffectiveClientFinancingPercent,
} from "@/lib/iriss-client-financing";
import { formatIrissListPhoneText, irissListBudgetText } from "@/lib/iriss-pasutijumi-list-view";
import { irissClientNameInputValue, splitIrissClientNameInput } from "@/lib/iriss-client-name-input";
import { IrissGoogleContactStatusRow } from "@/components/admin/IrissGoogleContactStatusRow";
import { useModalBackdropClose } from "@/hooks/useModalBackdropClose";
import { useAdminScrollLock } from "@/lib/admin-scroll-lock";
import { IrissLazyImage } from "@/components/admin/IrissLazyImage";
import { irissHiddenByFitLabel, irissHitStatusIsManual, irissOrderFit, type IrissFitResult } from "@/lib/iriss-order-fit";
import { IrissKasTraucet, IrissNederReason, IrissNederSuggestionRow } from "@/components/admin/IrissKasTraucet";
import { irissKasTraucet } from "@/lib/iriss-kas-traucet";
import type { IrissDismissReason } from "@/lib/iriss-listings-dismiss";
import { irissNederSuggestion } from "@/lib/iriss-neder-iemesli";
import { orderMarketplacePriceTo } from "@/lib/marketplace/query-from-order";
import type { ListingCostParts } from "@/lib/iriss-listings-cost";
import { IrissOrderRoomHitCard } from "@/components/admin/IrissOrderRoomHitCard";
import { AdminDashboardHeaderWithMenu } from "@/components/admin/AdminDashboardHeaderWithMenu";
import { AdminMobileRoundBtn, AdminMobileSaveStatus, AdminMobileSheet } from "@/components/admin/mobile/AdminMobileChrome";
import { DzintarzemeTameSection } from "@/components/admin/DzintarzemeTameSection";
import { IrissAdvanceSection } from "@/components/admin/IrissAdvanceSection";
import { parseIrissAdvanceAmount } from "@/lib/iriss-advance";
import { IrissCommunicationTimeline } from "@/components/admin/IrissCommunicationTimeline";
import { IrissOrderPhotoAlbumSection } from "@/components/admin/IrissOrderPhotoAlbumSection";
import { IrissPriceChangeChip, IrissPriceHistoryPanel } from "@/components/admin/IrissPriceChangeChip";
import { IrissOverflowItem, IrissOverflowMenu } from "@/components/admin/IrissOverflowMenu";
import { IrissOrderRoomNextSteps } from "@/components/admin/IrissOrderRoomNextSteps";
import { IrissFilterSourceLinks, IrissListingPlatformChipsRow, IrissListingPlatformsFields } from "@/components/admin/IrissListingPlatformsSection";
import { irissOrderFilterPriceHint } from "@/lib/iriss-order-filter-hint";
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
import { IrissSpecDiapazoniBlock } from "@/components/admin/IrissSpecDiapazoniBlock";
import { IrissInternalNoteField } from "@/components/admin/IrissInternalNoteField";
import { listingHistoryRecordId } from "@/lib/admin-change-history";
import { IrissBrandLogoSlot } from "@/components/admin/IrissBrandLogoSlot";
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
  formatIrissOverviewFinancingChip,
  formatIrissOverviewPlatformsLine,
  formatIrissOverviewSavedCapsule,
} from "@/lib/iriss-order-overview-view";
import { IrissOrderStagePath, IrissOrderStageSelect } from "@/components/admin/IrissOrderStagePath";
import { IrissSearchSwitch } from "@/components/admin/IrissSearchSwitch";
import { irissOrderStage } from "@/lib/iriss-order-stage";
import {
  newIrissCommunicationEvent,
  timelineFromPasutijums,
  type IrissCommFilter,
  type IrissCommunicationEvent,
} from "@/lib/iriss-communication-timeline";
import { type IrissCommTypeFilter } from "@/lib/iriss-order-comm-view";
import { hitMatchesIrissPriceFilter, irissPriceChipFilterLabel, irissPriceHistoryRows, latestIrissPriceChip, type IrissPriceChipFilter } from "@/lib/iriss-listing-price-chips";
import { formatIrissOffersLinksSummary } from "@/lib/iriss-order-offers-view";
import { formatOfferValidUntilLv } from "@/lib/iriss-offer-valid-until";
import { formatIrissPdPrice, irissPdRowEffectiveStatus } from "@/lib/iriss-piedavajumi";
import { IRISS_PD_STATUS_LV, irissPdNumberLabel, type IrissPdListRow } from "@/lib/iriss-piedavajumi-types";
import { IRISS_SEARCH_BUCKETS, formatIrissHitSourceLine, irissHitAuctionUrl } from "@/lib/iriss-order-search-view";
import {
  IRISS_ORDER_ROOM_TABS,
  IRISS_ORDER_ROOM_TEMPLATES,
  appendIrissOrderRoomNote,
  irissOrderRoomCommunicationCount,
  irissOrderRoomCriteriaChips,
  irissOrderRoomDealPill,
  irissOrderRoomDocumentCount,
  irissOrderRoomExcludeTokens,
  irissOrderRoomHitPassesCriteria,
  irissOrderRoomOfferedIds,
  irissOrderRoomView,
  irissOrderRoomListingLinkCount,
  irissOrderRoomMatch,
  irissOrderRoomNextSteps,
  irissOrderRoomOfferStatus,
  irissOrderRoomOfferThumb,
  irissOrderRoomOfferTotal,
  irissOrderRoomPlatformLabels,
  irissOrderRoomRef,
  irissOrderRoomStamp,
  irissOrderRoomStatusLabel,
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
import { irissHorizontalSwipeDirection, irissTabAfterSwipe } from "@/lib/iriss-touch-swipe";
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
  IRISS_DEAL_DETAIL_OPTIONS,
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
  irissOrderRangeErrorFor,
  irissOrderRangeView,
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

function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className ?? "h-4 w-4 fill-current"} aria-hidden>
      <path d="M12.04 2C6.55 2 2.1 6.45 2.1 11.94c0 1.93.55 3.81 1.59 5.43L2 22l4.8-1.61a9.9 9.9 0 0 0 5.24 1.5h.01c5.49 0 9.95-4.45 9.95-9.95A9.96 9.96 0 0 0 12.04 2Zm0 18.1h-.01a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-2.85.95.95-2.78-.19-.29a8.1 8.1 0 0 1-1.25-4.33c0-4.49 3.65-8.14 8.14-8.14a8.1 8.1 0 0 1 5.76 2.38 8.08 8.08 0 0 1 2.38 5.76c0 4.48-3.65 8.13-8.14 8.13Zm4.46-6.06c-.24-.12-1.43-.7-1.65-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.95-1.22a7.34 7.34 0 0 1-1.35-1.67c-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.2-.47-.4-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.4 1.37.51.58.18 1.11.15 1.53.09.47-.07 1.43-.58 1.63-1.13.2-.56.2-1.04.14-1.13-.06-.1-.22-.16-.46-.28Z" />
    </svg>
  );
}

function CardTitle({ children }: { children: ReactNode }) {
  return <IrissSectionHeading>{children}</IrissSectionHeading>;
}

type OrderStep = (typeof IRISS_ORDER_STEPS)[number];

/** Soļa numurs; aizpildīts - zaļš aplis ar ķeksi (Nils 28.10). */
function StepNum({ n, done }: { n: number; done?: boolean }) {
  return done ? (
    <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-[var(--iriss-ok)] text-[13px] font-bold text-white" aria-label="aizpildīts">
      ✓
    </span>
  ) : (
    <span className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-[var(--iriss-line-strong)] bg-white text-[12.5px] font-bold text-[var(--iriss-ink-2)]">
      {n}
    </span>
  );
}

/** Viens solis sarunā ar klientu (Nils 28.10): numurs, nosaukums, jautājums, lauki. */
function StepCard({
  n,
  step,
  status,
  cardClass,
  children,
}: {
  n: number;
  step: OrderStep;
  status?: IrissOrderStepStatus;
  cardClass: string;
  children: ReactNode;
}) {
  return (
    <section className={cardClass} id={`iriss-step-${step.id}`} aria-label={`${n}. ${step.title}`}>
      <div className="mb-3 flex items-center gap-2.5">
        <StepNum n={n} done={status?.done} />
        <h3 className="text-[15px] font-bold leading-tight text-[var(--iriss-ink)]">{step.title}</h3>
        {status && !status.done ? (
          <span className="ml-auto text-[12.5px] text-[var(--iriss-ink-2)]">trūkst: {status.missing.join(", ").toLocaleLowerCase("lv")}</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function RangePair({
  label,
  from,
  to,
  fieldClass,
  onChange,
}: {
  label: string;
  from: string;
  to: string;
  fieldClass: string;
  onChange: (from: string, to: string) => void;
}) {
  return (
    <div className="block min-w-0">
      <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">
        {label}
        <span className="iriss-range-req" aria-hidden="true">
          {" *"}
        </span>
      </span>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5">
        <input className={fieldClass} inputMode="numeric" value={from} placeholder="no" aria-label={`${label} no`} onChange={(e) => onChange(e.target.value, to)} />
        <span className="text-[var(--iriss-ink-2)]" aria-hidden>
          -
        </span>
        <input className={fieldClass} inputMode="numeric" value={to} placeholder="līdz" aria-label={`${label} līdz`} onChange={(e) => onChange(from, e.target.value)} />
      </div>
    </div>
  );
}

/** Izvēles pogas teksta garumā (makets v3); nezināma vecā vērtība paliek redzama zem tām. */
function Segmented({
  label,
  value,
  options,
  onChange,
  keepCustom = false,
  filterMark = false,
  grid = false,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  /** Brīva teksta laukiem: vecais teksts, kas nav starp pogām, tiek parādīts un nepazūd. */
  keepCustom?: boolean;
  /** `*`: lauks filtrē Meklētāju. */
  filterMark?: boolean;
  /** Šaurai kolonnai (QA 29.10): 2 kolonnu režģis, lai pogas nepārlūzt pa vienai. */
  grid?: boolean;
}) {
  const known = options.some((o) => o.value === value);
  return (
    <div className="block min-w-0" role="group" aria-label={label}>
      <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">
        {label}
        {filterMark ? (
          <span className="iriss-range-req" aria-hidden="true">
            {" *"}
          </span>
        ) : null}
      </span>
      <div
        className={`${grid ? "grid w-full grid-cols-2" : "inline-flex w-fit max-w-full flex-wrap"} gap-1.5`}
      >
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button
              key={o.value || "none"}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on && o.value ? "" : o.value)}
              className={`min-h-[32px] whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold ${on ? "text-[var(--iriss-ink)]" : "text-[var(--iriss-ink-2)]"}`}
              // Nils 29.10 «šīm pogām nav vajadzīgs fons»: tikai rāmis (inline - telefona tēma citādi uzliek fonu).
              style={{
                background: "transparent",
                boxShadow: on ? "inset 0 0 0 1.5px var(--iriss-ink)" : "inset 0 0 0 1px var(--iriss-line-strong)",
              }}
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {keepCustom && value.trim() && !known ? <p className="mt-1 text-[12px] text-[var(--iriss-ink-2)]">Ierakstīts: {value}</p> : null}
    </div>
  );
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

/** Filtru kartītes daļas virsraksts (Auto / Cena / Tehniskie / Stāvoklis / Saites). */
function FilterPart({ title, first = false, children }: { title: string; first?: boolean; children: ReactNode }) {
  return (
    <div className={first ? "" : "mt-4 border-t border-[var(--iriss-line)] pt-3.5"}>
      <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--iriss-ink-2)]">{title}</p>
      {children}
    </div>
  );
}

/** Prasības: pogas pievieno/noņem biežākās; teksta laukā - jebkas cits (esošais teksts paliek). */
function EquipmentPicker({
  label,
  value,
  areaClass,
  onChange,
}: {
  label: string;
  value: string;
  areaClass: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.05em] text-[var(--iriss-ink)]">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {IRISS_EQUIPMENT_CHIPS.map((item) => {
          const on = equipmentHas(value, item);
          return (
            <button
              key={item}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(toggleEquipment(value, item))}
              className={`min-h-[34px] rounded-lg border px-2.5 text-[12.5px] font-semibold ${
                on ? "border-[var(--iriss-ink)] bg-white text-[var(--iriss-ink)] shadow-[inset_0_0_0_1px_var(--iriss-ink)]" : "border-[var(--iriss-line-strong)] bg-white text-[var(--iriss-ink)]"
              }`}
            >
              {on ? <span className="mr-1 text-[var(--iriss-ok)]">✓</span> : null}
              {item}
            </button>
          );
        })}
      </div>
      <label className="mt-2 block">
        <span className="sr-only">{label} - teksts</span>
        <textarea className={areaClass} value={value} placeholder="Cits - brīvs teksts" onChange={(e) => onChange(e.target.value)} />
      </label>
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

/** Stabili noklusējumi (nevis `= []` katrā renderī). */
const EMPTY_OFFER_LINKS: IrissOfferClientLinkAdminView[] = [];
const EMPTY_PD_ROWS: IrissPdListRow[] = [];
const EMPTY_PD_COMM: IrissCommunicationEvent[] = [];
const EMPTY_HIT_STATUS: Record<string, IrissListingHitStatus> = {};
const EMPTY_DUPLICATES: Record<string, IrissVinDuplicateLink[]> = {};

/**
 * Pasūtījuma soļi 1-6 (Nils 30.10, makets «Meklēšanas filtri» + «Jauns pasūtījums v2»):
 * tie paši gan atvērtā pasūtījumā, gan jaunā (draft - bez avansa, kas ir pēc izveides).
 */
export function IrissOrderStepCards({
  rec,
  onPatch,
  onPatchRange,
  onPatchRecord,
  onInactiveReason,
  onReadLink,
  readingUrl = null,
  readCountByUrl,
  phoneWarning,
  googleContactsConfigured = false,
  googleContactBusy = false,
  onRetryGoogleContact,
  onPdf,
  orderPdfBusy = false,
  draft = false,
}: {
  rec: IrissPasutijumsRecord;
  onPatch: <K extends keyof IrissPasutijumsRecord>(key: K, value: IrissPasutijumsRecord[K]) => void;
  onPatchRange: (field: IrissOrderRangeField, raw: string) => void;
  onPatchRecord: (patch: Partial<IrissPasutijumsRecord>) => void;
  onInactiveReason: (value: string) => void;
  onReadLink?: (url: string) => void;
  readingUrl?: string | null;
  readCountByUrl?: Record<string, string>;
  phoneWarning: string | null;
  googleContactsConfigured?: boolean;
  googleContactBusy?: boolean;
  onRetryGoogleContact?: () => void | Promise<void>;
  onPdf?: () => void;
  orderPdfBusy?: boolean;
  draft?: boolean;
}) {
  const stepStatus = irissOrderStepStatuses(rec);
  const priceHint = irissOrderFilterPriceHint(rec);
  const financingPercent = irissEffectiveClientFinancingPercent(rec);
  const financingEuro = irissClientFinancingEuroFromBudget(rec.totalBudget, financingPercent);
  return (
    <>
    {/* Nils 30.10 (makets «Meklēšanas filtri»): viss, kas veido izsoļu un mobile.de filtrus, vienā kartītē. */}
    <StepCard n={1} step={IRISS_ORDER_STEPS[0]} status={stepStatus[0]} cardClass={cardClass}>
      <FilterPart title="Auto" first>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Marka / modelis" filterMark value={rec.brandModel} onChange={(value) => onPatch("brandModel", value)} />
          {/* Nils 30.10: komplektācija nav obligāta un filtru veidošanā neietekmē (bez «*»). */}
          <Field
            label="Komplektācija / līnija (nefiltrē)"
            value={rec.modelExtension}
            placeholder="piem., S-line, AMG"
            onChange={(value) => onPatch("modelExtension", value)}
          />
        </div>
        <div className="iriss-mobile-kv iriss-spec-fields mt-3">
          <IrissSpecDiapazoniBlock
            ranges={irissOrderRangeView(rec)}
            onPatchRange={onPatchRange}
            rangeError={(pair) => irissOrderRangeErrorFor(rec, pair)}
            inputClassName={fieldClass}
            only={["year", "mileage"]}
          />
        </div>
        {rec.listStatus === "inactive" ? (
          <input
            className={`${fieldClass} mt-3`}
            value={rec.inactiveReason ?? ""}
            placeholder="Neaktīvs - iemesls (neobligāti)"
            aria-label="Neaktīvs iemesls"
            onChange={(e) => onInactiveReason(e.target.value)}
          />
        ) : null}
      </FilterPart>

      <FilterPart title="Cena">
        <div className="iriss-mobile-kv iriss-spec-fields">
          <IrissSpecDiapazoniBlock
            ranges={irissOrderRangeView(rec)}
            onPatchRange={onPatchRange}
            rangeError={(pair) => irissOrderRangeErrorFor(rec, pair)}
            inputClassName={fieldClass}
            only={["budget"]}
          />
        </div>
        {priceHint ? <p className="mt-1.5 text-[12.5px] text-[var(--iriss-ink-2)]">{priceHint}</p> : null}
      </FilterPart>

      <FilterPart title="Tehniskie (var atzīmēt vairākus)">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <MultiChips label="Degviela" kind="fuel" filterMark value={rec.engineType} onChange={(value) => onPatch("engineType", value)} />
          <MultiChips label="Ātrumkārba" kind="gearbox" filterMark value={rec.transmission} onChange={(value) => onPatch("transmission", value)} />
          <MultiChips label="Virsbūve" kind="body" filterMark value={rec.bodyType} onChange={(value) => onPatch("bodyType", value)} />
          <MultiChips
            label="Piedziņa"
            kind="drive"
            value={rec.driveType}
            onChange={(value) => onPatch("driveType", value)}
            note="mobile.de liek tikai 4×4 (pārdevēji citu nenorāda)."
          />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <RangePair
            label="Sēdvietas"
            from={seatsRange(rec.seatCount).from}
            to={seatsRange(rec.seatCount).to}
            fieldClass={fieldClass}
            onChange={(from, to) => onPatch("seatCount", seatsValue(from, to))}
          />
          <Field label="Durvis" value={rec.doors ?? ""} placeholder="piem., 5" onChange={(value) => onPatch("doors", value)} />
        </div>
        <div className="iriss-mobile-kv iriss-spec-fields mt-3">
          <IrissSpecDiapazoniBlock
            ranges={irissOrderRangeView(rec)}
            onPatchRange={onPatchRange}
            rangeError={(pair) => irissOrderRangeErrorFor(rec, pair)}
            inputClassName={fieldClass}
            only={["kw", "cc"]}
          />
        </div>
      </FilterPart>

      <FilterPart title="Stāvoklis un pārdevējs">
        <div className="grid grid-cols-1 items-end gap-3 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
          <Segmented
            label="Bojājumi"
            keepCustom
            value={rec.damageTolerance}
            options={[
              { value: "Bez bojājumiem", label: "Bez bojājumiem" },
              { value: "Kosmētiski", label: "Kosmētiski" },
              { value: "Remontējams", label: "Remontējams" },
            ]}
            onChange={(value) => onPatch("damageTolerance", value)}
          />
          <Field label="Maks. remonts, € (izsolēm)" value={rec.maxRepairCostEur ?? ""} placeholder="piem., 800" onChange={(value) => onPatch("maxRepairCostEur", value)} />
          <Segmented
            label="Pārdevējs"
            value={rec.sellerType ?? ""}
            options={[
              { value: "dealer", label: "Dīleri" },
              { value: "any", label: "Arī privāti" },
            ]}
            onChange={(value) => onPatch("sellerType", value)}
          />
        </div>
        {/* Nils 28.10: valstis nenorāda - vienmēr DE, NL, BE (vecais lauks datos paliek). */}
        <p className="mt-2 text-[12px] text-[var(--iriss-ink-2)]">Valstis: DE, NL, BE.</p>
      </FilterPart>

      <FilterPart title="Saites pa avotiem · tavas saites netiek mainītas, «Izveidot» pievieno jaunu blakus">
        <IrissFilterSourceLinks
          rec={rec}
          onPatch={onPatchRecord}
          onReadLink={onReadLink}
          readingUrl={readingUrl}
          readCountByUrl={readCountByUrl}
        />
      </FilterPart>
    </StepCard>

    <StepCard n={2} step={IRISS_ORDER_STEPS[1]} status={stepStatus[1]} cardClass={cardClass}>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <Segmented
          label="Budžetā iekļauts"
          value={rec.budgetIncludes ?? ""}
          options={[
            { value: "all", label: "Viss ar piegādi" },
            { value: "car", label: "Tikai auto" },
          ]}
          onChange={(value) => onPatch("budgetIncludes", value)}
        />
        <Segmented
          label="PVN"
          value={rec.dealVat21Required ? "vat" : ""}
          options={[
            { value: "vat", label: "Ar PVN atskaitīšanu" },
            { value: "", label: "Nav svarīgi" },
          ]}
          onChange={(value) => onPatch("dealVat21Required", value === "vat")}
        />
      </div>
    </StepCard>

    <StepCard n={3} step={IRISS_ORDER_STEPS[2]} status={stepStatus[2]} cardClass={cardClass}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <EquipmentPicker
          label="Obligātās prasības"
          value={rec.equipmentRequired}
          areaClass={areaClass}
          onChange={(value) => onPatch("equipmentRequired", value)}
        />
        <EquipmentPicker
          label="Vēlamās prasības"
          value={rec.equipmentDesired}
          areaClass={areaClass}
          onChange={(value) => onPatch("equipmentDesired", value)}
        />
      </div>
    </StepCard>

    <StepCard n={4} step={IRISS_ORDER_STEPS[3]} status={stepStatus[3]} cardClass={cardClass}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Vēlamās krāsas" value={rec.preferredColors} onChange={(value) => onPatch("preferredColors", value)} />
        <Field label="Nevēlamās krāsas" value={rec.nonPreferredColors} onChange={(value) => onPatch("nonPreferredColors", value)} />
        <Field label="Salona apdare" value={rec.interiorFinish} onChange={(value) => onPatch("interiorFinish", value)} />
      </div>
    </StepCard>

    <StepCard n={5} step={IRISS_ORDER_STEPS[4]} status={stepStatus[4]} cardClass={cardClass}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">Piezīmes (redzamas līgumā)</span>
          <textarea className={areaClass} aria-label="Piezīmes" value={rec.notes} onChange={(e) => onPatch("notes", e.target.value)} />
        </label>
        {/* Nils 28.10: aģentam + iekšējās - viens lauks; abu vecie teksti saliek kopā aģenta piezīmēs (redz aģenti, līgumā nav). */}
        <IrissInternalNoteField
          label="Iekšējās piezīmes · aģentam un komandai"
          value={irissMergedInternalNotes(rec)}
          onChange={(value) => onPatchRecord({ agentNotes: value, internalNotes: "" })}
          className={areaClass}
        />
      </div>
    </StepCard>

    {/* Nils 28.10 (makets KlientsFin): kontakti un finansējums vienā kartītē, avanss zem tiem. */}
    <section id="iriss-room-client" className={cardClass} aria-label="6. Klients un finansējums">
      <div className="mb-3 flex items-center gap-2.5">
        <StepNum n={6} done={stepStatus[5]?.done} />
        <h3 className="text-[15px] font-bold leading-tight text-[var(--iriss-ink)]">Klients un finansējums</h3>
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.15fr)]">
      <div className="min-w-0">
        <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--iriss-ink-2)]">Klienta kontakti</p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Field
            label="Vārds, uzvārds"
            value={irissClientNameInputValue(rec)}
            autoComplete="name"
            onChange={(value) => onPatchRecord(splitIrissClientNameInput(value))}
          />
          <Field label="Tālrunis" value={rec.phone} inputMode="tel" autoComplete="tel" warning={phoneWarning} onChange={(value) => onPatch("phone", value)} />
          <Field label="E-pasts" value={rec.email} inputMode="email" autoComplete="email" onChange={(value) => onPatch("email", value)} />
          <Field label="Pasūtījuma datums" type="date" value={rec.orderDate} onChange={(value) => onPatch("orderDate", value)} />
        </div>
        <div className="mt-2">
          <IrissGoogleContactStatusRow
            rec={rec}
            configured={googleContactsConfigured}
            busy={googleContactBusy}
            onRetry={onRetryGoogleContact ? () => onRetryGoogleContact() : undefined}
            buttonClass={roomBtn}
          />
        </div>
      </div>
      <div className="hidden bg-[var(--iriss-line)] xl:block" aria-hidden />
      <div className="min-w-0" aria-label="Finansējums, avanss un depozīts">
        <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--iriss-ink-2)]">Finansējums</p>
        <div className="flex flex-wrap items-end gap-3">
          <Segmented
            label="Klienta finansējums"
            value={financingPercent > 0 ? String(financingPercent) : ""}
            options={[...IRISS_CLIENT_FINANCING_PRESETS.map((p) => ({ value: String(p), label: `${p} %` }))]}
            onChange={(value) => onPatchRecord(irissClientFinancingPatchFromPercent(Number(value) || 0))}
          />
          <label className="block w-[92px]">
            <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">Cits %</span>
            <input
              className={fieldClass}
              inputMode="numeric"
              value={financingPercent > 0 && !(IRISS_CLIENT_FINANCING_PRESETS as readonly number[]).includes(financingPercent) ? String(financingPercent) : ""}
              placeholder="%"
              aria-label="Cits finansējuma procents"
              onChange={(e) => onPatchRecord(irissClientFinancingPatchFromPercent(Number(e.target.value.replace(/[^\d]/g, "").slice(0, 3)) || 0))}
            />
          </label>
          {financingEuro > 0 ? <span className="pb-2 text-[15px] font-bold text-[var(--iriss-ink)]">= {financingEuro.toLocaleString("lv-LV")} €</span> : null}
        </div>
        <div className="mt-3">
          <span className="mb-1 block text-[11.5px] font-semibold text-[var(--iriss-ink-2)]">Veids</span>
          <div className="flex flex-wrap gap-1.5">
            {IRISS_DEAL_DETAIL_OPTIONS.filter((opt) => opt.key !== "dealClientFinancing100" && opt.key !== "dealClientFinancing20").map((opt) => {
              const on = Boolean(rec[opt.key]);
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onPatch(opt.key, !on)}
                  className={`min-h-[32px] rounded-full border px-3 text-[12.5px] font-semibold ${
                    on ? "border-[var(--iriss-ink)] bg-white text-[var(--iriss-ink)] shadow-[inset_0_0_0_1px_var(--iriss-ink)]" : "border-[var(--iriss-line-strong)] bg-white text-[var(--iriss-ink)]"
                  }`}
                >
                  {on ? <span className="mr-1 text-[var(--iriss-ok)]">✓</span> : null}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      </div>
      {/* Jaunā pasūtījumā avansa vēl nav - tas ir pēc «Izveidot pasūtījumu». */}
      {draft ? null : (
        <IrissAdvanceSection
          flat
          value={rec.advance}
          onChange={(next) => onPatchRecord({ advance: next })}
          onInvoicePdf={onPdf}
          invoiceBusy={orderPdfBusy}
        />
      )}
    </section>
    </>
  );
}

export function IrissOrderRoom({
  rec,
  hits,
  onReadLink,
  readingUrl = null,
  readCountByUrl,
  dismissedHitIds,
  dismissedReasons,
  favHitIds,
  notedHitIds,
  listingCosts,
  listingsCache,
  hiddenHitsState = "done",
  onRetryHiddenHits,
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
}: {
  rec: IrissPasutijumsRecord;
  hits: IrissOrderRoomHit[];
  onReadLink?: (url: string) => void;
  readingUrl?: string | null;
  readCountByUrl?: Record<string, string>;
  dismissedHitIds: string[];
  /** Noraidīto auto iemesli šajā pasūtījumā (hit id -> iemesls). */
  dismissedReasons?: Record<string, IrissDismissReason>;
  /** Serverī glabātie ☆ un auto ar piezīmi (kopīgi visām ierīcēm). */
  favHitIds?: string[];
  notedHitIds?: string[];
  /** LIST «Izmaksu pieņēmumi» no servera: tas pats skaitlis, ar ko rēķina pasūtījumu saraksts. */
  listingCosts?: ListingCostParts;
  listingsCache: "on" | "off";
  /** Ārpus kritērijiem esošie auto atnāk fonā pēc lapas atvēršanas. */
  hiddenHitsState?: "loading" | "error" | "done";
  onRetryHiddenHits?: () => void;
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
}) {
  const [tab, setTab] = useState<IrissOrderRoomTab>(coerceIrissOrderRoomTab(initialTab));
  // Vienotā saglabāšanas poga: saglabā / zaļš ķeksis / kļūda no tās pašas ziņas.
  const roomSaveState = useSaveMessageState(saveMsg, busy || orderPdfBusy);
  const tabSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [bucket, setBucket] = useState<IrissOrderRoomHitBucket>("new");
  const [commFilter, setCommFilter] = useState<IrissCommFilter>("all");
  const [commTypeFilter, setCommTypeFilter] = useState<IrissCommTypeFilter>("all");
  const [priceFilter, setPriceFilter] = useState<IrissPriceChipFilter>("all");
  const [priceFilterOpen, setPriceFilterOpen] = useState(false);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const criteriaBackdropClose = useModalBackdropClose(() => setCriteriaOpen(false));
  /** Stingrais filtrs: ieslēdz tikai cilvēks, kritēriju saglabāšana to neaiztiek. */
  const [criteriaOn, setCriteriaOn] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [criteriaDraft, setCriteriaDraft] = useState<CriteriaDraft>(() => criteriaFrom(rec));
  const [excludeDraft, setExcludeDraft] = useState("");
  const [criteriaBusy, setCriteriaBusy] = useState(false);
  const [favIds, setFavIds] = useState<Set<string>>(() => new Set(stringList(favHitIds)));
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set(stringList(dismissedHitIds)));
  const [reasons, setReasons] = useState<Record<string, IrissDismissReason>>(() => ({ ...dismissedReasons }));
  /** Auto, kuram pēc «Nav interesanti» piedāvā iemeslu. */
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [roomMsg, setRoomMsg] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  // Sludinājumu platformu saites pēc noklusējuma aizvērtas (Nils 28.10).
  const [moreOpen, setMoreOpen] = useState(false);
  const [offerLinks, setOfferLinks] = useState<IrissOfferClientLinkAdminView[]>(Array.isArray(initialOfferLinks) ? initialOfferLinks : []);
  const [linkBusyId, setLinkBusyId] = useState<string | null>(null);
  const [hitStatus, setHitStatus] = useState<Record<string, IrissListingHitStatus>>(() => coerceIrissHitStatusMap(initialHitStatus));
  const duplicates = coerceIrissDuplicatesByListing(duplicatesByListing);
  const safeHits = useMemo(() => (Array.isArray(hits) ? hits : []).filter((hit) => hit && typeof hit.id === "string"), [hits]);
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
    setReasons({ ...dismissedReasons });
  }, [dismissedReasons]);

  useEffect(() => {
    const storage = irissListBrowserStorage();
    if (!storage) return;
    setFavIds(new Set([...stringList(favHitIds), ...migrateIrissListPrefs(storage).fav]));
  }, [favHitIds]);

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

  const offeredIds = useMemo(() => irissOrderRoomOfferedIds(safeHits, Array.isArray(rec.offers) ? rec.offers : []), [rec.offers, safeHits]);
  const orderFit = useMemo(() => irissOrderFit(rec), [rec]);
  const noted = useMemo(() => new Set(stringList(notedHitIds)), [notedHitIds]);
  // Nils 29.12: ārpus kritērijiem esošie paslēpti vienā rindā. To pašu aprēķinu ņem pasūtījumu saraksta «N jauni sludinājumi».
  const roomView = useMemo(
    () =>
      irissOrderRoomView(
        orderFit,
        safeHits,
        { dismissed, fav: favIds, noted, offered: offeredIds, status: coerceIrissHitStatusMap(hitStatus) },
        listingCosts,
      ),
    [dismissed, favIds, hitStatus, listingCosts, noted, offeredIds, orderFit, safeHits],
  );
  const { visible: visibleHits, bucketOf } = roomView;
  const fitSplit = roomView;
  // «Kas traucē»: tie paši auto un tā pati atbilstības funkcija, tikai bez noraidītajiem, saglabātajiem, piedāvātajiem un ar roku atzīmētajiem.
  const kasTrauce = useMemo(
    () =>
      irissKasTraucet({
        fit: orderFit,
        vehicles: visibleHits.filter(
          (hit) => !hit.manualLink && !dismissed.has(hit.id) && !favIds.has(hit.id) && !noted.has(hit.id) && !offeredIds.has(hit.id) && !irissHitStatusIsManual(coerceIrissHitStatusMap(hitStatus)[hit.id]),
        ),
        marketplacePriceTo: orderMarketplacePriceTo,
        nowMs: Date.now(),
        costs: listingCosts,
      }),
    [dismissed, favIds, hitStatus, listingCosts, noted, offeredIds, orderFit, visibleHits],
  );
  const nederSuggestion = useMemo(
    () => irissNederSuggestion(Object.entries(reasons).filter(([id]) => dismissed.has(id)).map(([id, reason]) => ({ id, at: "", orderId: rec.id, reason })), rec.id),
    [dismissed, reasons, rec.id],
  );
  const filteredHits = useMemo(() => {
    if (!criteriaOn) return showHidden ? [...fitSplit.shown, ...fitSplit.hidden] : fitSplit.shown;
    return [...fitSplit.shown, ...fitSplit.hidden].filter((hit) => {
      try {
        return irissOrderRoomHitPassesCriteria(rec, hit);
      } catch {
        return false;
      }
    });
  }, [criteriaOn, fitSplit, rec, showHidden]);

  const bucketCounts = useMemo(() => {
    const counts: Record<IrissOrderRoomHitBucket, number> = { new: 0, seen: 0, saved: 0, offered: 0, reject: 0 };
    for (const hit of filteredHits) counts[bucketOf(hit)] += 1;
    return counts;
  }, [bucketOf, filteredHits]);
  /** Ārpus kritērijiem atvērtajā cilnē. */
  const hiddenHere = fitSplit.hidden.filter((hit) => bucketOf(hit) === bucket).length;

  const shownHits = filteredHits.filter(
    (hit) => bucketOf(hit) === bucket && hitMatchesIrissPriceFilter(hit.priceHistory, priceFilter),
  );
  const chips = irissOrderRoomCriteriaChips(rec);
  const dealPill = irissOrderRoomDealPill(rec);
  const orderStage = irissOrderStage(rec, stageSignals);
  const financingChip = formatIrissOverviewFinancingChip(rec.clientFinancingPercent, rec.orderDate);
  const clientName = [rec.clientFirstName, rec.clientLastName].map((part) => part.trim()).filter(Boolean).join(" ");
  const savedTime = irissOrderRoomStamp(rec.updatedAt).split(" ")[1] ?? "";
  const saveStatus = saveState
    ? irissOrderSaveStatus({ ...saveState, savedTime })
    : { kind: busy || orderPdfBusy ? ("saving" as const) : ("saved" as const), label: formatIrissOverviewSavedCapsule(savedTime) };
  const saveNeedsAction = saveStatus.kind === "error" || saveStatus.kind === "pending" || saveStatus.kind === "offline";
  const refLabel = irissOrderRoomRef(rec.id);
  const linkCount = irissOrderRoomListingLinkCount(rec);
  const platforms = irissOrderRoomPlatformLabels(visibleHits);
  const budget = parseIrissOrderBudget(rec.totalBudget);
  const newHits = roomView.newCount;
  const steps = irissOrderRoomNextSteps({
    newHits,
    offerCount: rec.offers.length,
    hasPhone: canCall,
    hasVin: Boolean(rec.vin.trim()),
    listStatus: rec.listStatus,
  });
  const commTimeline = timelineFromPasutijums(rec, offerLinks, pdCommEvents);
  const commCount = commTimeline.length || irissOrderRoomCommunicationCount((rec.statusHistory ?? []).length, Boolean(rec.notes.trim()));
  const generatedDocs = sortGeneratedDocumentsNewestFirst(rec.generatedDocuments ?? []);
  const latestContract = [...generatedDocs].filter((d) => d.kind === "contract").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  const docCount = irissOrderRoomDocumentCount(rec.offers.length, generatedDocs.length);
  const searchHref = `/admin/iriss/sludinajumi?ord=${encodeURIComponent(serializeListingOrderFilter({ kind: "order", id: rec.id }))}`;
  const history = [...(rec.statusHistory ?? [])].reverse();
  const waAppHref = irissWhatsAppAppHref(rec.phone);
  const progress = irissOrderProgress(rec);
  const financingPercent = irissEffectiveClientFinancingPercent(rec);
  const financingEuro = irissClientFinancingEuroFromBudget(rec.totalBudget, financingPercent);
  const noteLines = rec.notes
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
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
      setCriteriaOpen(false);
    }
  }

  function toggleFav(id: string) {
    const storage = irissListBrowserStorage();
    if (!storage) return;
    const prefs = parseIrissListPrefs(safeStorageGet(storage, IRISS_LIST_PREFS_KEY));
    const on = !favIds.has(id);
    persistIrissListPrefs(storage, { ...prefs, fav: on ? [...prefs.fav.filter((x) => x !== id), id] : prefs.fav.filter((x) => x !== id) });
    setFavIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
    // Tā pati kopīgā krātuve, ko lieto Sludinājumi: citādi saraksta skaitlis un citas ierīces ☆ neredz.
    void fetch("/api/admin/iriss-listings/marks", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patches: [{ id, fav: on }] }),
    }).catch(() => {});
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

  async function setHitHidden(hit: IrissOrderRoomHit, hidden: boolean, reason?: IrissDismissReason | "") {
    setRoomMsg(null);
    if (hidden && reason === undefined) setReasonFor(hit.id);
    if (!hidden) {
      setReasons((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== hit.id)));
      setReasonFor((cur) => (cur === hit.id ? null : cur));
    } else if (reason !== undefined) {
      setReasons((prev) => ({ ...Object.fromEntries(Object.entries(prev).filter(([id]) => id !== hit.id)), ...(reason ? { [hit.id]: reason } : {}) }));
    }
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
          items: [{ id: hit.id, platform: hit.platform, externalId: hit.externalId, hidden, ...(hidden ? { orderId: rec.id } : {}), ...(reason !== undefined ? { reason } : {}) }],
        }),
      });
      if (!res.ok) throw new Error("dismiss");
    } catch {
      setDismissed(new Set(dismissedHitIds));
      setReasons({ ...dismissedReasons });
      setReasonFor(null);
      setRoomMsg("Sludinājuma statusu neizdevās saglabāt.");
    }
  }

  function openMail(body: string) {
    if (!rec.email.trim()) return;
    const subject = `PROVIN.LV: ${rec.brandModel.trim() || "pasūtījums"}`;
    window.location.href = `mailto:${rec.email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  const actionBtn = roomBtn;
  const title = rec.brandModel.trim() || "Pasūtījums";
  const budgetLabel = rec.totalBudget.trim() ? irissListBudgetText(rec.totalBudget) : "";

  const tabs = (
    <div className="iriss-order-tabs mt-2 flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] md:mt-3" role="tablist" aria-label="Pasūtījuma istaba">
      {(
        [
          ["overview", "Pārskats", null],
          ["search", "Meklētājs", filteredHits.length],
          ["offers", "Piedāvājumi", rec.offers.length],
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

  return (
    <div data-iriss-order-room="1" className="iriss-parskats-view min-w-0 overflow-x-hidden pb-1">
      <AdminDashboardHeaderWithMenu
        mobileTitle={title}
        mobileBackHref="/admin/iriss/pasutijumi"
        mobileTrailing={
          <>
            <AdminMobileSaveStatus
              saved={saveStatus.kind === "saved"}
              busy={saveStatus.kind === "saving"}
              onSave={() => void onSave()}
            />
            <AdminMobileRoundBtn name="vairak" label="Vairāk" onClick={() => setMoreOpen(true)} />
          </>
        }
        mobileBelowTitle={
          // Šaurā telefonā statuss agrāk saruka un «Nemeklē» uzdrukājās tam virsū - tagad liekais pāriet otrā rindā.
          <div className="flex min-h-8 flex-wrap items-center gap-x-2 gap-y-1">
            <label className="inline-flex shrink-0 items-center">
              <span className="sr-only">Statuss</span>
              <IrissOrderStageSelect stage={orderStage} onChange={onSetStage} />
            </label>
            <IrissSearchSwitch on={isIrissPasutijumsSearchOn(rec)} onChange={onSetSearch} className="!min-h-8" />
            <div className="flex min-w-0 flex-1 basis-60 items-center gap-2">
            <span className="min-w-0 truncate text-[13px] text-[var(--am-ink2)]">{clientName || refLabel}</span>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                className="am-press grid h-9 w-9 place-items-center rounded-full bg-[var(--fill-secondary)] text-[var(--label)] disabled:opacity-35"
                disabled={!canCall}
                onClick={onCall}
                title="Zvanīt"
                aria-label="Zvanīt"
              >
                <Phone className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                className="am-press grid h-9 w-9 place-items-center rounded-full bg-[var(--fill-secondary)] text-[var(--label)] disabled:opacity-35"
                disabled={!canCall}
                onClick={() => onWhatsappText("")}
                title="Atvērt WhatsApp"
                aria-label="Atvērt WhatsApp"
              >
                <WhatsAppGlyph className="h-4 w-4 fill-current" />
              </button>
              {canEmail ? (
              <button
                type="button"
                className="am-press grid h-9 w-9 place-items-center rounded-full bg-[var(--fill-secondary)] text-[var(--label)]"
                onClick={() => openMail("")}
                title="E-pasts"
                aria-label="E-pasts"
              >
                <Mail className="h-4 w-4" aria-hidden />
              </button>
              ) : null}
            </div>
            </div>
          </div>
        }
      >
        <div className="min-w-0">
          <Link
            href="/admin/iriss/pasutijumi"
            title={rec.id}
            className="mb-2 inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-[var(--iriss-ink-2)]"
          >
            <span aria-hidden>←</span>
            <span className="hidden md:inline">IRISS · Pasūtījumi / {refLabel}</span>
          </Link>
          <div className="rounded-2xl border border-[var(--iriss-line)] bg-white px-3 py-3 sm:px-[18px] sm:py-3.5">
            <div className="flex min-w-0 flex-wrap items-center gap-3.5">
              <div className="hidden md:block">
                <IrissBrandLogoSlot
                  brandModel={rec.brandModel}
                  fallbackClassName="text-[var(--iriss-ink)] font-extrabold"
                  imgLoading="eager"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-[16px] font-bold leading-tight text-[var(--iriss-ink)] md:text-[22px] md:font-bold">{title}</h1>
                  <label className="hidden items-center md:inline-flex">
                    <span className="sr-only">Statuss</span>
                    <IrissOrderStageSelect stage={orderStage} onChange={onSetStage} />
                  </label>
                  <IrissSearchSwitch on={isIrissPasutijumsSearchOn(rec)} onChange={onSetSearch} className="max-md:hidden" />
                  {financingChip ? (
                    <span className="iriss-deal-pill hidden h-8 items-center rounded-full border border-[var(--hair)] bg-[var(--s1)] px-2.5 text-[12px] font-semibold text-[var(--ink)] md:inline-flex">
                      {financingChip}
                    </span>
                  ) : dealPill ? (
                    <span className="iriss-deal-pill hidden h-8 items-center rounded-full border border-[var(--hair)] bg-[var(--s1)] px-2.5 text-[12px] font-semibold text-[var(--ink)] md:inline-flex">
                      {dealPill}
                    </span>
                  ) : null}
                  {IRISS_ORDER_ROOM_SHOW_CHANGE_HISTORY ? (
                    <AdminChangeHistoryButton
                      kind="iriss-order"
                      recordId={rec.id}
                      endpoint="/api/admin/change-history"
                      className="ml-auto"
                      onRestored={(body) => {
                        const record = body.record;
                        if (record && typeof record.id === "string") onOrderRestored(record as IrissPasutijumsRecord);
                      }}
                    />
                  ) : null}
                </div>
                <p className="mt-1 text-[12px] leading-snug text-[var(--iriss-ink-2)] md:text-[13px]">
                  <span className="md:hidden">
                    {[clientName, budgetLabel].filter(Boolean).join(" · ")}
                    {dealPill ? (
                      <>
                        {clientName || budgetLabel ? " · " : null}
                        <span className="font-semibold text-[var(--iriss-ok)]">{dealPill} ✓</span>
                      </>
                    ) : null}
                  </span>
                  <span className="hidden md:inline">
                    {[clientName, formatIrissListPhoneText(rec.phone), rec.email.trim()].filter(Boolean).join(" · ")}
                    {budgetLabel ? (
                      <>
                        {(clientName || rec.phone.trim() || rec.email.trim()) ? " · " : null}
                        budžets <b className="font-bold text-[var(--ink)]">{budgetLabel}</b>
                      </>
                    ) : null}
                  </span>
                </p>
              </div>
              <div className="hidden min-w-0 flex-wrap items-center gap-2 md:flex">
                <button
                  type="button"
                  role="status"
                  aria-live="polite"
                  data-save-kind={saveStatus.kind}
                  disabled={!saveNeedsAction}
                  onClick={() => void onSave()}
                  title={saveNeedsAction ? "Saglabāt tagad" : undefined}
                  className={`inline-flex h-8 items-center rounded-full px-2.5 text-[12px] font-semibold disabled:cursor-default ${
                    saveStatus.kind === "error" || saveStatus.kind === "offline"
                      ? "bg-[var(--iriss-bad-soft)] text-[var(--iriss-bad)]"
                      : "bg-[var(--fill)] text-[var(--ink)]"
                  }`}
                >
                  {saveStatus.label}
                </button>
                <button type="button" className={roomBtnWa} disabled={!canCall} onClick={() => onWhatsappText("")}>
                  <WhatsAppGlyph className="h-4 w-4 fill-current" />
                  WhatsApp
                </button>
                {canEmail ? (
                  <button type="button" className={roomBtn} onClick={() => openMail("")}>
                    <Mail className="h-4 w-4" aria-hidden />
                    E-pasts
                  </button>
                ) : null}
                <button type="button" className={roomBtn} disabled={orderPdfBusy} onClick={onPdf}>
                  <FileDown className="h-4 w-4" aria-hidden />
                  {orderPdfBusy ? "PDF…" : "Līgums PDF"}
                </button>
                <IrissOverflowMenu label="Vairāk">
                  <IrissOverflowItem onClick={onDeleteOrder}>Dzēst pasūtījumu</IrissOverflowItem>
                </IrissOverflowMenu>
              </div>
            </div>
          </div>
        </div>
      </AdminDashboardHeaderWithMenu>
      {tabs}

      {saveMsg ? (
        <p className="mt-2 text-[12px] font-medium text-[var(--color-provin-muted)]" role="status">
          {saveMsg}
        </p>
      ) : null}
      {roomMsg ? (
        <p className="mt-2 text-[12px] font-medium text-amber-800" role="status">
          {roomMsg}
        </p>
      ) : null}
      {orderPdfRetryOpen ? (
        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-[12px] leading-snug text-amber-950" role="status">
          <p className="font-semibold">Saglabāšana ir veiksmīga. PDF ģenerēšana vai lejupielāde neizdevās.</p>
          <button type="button" onClick={onRetryPdf} className="mt-1.5 inline-flex min-h-9 items-center rounded-full border border-amber-300/90 bg-white px-3 text-[12px] font-semibold text-[var(--color-provin-accent)]">
            Lejupielādēt PDF vēlreiz
          </button>
          <button type="button" onClick={onDismissPdfRetry} className="ml-2 text-[11px] font-medium text-slate-600 underline">
            Aizvērt
          </button>
        </div>
      ) : null}
      {conflict ? <div className="mt-3">{conflict}</div> : null}
      {deleted ? (
        <div className="mt-3 rounded-lg border border-amber-400/70 bg-amber-50 px-3 py-2.5 text-amber-950" role="status">
          <p className="text-[12px] font-semibold">Šis pasūtījums ir miskastē.</p>
          <button
            type="button"
            disabled={busy}
            onClick={onRestore}
            className="mt-2 inline-flex h-8 items-center whitespace-nowrap rounded-lg border border-amber-400/80 bg-white px-3 text-[12px] font-semibold text-amber-950 disabled:opacity-50"
          >
            Atjaunot
          </button>
        </div>
      ) : null}

      <div
        style={{ touchAction: "manipulation" }}
        onTouchStart={(e: TouchEvent<HTMLDivElement>) => {
          const target = e.target;
          if (target instanceof Element && target.closest("a,button,input,textarea,select,label,[data-iriss-no-swipe]")) {
            tabSwipeStartRef.current = null;
            return;
          }
          const touch = e.touches[0];
          tabSwipeStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }}
        onTouchEnd={(e: TouchEvent<HTMLDivElement>) => {
          const start = tabSwipeStartRef.current;
          tabSwipeStartRef.current = null;
          if (!start) return;
          const touch = e.changedTouches[0];
          if (!touch) return;
          const direction = irissHorizontalSwipeDirection(touch.clientX - start.x, touch.clientY - start.y);
          if (!direction) return;
          setTab((current) => irissTabAfterSwipe(IRISS_ORDER_ROOM_TABS, current, direction));
        }}
      >
      {tab === "overview" ? (
        <div className="mt-3 space-y-3">
          <section className={`${cardClass} py-3`}>
            <IrissOrderRoomNextSteps
              variant="banner"
              steps={steps}
              onSelect={(step) => {
                setTab(step.tab);
              }}
              onOpenSearch={() => setTab("search")}
            />
          </section>
          {/* Nils 28.10 (makets v3): aizpildījuma josla + kas trūkst. */}
          <section className={`${cardClass} flex flex-wrap items-center gap-3 py-3`} aria-label="Pasūtījuma aizpildījums">
            <div className="min-w-[220px] flex-1">
              <div className="flex justify-between text-[13px] font-semibold text-[var(--iriss-ink)]">
                <span>Pasūtījums aizpildīts</span>
                <span>
                  {progress.done} no {progress.total} soļiem
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--iriss-line)]">
                <i className="block h-full rounded-full bg-[var(--iriss-ok)]" style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }} />
              </div>
            </div>
            {progress.missing.length > 0 ? (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--iriss-warn)_12%,white)] px-2.5 py-1 text-[12px] font-semibold text-[var(--iriss-warn)]">Trūkst: {progress.missing.join(", ")}</span>
            ) : null}
          </section>
        <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-3">
            <IrissOrderStepCards
              rec={rec}
              onPatch={onPatch}
              onPatchRange={onPatchRange}
              onPatchRecord={onPatchRecord}
              onInactiveReason={onInactiveReason}
              onReadLink={onReadLink}
              readingUrl={readingUrl}
              readCountByUrl={readCountByUrl}
              phoneWarning={phoneWarning}
              googleContactsConfigured={googleContactsConfigured}
              googleContactBusy={googleContactBusy}
              onRetryGoogleContact={onRetryGoogleContact}
              onPdf={onPdf}
              orderPdfBusy={orderPdfBusy}
            />

            <div id="iriss-room-tame">
              <DzintarzemeTameSection
                orderId={rec.id}
                shellCard={cardClass}
                draft={rec.dzintarzemeTameDraft ?? defaultIrissDzintarzemeTameDraft()}
                orderBrandModel={rec.brandModel}
                advancePaidEur={parseIrissAdvanceAmount(rec.advance?.amount ?? "")}
                financingPercent={financingPercent}
                onDraftChange={(next) => onPatchRecord({ dzintarzemeTameDraft: next })}
                onGeneratedDocument={onGeneratedDocument}
                sectionSave={<IrissOrderSectionSaveButton disabled={busy || orderPdfBusy} onSave={onSave} />}
              />
            </div>

            <section className={`${cardClass} border-red-100/80 bg-red-50/20`}>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                <button type="button" onClick={onCreateOffer} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-[13px] font-semibold text-[var(--color-provin-accent)]">
                  <Plus className="h-4 w-4" aria-hidden />
                  Izveidot piedāvājumu
                </button>
                <AdminSaveButton onSave={() => void onSave()} state={roomSaveState} className="min-h-[44px]" />
                <button type="button" disabled={busy} onClick={onDeleteOrder} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-red-300/90 bg-white px-4 text-[13px] font-semibold text-red-800 disabled:opacity-50">
                  <Trash2 className="h-4 w-4" aria-hidden />
                  Dzēst pasūtījumu
                </button>
              </div>
            </section>
          </div>

          <aside className="space-y-3">
            <section className={cardClass} aria-label="Statuss">
              <CardTitle>Statuss</CardTitle>
              {/* P5 (Nils 20.11): viens ceļš - aizstāj 4 pogas + «Darījums» izvēli (dealWorkflowStatus paliek datos). */}
              <IrissOrderStagePath rec={rec} signals={stageSignals} onChange={onSetStage} />
            </section>
            {/* Nils 28.10: klients dublēts labajā pusē; tālrunis atver WhatsApp lietotni datorā. */}
            <section className={cardClass} aria-label="Klients">
              <CardTitle>Klients</CardTitle>
              <div className="divide-y divide-[var(--iriss-line)] text-[14px]">
                <div className="flex min-h-[40px] items-center justify-between gap-3">
                  <span className="text-[var(--iriss-ink-2)]">Vārds</span>
                  <b className="text-right">{clientName || "-"}</b>
                </div>
                <div className="flex min-h-[40px] items-center justify-between gap-3">
                  <span className="text-[var(--iriss-ink-2)]">Tālrunis</span>
                  {waAppHref ? (
                    <a href={waAppHref} className="font-bold text-[var(--iriss-ink)] underline underline-offset-[3px]" title="Atvērt WhatsApp">
                      {formatIrissListPhoneText(rec.phone)}
                    </a>
                  ) : (
                    <span className="text-[var(--iriss-ink-3)]">nav</span>
                  )}
                </div>
                <div className="flex min-h-[40px] items-center justify-between gap-3">
                  <span className="text-[var(--iriss-ink-2)]">E-pasts</span>
                  {rec.email.trim() ? <b className="truncate">{rec.email}</b> : <span className="text-[var(--iriss-ink-3)]">nav</span>}
                </div>
                <div className="flex min-h-[40px] items-center justify-between gap-3">
                  <span className="text-[var(--iriss-ink-2)]">Pasūtījuma datums</span>
                  <b>{rec.orderDate ? rec.orderDate.split("-").reverse().join(".") : "-"}</b>
                </div>
                {financingPercent > 0 ? (
                  <div className="flex min-h-[40px] items-center justify-between gap-3">
                    <span className="text-[var(--iriss-ink-2)]">Finansējums</span>
                    <b>
                      {financingPercent} %{financingEuro > 0 ? ` · ${String(Math.round(financingEuro)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} €` : ""}
                    </b>
                  </div>
                ) : null}
                {parseIrissAdvanceAmount(rec.advance?.amount ?? "") > 0 ? (
                  <div className="flex min-h-[40px] items-center justify-between gap-3">
                    <span className="text-[var(--iriss-ink-2)]">Avanss</span>
                    <b>
                      {rec.advance?.amount.trim()} €{rec.advance?.paidAt ? <span className="ml-1 text-[var(--iriss-ok)]">✓</span> : null}
                    </b>
                  </div>
                ) : null}
              </div>
            </section>
            <section className={cardClass}>
              <CardTitle>Statusa vēsture</CardTitle>
              {history.length === 0 ? (
                <p className="text-[13px] text-[var(--ink2)]">Statusa maiņas vēl nav.</p>
              ) : (
                <ol>
                  {history.slice(0, 8).map((entry) => (
                    <li key={`${entry.at}-${entry.from}-${entry.to}`} className="flex items-start justify-between gap-3 border-b border-dashed border-[var(--hair)] py-1.5 text-[13px] text-[var(--ink)] last:border-0">
                      <span className="min-w-0 rounded-full bg-[var(--fill)] px-2.5 py-1 text-[12px] font-semibold">
                        {entry.stage ? IRISS_ORDER_STAGE_LV[entry.stage] : irissOrderRoomStatusLabel(entry.to)}
                        {entry.reason ? ` (${entry.reason})` : ""}
                      </span>
                      <span className="shrink-0 text-[12px] text-[var(--ink2)]">
                        {irissOrderRoomStamp(entry.at)}
                        {entry.by && entry.by !== "operators" ? ` · ${entry.by}` : ""}
                        {entry.from ? ` · no ${irissOrderRoomStatusLabel(entry.from)}` : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section className={cardClass}>
              <CardTitle>Platformas</CardTitle>
              <p className="text-[14px] text-[var(--ink)]">{formatIrissOverviewPlatformsLine(platforms)}</p>
              <p className="mt-1 text-[12px] text-[var(--ink2)]">
                {linkCount > 0 ? `${linkCount} saglabātas meklēšanas saites` : "Nav saglabātu meklēšanas saišu"}
              </p>
              <details className="mt-2">
                <summary className="cursor-pointer text-[12px] font-semibold text-[var(--ink2)]">Platformu čipi</summary>
                <IrissListingPlatformChipsRow rec={rec} />
              </details>
              <button
                type="button"
                className="mt-2 text-[13px] font-semibold text-[var(--color-provin-accent)]"
                onClick={() => document.getElementById("iriss-step-filters")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                Saites - filtru kartītē
              </button>
              <IrissOrderSectionSaveButton disabled={busy || orderPdfBusy} onSave={onSave} />
            </section>
          </aside>
        </div>
        </div>
      ) : null}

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
            <button
              type="button"
              aria-pressed={criteriaOn}
              title="Rāda tikai auto, kas stingri atbilst kritērijiem, bez pielaides"
              className={`inline-flex h-[26px] items-center whitespace-nowrap rounded-full px-3 text-[12px] font-semibold ${
                criteriaOn ? "bg-[var(--chip-active-bg)] text-[var(--chip-active-fg)]" : "bg-[var(--fill)] text-[var(--ink2)]"
              }`}
              onClick={() => setCriteriaOn((v) => !v)}
            >
              {criteriaOn ? "Filtrs ieslēgts" : "Filtrs izslēgts"}
            </button>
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
          <IrissKasTraucet view={kasTrauce} loading={hiddenHitsState === "loading"} onFix={openCriteria} />
          {nederSuggestion ? <IrissNederSuggestionRow suggestion={nederSuggestion} onFix={openCriteria} /> : null}
          {reasonFor != null && dismissed.has(reasonFor) ? (
            <IrissNederReason
              current={reasons[reasonFor] ?? null}
              onPick={(reason) => {
                const target = safeHits.find((x) => x.id === reasonFor);
                if (target) void setHitHidden(target, true, reason);
                if (reason) setReasonFor(null);
              }}
              onUndo={() => {
                const target = safeHits.find((x) => x.id === reasonFor);
                if (target) void setHitHidden(target, false);
                setReasonFor(null);
              }}
              onClose={() => setReasonFor(null)}
            />
          ) : null}
          {bucket === "new" && hiddenHitsState !== "done" && fitSplit.hidden.length === 0 ? (
            <div className="flex min-h-11 flex-wrap items-center gap-x-1 text-[13px] text-[var(--ink2)]">
              <span>{hiddenHitsState === "error" ? "Ārpus kritērijiem esošos auto neizdevās ielādēt" : "Ielādē auto ārpus kritērijiem…"}</span>
              {hiddenHitsState === "error" ? (
                <button type="button" onClick={onRetryHiddenHits} className="min-h-11 !border-0 px-1 font-semibold text-[var(--ink)] underline underline-offset-2">
                  Mēģināt vēlreiz
                </button>
              ) : null}
            </div>
          ) : null}
          {!criteriaOn && hiddenHere > 0 ? (
            <div className="flex flex-wrap items-center gap-x-1 text-[13px] text-[var(--ink2)]">
              <span>{irissHiddenByFitLabel(hiddenHere)}</span>
              <button type="button" aria-expanded={showHidden} onClick={() => setShowHidden((v) => !v)} className="min-h-11 !border-0 px-1 font-semibold text-[var(--ink)] underline underline-offset-2">
                {showHidden ? "Paslēpt" : "Rādīt"}
              </button>
            </div>
          ) : null}
          {shownHits.length === 0 ? (
            <p className="rounded-[22px] bg-[var(--s1)] px-4 py-6 text-[14px] text-[var(--ink2)] shadow-[var(--sh)]">
              {listingsCache === "off"
                ? "Kešā nav ko rādīt."
                : criteriaOn
                  ? "Neviens auto neatbilst stingrajam filtram."
                  : bucket === "new" && (hiddenHitsState !== "done" || (hiddenHere > 0 && !showHidden))
                    ? "Kritēriju robežās pašlaik nav neviena auto."
                    : "Šajā statusā nav sludinājumu."}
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
                          fit={fitSplit.fits.get(hit.id)}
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
              <IrissOverflowItem
                onClick={() => {
                  setTab("overview");
                  window.setTimeout(() => document.getElementById("iriss-room-tame")?.scrollIntoView({ block: "start" }), 0);
                }}
              >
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
                onClick={() => {
                  setTab("overview");
                  window.setTimeout(() => document.getElementById("iriss-room-tame")?.scrollIntoView({ block: "start" }), 0);
                }}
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
      </div>

      <div className="iriss-action-dock md:hidden">
        <button type="button" disabled={orderPdfBusy} onClick={onPdf} className="iriss-ink-link flex h-[50px] min-w-0 flex-1 items-center justify-center rounded-full bg-[var(--s1,#fff)] text-[15px] font-semibold text-[var(--ink)] shadow-[inset_0_0_0_1px_var(--hair,#e5e7eb)]">
          {orderPdfBusy ? "PDF…" : "Līgums"}
        </button>
        <button type="button" onClick={onCreateOffer} className="flex h-[50px] min-w-0 flex-1 items-center justify-center rounded-full bg-[var(--iriss-graphite)] text-[15px] font-semibold text-white">
          Piedāvājums
        </button>
        <AdminSaveButton onSave={() => void onSave()} state={roomSaveState} className="!h-[50px] min-w-0 flex-1 text-[15px]" />
      </div>
      <AdminMobileSheet open={moreOpen} title="Darbības" onClose={() => setMoreOpen(false)}>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={orderPdfBusy}
            onClick={() => {
              setMoreOpen(false);
              onPdf();
            }}
            className="flex h-11 items-center justify-center rounded-full bg-[var(--fill-secondary)] text-[15px] font-semibold text-[var(--label)]"
          >
            {orderPdfBusy ? "PDF…" : "Līgums PDF"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onDeleteOrder();
            }}
            className="flex h-11 items-center justify-center rounded-full bg-[var(--fill-secondary)] text-[15px] font-semibold text-red-700"
          >
            Dzēst pasūtījumu
          </button>
        </div>
      </AdminMobileSheet>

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
  );
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

function IrissOrderHitMatchChrome({
  hit,
  rec,
  fit,
  hitStatus,
  duplicateLinks,
  onStatus,
  onStatusRestored,
}: {
  hit: IrissOrderRoomHit;
  rec: IrissPasutijumsRecord;
  fit?: IrissFitResult;
  hitStatus: Record<string, IrissListingHitStatus>;
  duplicateLinks: IrissVinDuplicateLink[];
  onStatus: (status: IrissListingHitStatus) => void;
  onStatusRestored: (status: IrissListingHitStatus) => void;
}) {
  let match: ReturnType<typeof irissOrderRoomMatch> | null = null;
  try {
    match = irissOrderRoomMatch(rec, hit, fit);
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
        {fit && fit.notes.length > 0 ? <span className="text-[12px] text-[var(--ink2)]">{fit.notes.join(" · ")}</span> : null}
        {match.missing ? <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">{match.missing}</span> : null}
        {/* Pielaidē esošajam vai ar nezināmiem laukiem «atbilst 100%» maldinātu: tas jau ir blakus. */}
        {match.percent != null && !fit?.notes.length && !match.missing ? (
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

