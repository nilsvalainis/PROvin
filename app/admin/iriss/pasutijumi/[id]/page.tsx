import { notFound, redirect } from "next/navigation";
import "@/components/iriss-piedavajumi/piedavajumi.css";
import { IrissPasutijumsEditor } from "@/components/admin/IrissPasutijumsEditor";
import { PdOrderStrip } from "@/components/admin/iriss-piedavajumi/PdOrderStrip";
import { listIrissPdRowsForOrder, readIrissPd, readIrissPdFirstView } from "@/lib/iriss-piedavajumi-store";
import { irissPdCommunicationEvents, type IrissCommunicationEvent } from "@/lib/iriss-communication-timeline";
import { irissPdRowsForViewer, irissPdViewerFromActor } from "@/lib/iriss-piedavajumi-staff";
import {
  getIrissListingsStorageState,
  readIrissListingsDismissed,
} from "@/lib/iriss-listings-aggregate-store";
import { readIrissListingsLatestViewWithMarketplace } from "@/lib/marketplace/view";
import { emptyIrissListingsDismissed, listingIsDismissed, type IrissDismissReason } from "@/lib/iriss-listings-dismiss";
import { orderRoomMatchProps, prepareIrissListingMatchWorkspace } from "@/lib/iriss-listing-match-store";
import { coerceIrissDuplicatesByListing, coerceIrissHitStatusMap } from "@/lib/iriss-order-room-match-props";
import { emptyIrissListingMarks } from "@/lib/iriss-listing-marks";
import { currentListingSearchCosts } from "@/lib/iriss-listings-search-costs";
import { irissOrderFit } from "@/lib/iriss-order-fit";
import { irissOrderServerView } from "@/lib/iriss-order-new-hits";
import { isEcarstradeNoPriceNoBid } from "@/lib/iriss-listing-order-gate";
import { irissOfferDeadlinesByOfferId } from "@/lib/iriss-offer-client-link";
import { readIrissOfferClientLinksForOrder } from "@/lib/iriss-offer-client-link-store";
import { isIrissPasutijumiStoreEnabled, isSafeIrissPasutijumsId, readIrissListingMarks, readIrissListingOrderOv, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";
import { stripIrissOfferImageDataUrls } from "@/lib/iriss-pasutijums-offer-images";
import { requireIrissSectionPage } from "@/lib/staff-auth";
import { parseOfferSourceRef } from "@/lib/iriss-stock-photos";
import { readGoogleContactsConfig } from "@/lib/google-contacts";
import { irissOrderStageSignals } from "@/lib/iriss-order-stage";
import { readAutoparksState } from "@/lib/iriss-autoparks-store";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function IrissPasutijumsDetailPage({
  params,
  searchParams,
}: Props & { searchParams?: Promise<{ newOffer?: string; noClientPdf?: string; offer?: string; room?: string; from?: string }> }) {
  const actor = await requireIrissSectionPage("pasutijumi");
  if (!isIrissPasutijumiStoreEnabled()) {
    redirect("/admin/iriss/pasutijumi");
  }
  const { id } = await params;
  if (!isSafeIrissPasutijumsId(id)) {
    notFound();
  }
  const rec = await readIrissPasutijums(id);
  if (!rec) {
    notFound();
  }
  const sp = (await searchParams) ?? {};
  const autoOpenNewOffer = sp.newOffer === "1";
  const forceNoClientPdf = sp.noClientPdf === "1";
  const autoOpenOfferId = typeof sp.offer === "string" ? sp.offer.trim() : "";
  const initialRoomTab = sp.room === "search" ? "search" : "overview";
  // Tikai jau saglabātais Meklētāja kešs. Sync, VIN OCR un citi maksas avoti šeit netiek saukti.
  // latest, dismissed un match darbavieta ir 45 s atmiņas kešs (IRISS_LISTINGS_READ_CACHE_TTL_MS).
  // Šis lasījums neraksta latest.json: ne pilnā atvēršanā, ne prefetch.
  const storage = getIrissListingsStorageState();
  const [latest, dismissedView, orderOv, marks, offerLinks, pdRows, allPdRows, autoparks] = await Promise.all([
    storage.enabled ? readIrissListingsLatestViewWithMarketplace() : Promise.resolve(null),
    storage.enabled ? readIrissListingsDismissed() : Promise.resolve(emptyIrissListingsDismissed()),
    readIrissListingOrderOv().catch(() => ({})),
    readIrissListingMarks().catch(() => emptyIrissListingMarks()),
    readIrissOfferClientLinksForOrder(id, { deadlines: irissOfferDeadlinesByOfferId(rec.offers) }).catch(() => []),
    // j70: šī klienta piedāvājumi no sadaļas «Piedāvājumi». P4: arī darbiniekam (bez avota).
    listIrissPdRowsForOrder(id)
      .then((rows) => irissPdRowsForViewer(rows, irissPdViewerFromActor(actor)))
      .catch(() => []),
    // P5: posma signāli (PD «Nosūtīts», saistītais Autoparka auto).
    listIrissPdRowsForOrder(id).catch(() => []),
    readAutoparksState().catch(() => null),
  ]);
  const stageSignals = irissOrderStageSignals(rec, allPdRows, autoparks?.cars ?? [], Date.now());
  // Nils 20.11 (audits 4): PD notikumi «Komunikācija» laika joslā (tikai skatītājam redzamie PD).
  const pdCommEvents: IrissCommunicationEvent[] = (
    await Promise.all(
      pdRows.map(async (row) => {
        const [pd, firstViewedAt] = await Promise.all([readIrissPd(row.id).catch(() => null), readIrissPdFirstView(row.id).catch(() => "")]);
        return pd ? irissPdCommunicationEvents(pd, { firstViewedAt }) : [];
      }),
    )
  ).flat();
  const listable = (latest?.vehicles ?? []).filter((v) => !isEcarstradeNoPriceNoBid(v));
  const match = storage.enabled
    ? await prepareIrissListingMatchWorkspace(listable, []).catch(() => null)
    : null;
  const roomMatch = match ? orderRoomMatchProps(match.state, id, match.duplicatesByListing) : null;
  // Tas pats aprēķins, no kura pasūtījumu saraksts ņem «N jauni sludinājumi».
  const listingCosts = currentListingSearchCosts();
  const { hits: roomHits, view: roomView } = irissOrderServerView(
    { id, fit: irissOrderFit(rec), offers: rec.offers },
    { vehicles: listable, orderOv, entries: match?.state.entries ?? [], dismissed: dismissedView.entries, marks, costs: listingCosts },
  );
  // Ārpus kritērijiem esošos redaktors ielādē fonā (`room-hits`), lai lapa paliek tikpat maza.
  const hiddenHitIds = new Set(roomView.hidden.map((hit) => hit.id));
  const roomHitIds = new Set(roomHits.map((hit) => hit.id));
  const dismissedHitIds = roomHits.filter((hit) => listingIsDismissed(hit, dismissedView.entries)).map((hit) => hit.id);
  // Iemesli tikai šī pasūtījuma noraidījumiem (vecie ieraksti bez iemesla neparādās).
  const dismissedReasons: Record<string, IrissDismissReason> = {};
  for (const e of dismissedView.entries) {
    if (e.id && e.reason && e.orderId === id && dismissedHitIds.includes(e.id)) dismissedReasons[e.id] = e.reason;
  }
  return (
    <>
      {pdRows.length ? <PdOrderStrip rows={pdRows} nowMs={Date.now()} /> : null}
      <IrissPasutijumsEditor
        initialRecord={stripIrissOfferImageDataUrls(rec)}
        autoOpenNewOffer={autoOpenNewOffer}
        autoOpenOfferId={autoOpenOfferId}
        forceNoClientPdf={forceNoClientPdf}
        seedFrom={parseOfferSourceRef(sp.from) ? sp.from : ""}
        roomHits={roomHits.filter((hit) => !hiddenHitIds.has(hit.id))}
        roomHitsPending={hiddenHitIds.size > 0}
        dismissedHitIds={dismissedHitIds}
        dismissedReasons={dismissedReasons}
        favHitIds={marks.fav.filter((x) => roomHitIds.has(x))}
        notedHitIds={Object.keys(marks.notes).filter((x) => roomHitIds.has(x))}
        listingCosts={listingCosts}
        listingsCache={storage.enabled ? "on" : "off"}
        initialOfferLinks={offerLinks}
        initialHitStatus={coerceIrissHitStatusMap(roomMatch?.hitStatus)}
        duplicatesByListing={coerceIrissDuplicatesByListing(roomMatch?.duplicates)}
        initialRoomTab={initialRoomTab}
        googleContactsConfigured={Boolean(readGoogleContactsConfig())}
        pdEntry
        pdRows={pdRows}
        pdCommEvents={pdCommEvents}
        stageSignals={stageSignals}
      />
    </>
  );
}
