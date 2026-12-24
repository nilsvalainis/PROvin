import { notFound, redirect } from "next/navigation";
import "@/components/iriss-piedavajumi/piedavajumi.css";
import { IrissPasutijumsEditor } from "@/components/admin/IrissPasutijumsEditor";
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
import { irissOrderSearchBrandModel } from "@/lib/iriss-extra-models";
import { irissHitStatusIsManual } from "@/lib/iriss-order-fit";
import { buildIrissOrderRoomHits, irissOrderRoomOfferMatchesHit, splitIrissOrderRoomHits } from "@/lib/iriss-order-room";
import { isEcarstradeNoPriceNoBid } from "@/lib/iriss-listing-order-gate";
import { irissOfferDeadlinesByOfferId } from "@/lib/iriss-offer-client-link";
import { readIrissOfferClientLinksForOrder } from "@/lib/iriss-offer-client-link-store";
import { isIrissPasutijumiStoreEnabled, isSafeIrissPasutijumsId, readIrissListingOrderOv, readIrissPasutijums } from "@/lib/iriss-pasutijumi-store";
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
}: Props & { searchParams?: Promise<{ newOffer?: string; noClientPdf?: string; offer?: string; room?: string; from?: string; jauns?: string }> }) {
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
  const [latest, dismissedView, orderOv, offerLinks, pdRows, allPdRows, autoparks] = await Promise.all([
    storage.enabled ? readIrissListingsLatestViewWithMarketplace() : Promise.resolve(null),
    storage.enabled ? readIrissListingsDismissed() : Promise.resolve(emptyIrissListingsDismissed()),
    readIrissListingOrderOv().catch(() => ({})),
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
  const roomHits = buildIrissOrderRoomHits(listable, id, orderOv, roomMatch ? new Set(roomMatch.extraListingIds) : undefined, irissOrderSearchBrandModel(rec.brandModel ?? "", rec.modelExtension));
  // Ārpus kritērijiem esošos redaktors ielādē fonā (`room-hits`), lai lapa paliek tikpat maza.
  const hiddenHitIds = new Set(
    splitIrissOrderRoomHits(
      rec,
      roomHits,
      (hit) =>
        irissHitStatusIsManual(roomMatch?.hitStatus[hit.id]) ||
        listingIsDismissed(hit, dismissedView.entries) ||
        rec.offers.some((offer) => irissOrderRoomOfferMatchesHit(offer, hit)),
    ).hidden.map((hit) => hit.id),
  );
  const dismissedHitIds = roomHits.filter((hit) => listingIsDismissed(hit, dismissedView.entries)).map((hit) => hit.id);
  // Iemesli tikai šī pasūtījuma noraidījumiem (vecie ieraksti bez iemesla neparādās).
  const dismissedReasons: Record<string, IrissDismissReason> = {};
  for (const e of dismissedView.entries) {
    if (e.id && e.reason && e.orderId === id && dismissedHitIds.includes(e.id)) dismissedReasons[e.id] = e.reason;
  }
  return (
    <>
      <IrissPasutijumsEditor
        initialRecord={stripIrissOfferImageDataUrls(rec)}
        quickForm={sp.jauns === "1"}
        autoOpenNewOffer={autoOpenNewOffer}
        autoOpenOfferId={autoOpenOfferId}
        forceNoClientPdf={forceNoClientPdf}
        seedFrom={parseOfferSourceRef(sp.from) ? sp.from : ""}
        roomHits={roomHits.filter((hit) => !hiddenHitIds.has(hit.id))}
        roomHitsPending={hiddenHitIds.size > 0}
        dismissedHitIds={dismissedHitIds}
        dismissedReasons={dismissedReasons}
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
