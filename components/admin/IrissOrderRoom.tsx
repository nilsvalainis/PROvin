"use client";

import { AreaField } from "@/components/admin/iriss-order/fields";
import { HitDetails, HitFooter } from "@/components/admin/iriss-order/HitDetails";
import { KasTraucet, NederReasonSheet } from "@/components/admin/iriss-order/KasTraucet";
import { ListingRow, ListingRows, OutsideRow } from "@/components/admin/iriss-order/ListingRow";
import { irissListingRowView } from "@/lib/iriss-listing-row";
import { irissHitStatusIsManual, irissOrderFit } from "@/lib/iriss-order-fit";
import { irissKasTraucet } from "@/lib/iriss-kas-traucet";
import type { IrissDismissReason } from "@/lib/iriss-listings-dismiss";
import { irissNederSuggestion } from "@/lib/iriss-neder-iemesli";
import { orderMarketplacePriceTo } from "@/lib/marketplace/query-from-order";
import type { IrissOrderPhotoAlbum } from "@/lib/iriss-order-photos";
import {
  AdvanceFields,
  AutoFields,
  BudgetFields,
  ClientFields,
  LinksFields,
  NeedsFields,
  NotesFields,
  TechFields,
  type IrissOrderFormProps,
} from "@/components/admin/iriss-order/sections";
import { Alert, GapsRow, Lines, OrderHead, SaveAlert, SaveState } from "@/components/admin/iriss-order/overview";
import order from "@/components/admin/iriss-order/order.module.css";
import { FilterChips, Gh, Grp, IconBtn, LargeTitle, LegacyBody, Page, Row, Segments, Sheet, StateBox, SwitchRow, TopRow } from "@/components/admin/ios/ui";
import { IosSubpagesProvider, useIosSubpages } from "@/components/admin/ios/subpages";
import { useIrissTameRates } from "@/components/admin/useIrissTameRates";
import { AdminPhoneQueryContext, useAdminIsPhone } from "@/lib/use-admin-is-phone";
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
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { irissEffectiveClientFinancingPercent } from "@/lib/iriss-client-financing";
import { irissWhatsAppAppHref } from "@/lib/iriss-order-completion";
import { formatIrissListPhoneText } from "@/lib/iriss-pasutijumi-list-view";
import { DzintarzemeTameSection } from "@/components/admin/DzintarzemeTameSection";
import { parseIrissAdvanceAmount } from "@/lib/iriss-advance";
import { IrissCommunicationTimeline } from "@/components/admin/IrissCommunicationTimeline";
import { IrissOrderPhotoAlbumSection } from "@/components/admin/IrissOrderPhotoAlbumSection";
import { IrissMarketplaceLoadPanel } from "@/components/admin/IrissMarketplaceLoadPanel";
import { IrissOfferClientLinkBar } from "@/components/admin/IrissOfferClientLinkBar";
import { AdminChangeHistoryButton } from "@/components/admin/AdminChangeHistoryButton";
import { irissOrderSaveStatus } from "@/lib/iriss-order-save-status";
import { listingFmtEur } from "@/lib/iriss-listings-card";
import { parseIrissOrderBudget, serializeListingOrderFilter } from "@/lib/iriss-listings-orders";
import {
  IRISS_LIST_PREFS_KEY,
  irissListBrowserStorage,
  type IrissListPrefs,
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
import { formatIrissOverviewSavedCapsule } from "@/lib/iriss-order-overview-view";
import { IrissOrderStageBar, IrissOrderStatusFields } from "@/components/admin/IrissOrderStagePath";
import { irissOrderStage } from "@/lib/iriss-order-stage";
import { newIrissCommunicationEvent, timelineFromPasutijums, type IrissCommFilter, type IrissCommunicationEvent } from "@/lib/iriss-communication-timeline";
import { type IrissCommTypeFilter } from "@/lib/iriss-order-comm-view";
import { hitMatchesIrissPriceFilter, irissPriceChipFilterLabel, type IrissPriceChipFilter } from "@/lib/iriss-listing-price-chips";
import { formatOfferValidUntilLv } from "@/lib/iriss-offer-valid-until";
import { formatIrissPdPrice, irissPdRowEffectiveStatus } from "@/lib/iriss-piedavajumi";
import { IRISS_PD_STATUS_LV, irissPdNumberLabel, type IrissPdListRow } from "@/lib/iriss-piedavajumi-types";
import { IRISS_SEARCH_BUCKETS } from "@/lib/iriss-order-search-view";
import {
  IRISS_ORDER_ROOM_TEMPLATES,
  appendIrissOrderRoomNote,
  irissOrderRoomCommunicationCount,
  irissOrderRoomDocumentCount,
  irissOrderRoomHitBucket,
  irissOrderRoomHitPassesCriteria,
  splitIrissOrderRoomHits,
  irissOrderRoomListingLinkCount,
  irissOrderRoomOfferMatchesHit,
  irissOrderRoomOfferStatus,
  irissOrderRoomOfferTotal,
  irissOrderRoomPlatformLabels,
  irissOrderRoomStamp,
  irissOrderRoomVisibleHits,
  type IrissOrderRoomHit,
  type IrissOrderRoomHitBucket,
  type IrissOrderRoomTab,
} from "@/lib/iriss-order-room";
import { type IrissListingHitStatus } from "@/lib/iriss-listing-match-client";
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
  isIrissPasutijumsSearchOn,
  defaultIrissDzintarzemeTameDraft,
  type IrissGeneratedDocument,
  type IrissOfferRecord,
  type IrissOrderStage,
  type IrissOrderStageSignals,
  type IrissPasutijumsRecord,
} from "@/lib/iriss-pasutijumi-types";
import { type IrissOrderRangeField } from "@/lib/iriss-order-range-fields";

/** Nils: pasūtījumu telpas augšējā „Vēsture” pagaidām izslēgta (kods paliek). */
const IRISS_ORDER_ROOM_SHOW_CHANGE_HISTORY = false;

function offerStateLabel(offer: IrissOfferRecord, link: IrissOfferClientLinkAdminView | null): string {
  if (link?.status === "declined") return "Noraidīts";
  if (link && link.status !== "revoked" && link.viewCount > 0) return `Atvērts ${link.viewCount}×`;
  if (irissOrderRoomOfferStatus(offer) !== "ready") return "Melnraksts";
  return link && link.status !== "revoked" ? link.statusLabel : "Sagatavots";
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
  /** Noraidīto auto iemesli šajā pasūtījumā (hit id -> iemesls). */
  dismissedReasons?: Record<string, IrissDismissReason>;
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
  dismissedReasons,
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
  /** Stingrais filtrs: ieslēdz tikai cilvēks filtru logā. */
  const [criteriaOn, setCriteriaOn] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [viewSheet, setViewSheet] = useState<"" | "filter" | "load" | "templates" | "mark">("");
  const [hitId, setHitId] = useState<string | null>(null);
  const [offerId, setOfferId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<IrissListPrefs>(() => {
    const storage = irissListBrowserStorage();
    return storage ? migrateIrissListPrefs(storage) : parseIrissListPrefs(null);
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [favIds, setFavIds] = useState<Set<string>>(() => new Set());
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set(stringList(dismissedHitIds)));
  const [reasons, setReasons] = useState<Record<string, IrissDismissReason>>(() => ({ ...dismissedReasons }));
  /** Auto, kuram pēc «Neder» piedāvā iemeslu. */
  const [reasonFor, setReasonFor] = useState<string | null>(null);
  const [roomMsg, setRoomMsg] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [offerLinks, setOfferLinks] = useState<IrissOfferClientLinkAdminView[]>(Array.isArray(initialOfferLinks) ? initialOfferLinks : []);
  const [linkBusyId, setLinkBusyId] = useState<string | null>(null);
  const [hitStatus, setHitStatus] = useState<Record<string, IrissListingHitStatus>>(() => coerceIrissHitStatusMap(initialHitStatus));
  const duplicates = coerceIrissDuplicatesByListing(duplicatesByListing);
  const safeHits = (Array.isArray(hits) ? hits : []).filter((hit) => hit && typeof hit.id === "string");
  useEffect(() => {
    if (tab !== "search") return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [tab]);

  useEffect(() => {
    setDismissed(new Set(stringList(dismissedHitIds)));
  }, [dismissedHitIds]);
  useEffect(() => {
    setReasons({ ...dismissedReasons });
  }, [dismissedReasons]);

  useEffect(() => {
    const storage = irissListBrowserStorage();
    if (!storage) return;
    const loaded = migrateIrissListPrefs(storage);
    setPrefs(loaded);
    setFavIds(new Set(loaded.fav));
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
  // Nils 23.12: ārpus kritēriju pielaides auto paslēpti vienā rindā, pielaidē esošie aiz precīzajiem.
  const fitSplit = useMemo(
    () =>
      splitIrissOrderRoomHits(
        rec,
        visibleHits,
        (hit) => dismissed.has(hit.id) || favIds.has(hit.id) || offeredIds.has(hit.id) || irissHitStatusIsManual(irissHitStatusOf(hitStatus, hit.id)),
      ),
    [dismissed, favIds, hitStatus, offeredIds, rec, visibleHits],
  );
  // «Kas traucē»: tie paši auto un tā pati atbilstības funkcija, tikai bez noraidītajiem un ar roku atzīmētajiem.
  const kasTrauce = useMemo(
    () =>
      irissKasTraucet({
        fit: irissOrderFit(rec),
        vehicles: visibleHits.filter(
          (hit) => !hit.manualLink && !dismissed.has(hit.id) && !favIds.has(hit.id) && !offeredIds.has(hit.id) && !irissHitStatusIsManual(irissHitStatusOf(hitStatus, hit.id)),
        ),
        marketplacePriceTo: orderMarketplacePriceTo,
        nowMs,
      }),
    [dismissed, favIds, hitStatus, nowMs, offeredIds, rec, visibleHits],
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
  const orderStage = irissOrderStage(rec, stageSignals);
  const clientName = irissOrderClientName(rec);
  const savedTime = irissOrderRoomStamp(rec.updatedAt).split(" ")[1] ?? "";
  const saveStatus = saveState
    ? irissOrderSaveStatus({ ...saveState, savedTime })
    : { kind: busy || orderPdfBusy ? ("saving" as const) : ("saved" as const), label: formatIrissOverviewSavedCapsule(savedTime) };
  const linkCount = irissOrderRoomListingLinkCount(rec);
  const platforms = irissOrderRoomPlatformLabels(visibleHits);
  const budget = parseIrissOrderBudget(rec.totalBudget);
  // Pārskata rindas skaits nemainās no stingrā filtra vai atvērtiem paslēptajiem; noraidītos neskaita.
  const countedHits = fitSplit.shown.filter((hit) => bucketOf(hit) !== "reject");
  const listingCount = countedHits.length;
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
  const newCount = countedHits.filter((hit) => (statusOf(hit.id) === "jauns" || (irissHitStatusIsUnset(hitStatus, hit.id) && hit.change === "new"))).length;
  const tameHasCar = irissTameInputFromDraft(rec.dzintarzemeTameDraft, rec.brandModel).autoPrice > 0;
  const financingPercent = irissEffectiveClientFinancingPercent(rec);
  const replies = replyHistoryRows(rec.offers, offerLinks);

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
    const subject = rec.brandModel.trim() || "Pasūtījums";
    window.location.href = `mailto:${rec.email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  const offerTotal = rec.offers.length + pdRows.length;
  const title = rec.brandModel.trim() || "Pasūtījums";
  const withCount = (label: string, n: number) => (n > 0 ? `${label} ${n}` : label);
  const tabs = (
    <Segments
      label="Pasūtījuma skats"
      value={tab}
      onChange={setTab}
      items={[
        { id: "overview", label: "Pārskats" },
        { id: "search", label: withCount("Sludinājumi", listingCount) },
        { id: "offers", label: withCount("Piedāvājumi", offerTotal) },
        { id: "communication", label: withCount("Komunikācija", commCount) },
        { id: "documents", label: withCount("Dokumenti", docCount) },
      ]}
    />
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
                <KasTraucet view={kasTrauce} loading={hiddenHitsState === "loading"} onOpen={openSection} />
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

  const hit = hitId ? (safeHits.find((x) => x.id === hitId) ?? null) : null;
  const offer = offerId ? (rec.offers.find((x) => x.id === offerId) ?? null) : null;
  const closeViewSheet = () => setViewSheet("");
  /** Kritērijus labo pasūtījuma sadaļās; «atpakaļ» atgriež sludinājumos. */
  const editSection = (id: IrissOrderSection, field: string, line: string) => {
    closeViewSheet();
    openSection(id, field, line);
  };
  const outsideOnly = bucket === "new" && (hiddenHitsState !== "done" || (fitSplit.hidden.length > 0 && !showHidden));
  const isNewHit = (h: IrissOrderRoomHit) => statusOf(h.id) === "jauns" || (irissHitStatusIsUnset(hitStatus, h.id) && h.change === "new");
  /** Atverot auto, «Jauns» kļūst par «Skatīts» - tāpat kā kopējā sludinājumu lapā. */
  const openHit = (h: IrissOrderRoomHit) => {
    setHitId(h.id);
    if (isNewHit(h)) void setListingStatus(h, "skatits");
  };
  const addEvent = (event: IrissCommunicationEvent) => onPatchRecord({ communicationEvents: [...(rec.communicationEvents ?? []), event] });
  const docHref = (id: string) => `/api/admin/iriss-pasutijumi/${encodeURIComponent(rec.id)}/generated-document/${encodeURIComponent(id)}`;
  const docSub = (doc: IrissGeneratedDocument) => [formatGeneratedDocumentWhen(doc.createdAt), doc.size ? formatGeneratedDocumentSize(doc.size) : ""].filter(Boolean).join(" · ");
  /** Albuma foto pievieno jaunākajam vecās formas piedāvājumam. */
  const copyAlbumToOffer = (album: IrissOrderPhotoAlbum | undefined) => {
    const last = rec.offers[rec.offers.length - 1];
    if (!last || !album?.attachments.length) return;
    onPatchRecord({ offers: rec.offers.map((x) => (x.id === last.id ? { ...x, attachments: [...x.attachments, ...album.attachments].slice(0, 60) } : x)) });
  };

  const searchView = (
    <>
      <FilterChips
        label="Sludinājumu filtri"
        items={[
          ...IRISS_SEARCH_BUCKETS.map((x) => ({ id: x.id, label: x.label, count: bucketCounts[x.id], on: bucket === x.id, onClick: () => setBucket(x.id) })),
          ...(["down", "up"] as const).map((x) => ({ id: `cena-${x}`, label: irissPriceChipFilterLabel(x), on: priceFilter === x, onClick: () => setPriceFilter(priceFilter === x ? "all" : x) })),
        ]}
      />
      <Grp>
        <Row tt={irissOrderCriteriaLines(allTiles).filter((x) => x.id === "auto" || x.id === "tech").map((x) => x.text).join(", ")} clamp={1} chv onClick={() => setViewSheet("filter")} data="kriteriji" />
        {nederSuggestion ? <Row tt={nederSuggestion.text} sb={nederSuggestion.action} chv onClick={() => editSection(nederSuggestion.section, nederSuggestion.field, "")} data="neder-ieteikums" /> : null}
      </Grp>
      {shownHits.length === 0 ? (
        <StateBox kind="empty" title={listingsCache === "off" ? "Kešā nav ko rādīt." : criteriaOn ? "Neviens auto neatbilst stingrajam filtram." : outsideOnly ? "Kritēriju robežās pašlaik nav neviena auto." : "Šajā statusā nav sludinājumu."} action={{ label: "Tirgus ielāde", onClick: () => setViewSheet("load") }} />
      ) : null}
      <ListingRows
        items={shownHits}
        getKey={(h) => h.id}
        render={(h) => (
          <ListingRow
            key={h.id}
            id={h.id}
            platform={h.platform}
            image={h.thumbUrl || h.imageUrl}
            view={irissListingRowView(h, nowMs)}
            note={[...(fitSplit.fits.get(h.id)?.notes ?? []), duplicates[h.id]?.length ? "Dublikāts" : ""].filter(Boolean).join(" · ")}
            unread={isNewHit(h)}
            fav={favIds.has(h.id)}
            hidden={dismissed.has(h.id)}
            onOpen={() => openHit(h)}
            onFav={() => toggleFav(h.id)}
            onHide={() => void setHitHidden(h, !dismissed.has(h.id))}
          />
        )}
      />
      {!criteriaOn && bucket === "new" && (fitSplit.hidden.length > 0 || hiddenHitsState !== "done") ? (
        <OutsideRow count={fitSplit.hidden.length} state={hiddenHitsState} open={showHidden} onToggle={() => setShowHidden((v) => !v)} onRetry={onRetryHiddenHits} />
      ) : null}
      <Sheet open={viewSheet === "filter"} title="Filtri un ielāde" onClose={closeViewSheet}>
        <Gh>Kritēriji</Gh>
        <Grp>
          <Lines lines={[...irissOrderCriteriaLines(allTiles), ...irissOrderMoneyLines(allTiles, tameHasCar).filter((x) => x.id === "budget")]} active={null} onOpen={editSection} />
          <SwitchRow label="Stingri pēc kritērijiem" sub="Bez pielaides" checked={criteriaOn} onChange={setCriteriaOn} />
        </Grp>
        <Gh>Cena</Gh>
        <Grp>
          {(["all", "down", "up"] as const).map((x) => (
            <Row key={x} tt={irissPriceChipFilterLabel(x)} ck={priceFilter === x} onClick={() => setPriceFilter(x)} />
          ))}
        </Grp>
        <Grp>
          <Row tt="Tirgus ielāde" val="mobile.de, AutoScout24" chv onClick={() => setViewSheet("load")} data="ielade" />
          <Row tt="Sludinājumu saites" val={linkCount || null} chv onClick={() => editSection("links", "", "")} />
          <Row tt="Atvērt meklētājā" chv href={searchHref} />
        </Grp>
      </Sheet>
      <Sheet open={viewSheet === "load"} title="Tirgus ielāde" onClose={closeViewSheet}>
        <LegacyBody>
          <IrissMarketplaceLoadPanel orderId={rec.id} onLoaded={onMarketplaceLoaded} onFixCriteria={() => editSection("auto", "", "auto")} />
        </LegacyBody>
      </Sheet>
      <NederReasonSheet
        open={reasonFor != null && dismissed.has(reasonFor)}
        current={reasonFor ? (reasons[reasonFor] ?? null) : null}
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
      <Sheet
        open={Boolean(hit)}
        title={hit?.title || "Sludinājums"}
        onClose={() => setHitId(null)}
        footer={
          hit ? (
            <HitFooter
              hit={hit}
              onPrepareOffer={() => {
                setHitId(null);
                onPrepareOffer(hit);
              }}
            />
          ) : null
        }
      >
        {hit ? (
          <HitDetails
            key={hit.id}
            rec={rec}
            hit={hit}
            fit={fitSplit.fits.get(hit.id)}
            budget={budget}
            prefs={prefs}
            nowMs={nowMs}
            fav={favIds.has(hit.id)}
            dismissed={dismissed.has(hit.id)}
            status={statusOf(hit.id)}
            statusUnset={irissHitStatusIsUnset(hitStatus, hit.id)}
            duplicates={duplicates[hit.id] ?? []}
            searchHref={searchHref}
            onStatus={(next) => void setListingStatus(hit, next)}
            onStatusRestored={(next) => setHitStatus((prev) => ({ ...prev, [hit.id]: next }))}
            onToggleFav={() => toggleFav(hit.id)}
            onHidden={(hidden) => {
              void setHitHidden(hit, hidden);
              setHitId(null);
            }}
          />
        ) : null}
      </Sheet>
    </>
  );

  const offerLink = offer ? (offerLinks.find((x) => x.offerId === offer.id) ?? null) : null;
  const offersView = (
    <>
      <Grp>
        <Row act tt="Izveidot piedāvājumu" onClick={onCreateOffer} />
        <Row tt="Jauns piedāvājums bez klienta datiem" chv href={IRISS_PD_NEW_PATH} />
      </Grp>
      {offerTotal > 0 ? (
        <Grp>
          {pdRows.map((row) => (
            <Row
              key={row.id}
              tt={row.title || irissPdNumberLabel(row.number)}
              sb={[IRISS_PD_STATUS_LV[irissPdRowEffectiveStatus(row, Date.now())], irissPdNumberLabel(row.number), row.validUntil ? `līdz ${formatOfferValidUntilLv(row.validUntil)}` : "", row.carConflict ? "Auto aizņemts" : ""].filter(Boolean).join(" · ")}
              val={formatIrissPdPrice(row.price) || "Cena nav"}
              href={`/admin/iriss/piedavajumi/${row.id}`}
              chv
              data="pd"
            />
          ))}
          {rec.offers.map((x, i) => {
            const total = irissOrderRoomOfferTotal(x);
            return (
              <Row
                key={x.id}
                tt={x.brandModel.trim() || x.title || `Piedāvājums ${i + 1}`}
                sb={[offerStateLabel(x, offerLinks.find((l) => l.offerId === x.id) ?? null), "Vecā forma"].join(" · ")}
                val={total != null ? listingFmtEur(total) : "Cena nav"}
                chv
                onClick={() => setOfferId(x.id)}
                data="veca-forma"
              />
            );
          })}
        </Grp>
      ) : (
        <StateBox kind="empty" title="Šim klientam vēl nav piedāvājumu" />
      )}
      {rec.offers.length > 0 ? (
        <>
          <Gh>Atbilžu vēsture</Gh>
          <Grp>
            {replies.length === 0 ? <Row tt="Klientu atbilžu vēl nav." /> : null}
            {replies.map((row) => (
              <Row key={row.id} tt={row.text} sb={row.side} />
            ))}
          </Grp>
        </>
      ) : null}
      <Grp>
        <Row tt="Sludinājumu saites" val={linkCount || null} chv onClick={() => openSection("links")} data="links" />
      </Grp>
      <Sheet open={Boolean(offer)} title={offer?.title || "Piedāvājums"} onClose={() => setOfferId(null)}>
        {offer ? (
          <>
            <Grp>
              <Row tt={offer.brandModel.trim() || "Marka nav norādīta"} sb={[offerSourceLabel(offer.sourceRef), offer.auctionPlatform.trim()].filter(Boolean).join(" · ") || undefined} val={irissOrderRoomOfferTotal(offer) != null ? listingFmtEur(irissOrderRoomOfferTotal(offer)!) : "Cena nav"} />
              <Row
                tt={offerStateLabel(offer, offerLink)}
                sb={[
                  offerLink ? `Nosūtīts ${formatIrissOfferLinkStamp(offerLink.createdAt)}` : "Nav nosūtīts",
                  offerLink && offerLink.viewCount > 0 ? `pēdējoreiz atvērts ${formatIrissOfferLinkStamp(offerLink.statusAt)}` : "",
                  offerLink?.question ?? "",
                ].filter(Boolean).join(" · ")}
              />
            </Grp>
            <Grp>
              <Row
                act
                tt="Atvērt"
                chv
                onClick={() => {
                  setOfferId(null);
                  onEditOffer(offer);
                }}
              />
              {onLegacyToPd ? <Row tt={legacyToPdBusyId === offer.id ? "Veido..." : "Jauns PD uz šī bāzes"} disabled={legacyToPdBusyId !== ""} onClick={() => onLegacyToPd(offer)} /> : null}
              <Row tt="PDF" onClick={() => onOpenOfferPdf(offer.id)} />
              <Row tt="PDF bez attēliem" onClick={() => onOpenOfferPdf(offer.id, true)} />
            </Grp>
            {offerLink ? (
              <LegacyBody>
                <IrissOfferClientLinkBar
                  offerId={offer.id}
                  link={offerLink}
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
              </LegacyBody>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </>
  );

  const communicationView = (
    <>
      <Grp>
        {phone ? <Row tt="Zvanīt" val={formatIrissListPhoneText(rec.phone) || "Tālrunis nav"} disabled={!canCall} onClick={onCall} /> : null}
        <Row tt="WhatsApp" val={phone ? undefined : formatIrissListPhoneText(rec.phone) || "Tālrunis nav"} disabled={!canCall} onClick={() => onWhatsappText(composer)} />
        {canEmail ? <Row tt="E-pasts" sb={rec.email.trim()} onClick={() => openMail(composer)} /> : null}
      </Grp>
      <Grp>
        <AreaField label="Ziņa vai piezīme" rows={2} value={composer} onChange={setComposer} />
        <Row tt="Šabloni" chv onClick={() => setViewSheet("templates")} data="sabloni" />
        {composer.trim() ? (
          <Row
            act
            tt="Saglabāt kā piezīmi"
            onClick={() => {
              if (appendIrissOrderRoomNote(rec.notes, composer, new Date().toISOString()) === rec.notes) return;
              onAppendNote(composer);
              setComposer("");
            }}
          />
        ) : null}
        <Row tt="Atzīmēt saziņu" chv onClick={() => setViewSheet("mark")} data="atzimet" />
      </Grp>
      <IrissCommunicationTimeline items={commTimeline} filter={commFilter} onFilter={setCommFilter} typeFilter={commTypeFilter} onTypeFilter={setCommTypeFilter} />
      <Sheet open={viewSheet === "templates"} title="Šabloni" onClose={closeViewSheet}>
        <Grp>
          {IRISS_ORDER_ROOM_TEMPLATES.map((t) => (
            <Row
              key={t.id}
              tt={t.label}
              sb={t.text}
              onClick={() => {
                setComposer(t.text);
                closeViewSheet();
              }}
            />
          ))}
        </Grp>
      </Sheet>
      <Sheet open={viewSheet === "mark"} title="Atzīmēt saziņu" onClose={closeViewSheet}>
        <Grp>
          {(
            [
              ["Nosūtīts WhatsApp", () => newIrissCommunicationEvent("whatsapp", "Nosūtīts WhatsApp", { status: "sent", body: composer })],
              ["Klienta atbilde", () => newIrissCommunicationEvent("call", "Klienta atbilde", { status: "answered", body: composer })],
              ["Neatzīmēts zvans", () => newIrissCommunicationEvent("call", "Neatzīmēts zvans", { status: "missed" })],
            ] as const
          ).map(([label, make]) => (
            <Row
              key={label}
              tt={label}
              onClick={() => {
                addEvent(make());
                closeViewSheet();
              }}
            />
          ))}
        </Grp>
      </Sheet>
    </>
  );

  const documentsView = (
    <>
      <Grp>
        {generatedDocs.filter((doc) => doc.kind !== "contract").map((doc) => (
          <Row key={doc.id} tt={doc.name} sb={[generatedDocumentKindLabel(doc.kind), docSub(doc)].filter(Boolean).join(" · ")} chv href={docHref(doc.id)} />
        ))}
        <Row tt="Pasūtījuma līgums" sb={latestContract ? [latestContract.name, docSub(latestContract)].filter(Boolean).join(" · ") : "Vēl nav izveidots"} chv={Boolean(latestContract)} href={latestContract ? docHref(latestContract.id) : undefined} data="ligums" />
        <Row act tt={orderPdfBusy ? "Veido PDF..." : latestContract ? "Izveidot līgumu no jauna" : "Izveidot līgumu"} disabled={orderPdfBusy} onClick={onPdf} />
        <Row tt="Izmaksu tāme" chv onClick={() => openSection("tame", "", "total")} data="tame" />
        {rec.offers.map((x, i) => (
          <Row key={x.id} tt={`${x.title || `Piedāvājums ${i + 1}`} PDF`} sb={x.brandModel.trim() || undefined} chv onClick={() => onOpenOfferPdf(x.id)} />
        ))}
        <Row act tt="Izveidot piedāvājumu" onClick={onCreateOffer} />
      </Grp>
      <IrissOrderPhotoAlbumSection
        albumId="inspection"
        album={rec.inspectionPhotos}
        onChange={(next) => onPatchRecord({ inspectionPhotos: next })}
        onFiles={(files) => onAlbumFiles?.("inspection", files)}
        busy={albumBusy}
        onCopyToOffer={rec.offers.length ? () => copyAlbumToOffer(rec.inspectionPhotos) : undefined}
      />
      <IrissOrderPhotoAlbumSection
        albumId="documents"
        album={rec.documentPhotos}
        onChange={(next) => onPatchRecord({ documentPhotos: next })}
        onFiles={(files) => onAlbumFiles?.("documents", files)}
        busy={albumBusy}
        onCopyToOffer={rec.offers.length ? () => copyAlbumToOffer(rec.documentPhotos) : undefined}
      />
    </>
  );

  return (
    <Page bar={false} className={order.page}>
      <div className={order.wrap} data-iriss-order-room={tab}>
        {backRow}
        <LargeTitle sub={phone ? undefined : [title, clientName].filter(Boolean).join(", ")} end={tab === "search" ? <IconBtn icon="filter" label="Filtri un ielāde" onClick={() => setViewSheet("filter")} /> : undefined}>
          {VIEW_TITLE[tab]}
        </LargeTitle>
        {alerts}
        {phone ? null : tabs}
        <div className={tab === "search" ? undefined : order.narrow}>
          {tab === "search" ? searchView : tab === "offers" ? offersView : tab === "communication" ? communicationView : documentsView}
        </div>
      </div>
      {menu}
    </Page>
  );
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}
