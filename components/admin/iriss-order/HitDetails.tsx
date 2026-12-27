"use client";

/** Viens sludinājums pasūtījumā (lapa no apakšas): foto, cena un budžets, atbilstība, statuss, darbības. */

import type { ReactNode } from "react";
import { AdminChangeHistoryButton } from "@/components/admin/AdminChangeHistoryButton";
import { IrissOrderMatchBoundary, IrissOrderMatchFallback } from "@/components/admin/IrissOrderMatchBoundary";
import { Btn, Gh, Grp, Row, cx, iosStyles as s } from "@/components/admin/ios/ui";
import { PhotoStrip } from "@/components/admin/iriss-order/ListingRow";
import r from "@/components/admin/iriss-order/listing.module.css";
import { listingHistoryRecordId } from "@/lib/admin-change-history";
import { IRISS_LISTING_HIT_STATUSES, IRISS_LISTING_HIT_STATUS_LV, isIrissListingHitStatus, type IrissListingHitStatus } from "@/lib/iriss-listing-match-client";
import type { IrissFitResult } from "@/lib/iriss-order-fit";
import { irissPriceHistoryRows } from "@/lib/iriss-listing-price-chips";
import { listingBudgetFitPill, listingCountdown, listingDaysInAuctionLabel, listingSpecCells, listingSubtitleParts } from "@/lib/iriss-listings-card";
import type { IrissListPrefs } from "@/lib/iriss-listings-operator-prefs";
import { listingTaxLabel } from "@/lib/iriss-listings-vat";
import { irissOrderRoomMatch, type IrissOrderRoomHit } from "@/lib/iriss-order-room";
import { orderRoomHitGallery, orderRoomHitPricing, orderRoomHitStockNo } from "@/lib/iriss-order-room-hit-pricing";
import { coerceIrissVinDuplicateLinks } from "@/lib/iriss-order-room-match-props";
import { formatIrissHitSourceLine, irissHitAuctionUrl } from "@/lib/iriss-order-search-view";
import type { IrissPasutijumsRecord } from "@/lib/iriss-pasutijumi-types";
import { formatIrissEurWhole } from "@/lib/iriss-price-format";

export type HitDetailsProps = {
  rec: IrissPasutijumsRecord;
  hit: IrissOrderRoomHit;
  /** Pielaides vērtējums: «km +12 000». */
  fit?: IrissFitResult;
  budget: number | null;
  prefs: IrissListPrefs;
  nowMs: number;
  fav: boolean;
  dismissed: boolean;
  status: IrissListingHitStatus;
  /** Statuss nav ne reizi mainīts. */
  statusUnset: boolean;
  duplicates: unknown;
  searchHref: string;
  onStatus: (status: IrissListingHitStatus) => void;
  onStatusRestored: (status: IrissListingHitStatus) => void;
  onToggleFav: () => void;
  onHidden: (hidden: boolean) => void;
};

function Match({ rec, hit, fit, isNew }: { rec: IrissPasutijumsRecord; hit: IrissOrderRoomHit; fit?: IrissFitResult; isNew: boolean }) {
  let match: ReturnType<typeof irissOrderRoomMatch>;
  try {
    match = irissOrderRoomMatch(rec, hit, fit?.nearIds);
  } catch {
    return <IrissOrderMatchFallback />;
  }
  const pass = match.badges.filter((b) => b.pass).map((b) => b.label);
  const fail = match.badges.filter((b) => !b.pass).map((b) => b.label);
  // Pielaidē esošajam «100 %» maldinātu: novirze ir savā rindā.
  const near = fit?.notes ?? [];
  const val = [isNew ? "Jauns" : "", match.percent != null && !near.length ? `${match.percent} %` : ""].filter(Boolean).join(", ");
  if (!pass.length && !fail.length && !near.length && !val) return null;
  return (
    <Grp>
      <Row tt="Atbilst kritērijiem" sb={pass.join(", ") || undefined} val={val || undefined} dot={fail.length ? undefined : pass.length ? "ok" : undefined} />
      {near.length ? <Row tt="Pielaidē" sb={near.join(" · ")} /> : null}
      {fail.length ? <Row dot="err" tt="Neatbilst" sb={fail.join(", ")} /> : null}
    </Grp>
  );
}

export function HitDetails(p: HitDetailsProps) {
  const { hit } = p;
  const pricing = orderRoomHitPricing(hit, p.prefs, p.budget);
  const cd = listingCountdown(hit.auctionEndAt, p.nowMs);
  const total = pricing.gala ?? pricing.real?.total ?? null;
  const fit = p.budget != null && total != null ? listingBudgetFitPill(p.budget, total) : null;
  const specs = listingSpecCells({
    firstRegistration: hit.firstRegistration || hit.year,
    mileageKm: hit.mileageKm,
    fuel: text(hit.fuel),
    transmission: text(hit.transmission),
    powerKw: hit.powerKw == null ? "" : String(hit.powerKw),
  });
  const stock = orderRoomHitStockNo(hit);
  const city = hit.location.replace(/,\s*[A-Z]{2}$/i, "").trim();
  const duplicates = coerceIrissVinDuplicateLinks(p.duplicates);
  const history = irissPriceHistoryRows(hit.priceHistory);
  const auctionUrl = irissHitAuctionUrl(hit);
  const extraLinks = (hit.sourceLinks ?? []).filter((link) => link.url && link.url !== auctionUrl);
  const isNew = p.status === "jauns" || (p.statusUnset && hit.change === "new");
  return (
    <div data-iriss-hit-card="">
      <PhotoStrip photos={orderRoomHitGallery(hit).photos} platform={hit.platform} />
      <Grp>
        <Row tt={pricing.priceLabel} sb={[listingTaxLabel(pricing.tax), hit.bidCount != null ? `${hit.bidCount} solījumi` : ""].filter(Boolean).join(", ")} val={<b className={s.fact}>{pricing.bid == null ? "Nav" : formatIrissEurWhole(pricing.bid)}</b>} />
        {hit.priceBuyNow != null && hit.priceBuyNow !== pricing.bid ? <Row tt="Pirkt uzreiz" val={formatIrissEurWhole(hit.priceBuyNow)} /> : null}
        {hit.priceTotal != null && hit.priceTotal !== pricing.bid ? <Row tt="Kopā avotā" val={formatIrissEurWhole(hit.priceTotal)} /> : null}
        {cd.t || cd.end ? <Row tt="Beidzas" val={[cd.t, cd.end].filter((x) => x.trim()).join(", ")} /> : null}
        {total != null ? <Row tt="Kopējās izmaksas" sb={pricing.real ? `Izmaksas ${formatIrissEurWhole(pricing.real.extras)}, PVN ${formatIrissEurWhole(pricing.real.vat)}` : undefined} val={formatIrissEurWhole(total)} /> : null}
        {p.budget != null ? <Row tt="Klienta budžets" sb={fit?.label} dot={fit ? (fit.ok ? "ok" : "err") : undefined} val={formatIrissEurWhole(p.budget)} /> : null}
        {pricing.mb != null ? <Row tt="Maks. solījums" sb={pricing.room != null ? `${pricing.room >= 0 ? "Var solīt vēl" : "Virs maks."} ${formatIrissEurWhole(Math.abs(pricing.room))}` : undefined} val={formatIrissEurWhole(pricing.mb)} /> : null}
      </Grp>
      <Grp>
        <Row tt={specs.map((x) => x.value).filter((x) => x && x !== "-").join(", ") || "Dati nav norādīti"} sb={listingSubtitleParts({ bodyType: hit.bodyType }) || undefined} />
        <Row tt={formatIrissHitSourceLine(hit.platform, hit.countryCode)} sb={[city, stock ? `Nr. ${stock}` : "", listingDaysInAuctionLabel(hit.auctionStartAt || hit.firstSeenAt, p.nowMs)].filter(Boolean).join(", ")} />
        {duplicates.map((d) => (
          <Row key={d.key} dot="warn" tt="Dublikāts" sb={d.label} href={d.href} chv />
        ))}
      </Grp>
      <IrissOrderMatchBoundary>
        <Match rec={p.rec} hit={hit} fit={p.fit} isNew={isNew} />
      </IrissOrderMatchBoundary>
      <Gh>Statuss</Gh>
      <Grp>
        {IRISS_LISTING_HIT_STATUSES.map((x) => (
          <Row key={x} tt={IRISS_LISTING_HIT_STATUS_LV[x]} ck={p.status === x} onClick={() => p.onStatus(x)} data={`statuss-${x}`} />
        ))}
      </Grp>
      {history.length ? (
        <>
          <Gh>Cenu vēsture</Gh>
          <Grp>
            {history.map((h, i) => (
              <Row key={`${h.at}-${i}`} tt={h.stamp} val={`${formatIrissEurWhole(h.from)} - ${formatIrissEurWhole(h.to)}`} />
            ))}
          </Grp>
        </>
      ) : null}
      <Grp>
        <Row tt={p.fav ? "Noņemt no saglabātajiem" : "Saglabāt"} onClick={p.onToggleFav} />
        <Row tt={p.dismissed ? "Rādīt atkal" : "Neder"} onClick={() => p.onHidden(!p.dismissed)} />
        <Row tt="Atvērt meklētājā" chv href={p.searchHref} />
        {extraLinks.map((link) => (
          <Row key={link.url} tt={`Atvērt ${link.platform === "mobilede" ? "mobile.de" : link.platform === "autoscout24" ? "AutoScout24" : "portālā"}`} chv href={link.url} newTab />
        ))}
      </Grp>
      <AdminChangeHistoryButton
        kind="iriss-listing"
        recordId={listingHistoryRecordId(p.rec.id, hit.id)}
        endpoint="/api/admin/change-history"
        onRestored={(body) => {
          const status = body.record?.status;
          if (typeof status === "string" && isIrissListingHitStatus(status)) p.onStatusRestored(status);
        }}
      />
    </div>
  );
}

export function HitFooter({ hit, onPrepareOffer }: { hit: IrissOrderRoomHit; onPrepareOffer: () => void }): ReactNode {
  const url = irissHitAuctionUrl(hit);
  return (
    <>
      <Btn onClick={onPrepareOffer}>Sagatavot piedāvājumu</Btn>
      {url ? (
        <a className={cx("admin-nav-link", s.btn, s.sec, r.link)} href={url} target="_blank" rel="noopener">
          Atvērt izsolē
        </a>
      ) : null}
    </>
  );
}

const text = (v: unknown) => (typeof v === "string" ? v : "");
