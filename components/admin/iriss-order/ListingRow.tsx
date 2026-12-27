"use client";

/** Sludinājuma rinda pasūtījumā un kopējā lapā. Pieskāriens atver auto; pavelkot pa kreisi - «Neder», pa labi - «Saglabāt». */

import { EyeOff, RotateCcw, Star } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { IrissLazyImage } from "@/components/admin/IrissLazyImage";
import { Grp, Row, cx, iosStyles as s } from "@/components/admin/ios/ui";
import { listingDisplayImageUrl } from "@/lib/iriss-listing-image";
import { irissHiddenByFitLabel } from "@/lib/iriss-order-fit";
import { irissNextWindowLimit } from "@/lib/iriss-list-window";
import type { IrissListingRowView } from "@/lib/iriss-listing-row";
import r from "./listing.module.css";

const PAGE = 30;
const SWIPE = 72;

/** Izsoļu un sludinājumu vietnes bildes ielādē bez referer (Nils 31.10). */
export function listingReferrerPolicy(platform: string, url = ""): "no-referrer" | undefined {
  return platform === "openline" || platform === "mobilede" || platform === "autoscout24" || /images\.openlane\.eu|classistatic\.de/i.test(url) ? "no-referrer" : undefined;
}

export function ListingRow({
  id,
  view,
  platform,
  image,
  note,
  unread = false,
  fav,
  hidden,
  onOpen,
  onFav,
  onHide,
}: {
  id: string;
  view: IrissListingRowView;
  platform: string;
  image: string;
  /** Klients, «Piedāvāts», «Pazudis» u. tml. */
  note?: string;
  unread?: boolean;
  fav: boolean;
  hidden: boolean;
  onOpen: () => void;
  onFav: () => void;
  onHide: () => void;
}) {
  const swipe = useRef<{ x: number; dx: number } | null>(null);
  const moved = useRef(false);
  const [broken, setBroken] = useState(false);
  const extra = [view.change, note].filter(Boolean).join(" · ");
  return (
    <li
      className={cx(r.item, unread && r.unread, hidden && r.faded)}
      data-listing-row={id}
      onPointerDown={(e) => {
        moved.current = false;
        swipe.current = e.pointerType === "mouse" ? null : { x: e.clientX, dx: 0 };
      }}
      onPointerMove={(e) => {
        const w = swipe.current;
        if (!w) return;
        w.dx = Math.max(-120, Math.min(120, e.clientX - w.x));
        if (Math.abs(w.dx) > 12) moved.current = true;
        e.currentTarget.style.transform = Math.abs(w.dx) > 12 ? `translateX(${w.dx}px)` : "";
      }}
      onPointerUp={(e) => {
        const dx = swipe.current?.dx ?? 0;
        swipe.current = null;
        e.currentTarget.style.transform = "";
        if (dx < -SWIPE) onHide();
        if (dx > SWIPE) onFav();
      }}
      onPointerCancel={(e) => {
        swipe.current = null;
        e.currentTarget.style.transform = "";
      }}
    >
      <button
        type="button"
        className={r.open}
        aria-label={[view.title, unread ? "jauns" : "", view.facts, extra, view.price, view.time].filter(Boolean).join(", ")}
        onClick={() => {
          if (!moved.current) onOpen();
        }}
      >
        <span className={r.photo}>
          {image && !broken ? <IrissLazyImage src={listingDisplayImageUrl({ url: image, maxWidth: 200 })} alt="" sizes="72px" referrerPolicy={listingReferrerPolicy(platform, image)} onError={() => setBroken(true)} /> : null}
        </span>
        <span className={r.text}>
          <span className={r.title}>{view.title}</span>
          <span className={r.facts}>{view.facts}</span>
          {extra ? <span className={r.facts}>{extra}</span> : null}
        </span>
        <span className={r.end}>
          <b>{view.price}</b>
          {view.time ? <span>{view.time}</span> : null}
        </span>
      </button>
      <span className={r.quick}>
        <button type="button" aria-label={fav ? "Noņemt no saglabātajiem" : "Saglabāt"} title={fav ? "Noņemt no saglabātajiem" : "Saglabāt"} aria-pressed={fav} onClick={onFav}>
          <Star size={17} fill={fav ? "currentColor" : "none"} aria-hidden />
        </button>
        <button type="button" aria-label={hidden ? "Rādīt atkal" : "Neder"} title={hidden ? "Rādīt atkal" : "Neder"} onClick={onHide}>
          {hidden ? <RotateCcw size={17} aria-hidden /> : <EyeOff size={17} aria-hidden />}
        </button>
      </span>
    </li>
  );
}

/** Garš saraksts aug, ritinot (nav iekšēja ritinātāja un lappušu). */
export function ListingRows<T>({ items, getKey, render }: { items: readonly T[]; getKey: (item: T) => string; render: (item: T) => ReactNode }) {
  const [limit, setLimit] = useState(PAGE);
  const end = useRef<HTMLDivElement>(null);
  const sig = `${items.length}:${items[0] ? getKey(items[0]) : ""}`;
  useEffect(() => setLimit(PAGE), [sig]);
  const more = items.length > limit;
  useEffect(() => {
    if (!more || !end.current || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((seen) => seen.some((x) => x.isIntersecting) && setLimit((n) => irissNextWindowLimit(n, items.length, PAGE)), { rootMargin: "700px 0px" });
    io.observe(end.current);
    return () => io.disconnect();
  }, [more, items.length, limit]);
  if (items.length === 0) return null;
  return (
    <>
      <ul className={cx(s.grp, s.orders)}>{items.slice(0, limit).map(render)}</ul>
      {more ? <div ref={end} style={{ height: 1 }} aria-hidden /> : null}
    </>
  );
}

/** Saraksta beigās: auto ārpus kritēriju pielaides (atnāk fonā). Pieskāriens tos parāda vai paslēpj. */
export function OutsideRow({ count, state, open, onToggle, onRetry }: { count: number; state: "loading" | "error" | "done"; open: boolean; onToggle: () => void; onRetry?: () => void }) {
  return (
    <Grp>
      {count > 0 ? <Row tt={irissHiddenByFitLabel(count)} val={open ? "Paslēpt" : "Rādīt"} onClick={onToggle} data="arpus-kriterijiem" /> : null}
      {count === 0 && state === "loading" ? <Row tt="Ielādē auto ārpus kritērijiem" data="arpus-kriterijiem" /> : null}
      {state === "error" ? <Row dot="err" tt="Ārpus kritērijiem esošos auto neizdevās ielādēt" val="Vēlreiz" onClick={onRetry} data="arpus-kriterijiem-kluda" /> : null}
    </Grp>
  );
}

/** Foto josla lapas augšā; pieskāriens atver pilnu bildi. */
export function PhotoStrip({ photos, platform }: { photos: readonly string[]; platform: string }) {
  if (photos.length === 0) return null;
  return (
    <div className={r.strip} role="group" aria-label={`Foto: ${photos.length}`}>
      {photos.map((u, i) => (
        <a key={`${u}-${i}`} href={u} target="_blank" rel="noopener noreferrer" aria-label={`Foto ${i + 1}`}>
          <IrissLazyImage src={listingDisplayImageUrl({ url: u, maxWidth: 800 })} alt="" sizes="(min-width: 760px) 360px, 82vw" referrerPolicy={listingReferrerPolicy(platform, u)} />
        </a>
      ))}
    </div>
  );
}
