"use client";

import type { CSSProperties, ReactNode } from "react";
import { cx } from "@/components/admin/ios/ui";
import type { CardTone } from "@/lib/quick-eval-cards";
import { layoutCompactCards, mileageTableRows, type CardArea, type CardLayout, type CompactCard } from "@/lib/quick-eval-compact";
import type { QuickEvalMileageDrop, QuickEvalMileagePoint } from "@/lib/quick-eval-summary";
import v from "./quick-eval-v5.module.css";

/** Ātrā vērtējuma avotu kartītes un nobraukuma tabula (makets v5, 01.01.2027). */

export const KIND = { inspection: "Apskate", service: "Serviss", auction: "Izsole", listing: "Sludinājums", other: "Rādījums" } as const;
export const kmNum = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export function lvDay(p: QuickEvalMileagePoint): string {
  const d = new Date(p.t);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}
const yearOf = (p: QuickEvalMileagePoint) => new Date(p.t).getUTCFullYear();
const TONE: Record<CardTone, string | undefined> = { ok: v.ok, warn: v.warn, bad: v.red, none: undefined, pending: undefined };

function Head({ tone, title, right }: { tone?: CardTone; title: string; right?: ReactNode }) {
  return (
    <span className={v.h}>
      {tone ? <i className={TONE[tone]} data-tone={tone} aria-hidden /> : null}
      <b>{title}</b>
      {right ? <span>{right}</span> : null}
    </span>
  );
}

const area = (a: CardArea) => `${a.row} / ${a.col} / span ${a.rows} / span ${a.cols}`;
/** Vieta režģī datorā un telefonā; kuru lieto, izvēlas CSS. */
const place = (l: CardLayout[string] | undefined) => (l ? ({ "--desk": area(l.desk), "--phone": area(l.phone) } as CSSProperties) : undefined);

/** Visas kartītes; nobraukums (`mileage`) stāv uzreiz aiz CSDD. Kartīte atver avota pilno lapu. */
export function QuickEvalCards({ cards, mileage, onOpen }: { cards: readonly CompactCard[]; mileage: ReactNode; onOpen: (key: string) => void }) {
  const at = layoutCompactCards(cards);
  return (
    <section className={v.cards} aria-label="Avotu kopsavilkums">
      {cards.map((c, i) => [
        <button key={c.key} type="button" className={cx(v.c, c.kind === "auction" && v.auction)} style={place(at[c.key])} data-qe-card={c.key} onClick={() => onOpen(c.key)}>
          <Head tone={c.tone} title={c.title} right={c.right} />
          <span className={v.body}>
            {c.photos?.length ? (
              <span className={v.ph}>
                {c.photos.map((u) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={u} src={u} alt="" loading="lazy" />
                ))}
                {c.photosMore ? <span>+{c.photosMore}</span> : null}
              </span>
            ) : null}
            <span>
              {c.lines.map((l, n) => (
                <span key={n} className={cx(v.kv, l.bad && v.bad, l.plain && v.plain)}>
                  {l.k ? <span>{l.k}</span> : null}
                  <span className={l.strong ? v.strong : undefined}>
                    {l.v}
                    {l.tail ? <span className={v.tail}> · {l.tail}</span> : null}
                  </span>
                </span>
              ))}
            </span>
          </span>
        </button>,
        i === 0 ? <div key="km" className={v.slot} style={place(at.nobraukums)}>{mileage}</div> : null,
      ])}
    </section>
  );
}

export function QuickEvalMileageCard({ points, drops, loading, onOpen }: { points: readonly QuickEvalMileagePoint[]; drops: readonly QuickEvalMileageDrop[]; loading: boolean; onOpen: () => void }) {
  const last = points[points.length - 1];
  const worst = Math.max(0, ...drops.map((d) => d.km));
  const years = last ? [...new Set([yearOf(points[0]!), yearOf(last)])].join("-") : "";
  return (
    <button type="button" className={v.c} data-ios-row="nobraukums" disabled={!last} aria-label={last ? `Nobraukums ${kmNum(last.km)} km, visi rādījumi: ${points.length}` : undefined} onClick={onOpen}>
      <Head tone={worst ? "bad" : last ? "ok" : "none"} title="Nobraukums" right={years} />
      {last ? (
        <span className={v.kmIn}>
          <span>
            <span className={v.big}>{kmNum(last.km)} km</span>
            <span className={v.kv}>{worst ? <span className={cx(v.bad, v.badge)}>kritums -{kmNum(worst)} km</span> : <span>{`${KIND[last.kind]}, ${lvDay(last)}`}</span>}</span>
          </span>
          {points.length > 1 ? <Mini points={points} drops={drops} /> : null}
        </span>
      ) : (
        <span className={v.kv}>
          <span>{loading ? "Ielasa…" : "Rādījumu nav"}</span>
        </span>
      )}
    </button>
  );
}

function Mini({ points, drops }: { points: readonly QuickEvalMileagePoint[]; drops: readonly QuickEvalMileageDrop[] }) {
  const W = 170;
  const H = 48;
  const t0 = points[0]!.t;
  const span = Math.max(1, points[points.length - 1]!.t - t0);
  const max = Math.max(...points.map((p) => p.km));
  const xy = points.map((p) => [4 + ((p.t - t0) / span) * (W - 8), H - 3 - (p.km / max) * (H - 7)] as const);
  const bad = (i: number) => drops.some((d) => d.to.t === points[i]!.t && d.to.km === points[i]!.km);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      {xy.slice(1).map((p, i) => (
        <line key={i} x1={xy[i]![0]} y1={xy[i]![1]} x2={p[0]} y2={p[1]} className={bad(i + 1) ? v.lineBad : v.line} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

const TABLE_MAX = 10;

/** Atšķirīgie rādījumi, jaunākie augšā; kritums - gaiši sarkana rinda ar starpību. */
export function QuickEvalMileageTable({ points, drops, onAll }: { points: readonly QuickEvalMileagePoint[]; drops: readonly QuickEvalMileageDrop[]; onAll: () => void }) {
  const rows = mileageTableRows(points, drops, TABLE_MAX);
  return (
    <>
      <table className={v.tb} aria-label="Nobraukuma rādījumi">
        <tbody>
          {rows.map(({ point: p, drop }, i) => (
            <tr key={i} className={drop ? v.d : undefined} data-qe-drop={drop ? "" : undefined}>
              <td>{lvDay(p)}</td>
              <td>{p.country ? <span className={v.cc}>{p.country}</span> : null}</td>
              <td title={p.source}>{drop ? <b>-{kmNum(drop)}</b> : KIND[p.kind]}</td>
              <td>{kmNum(p.km)} km</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length < points.length ? (
        <button type="button" className={v.all} onClick={onAll}>
          Visi rādījumi ({points.length})
        </button>
      ) : null}
    </>
  );
}

/** Kartīte zem atbildes: nosaukums un rindas; visa kartīte atver pilno lapu. */
export function QuickEvalLowCard({ id, title, right, rows, text, onOpen }: { id: string; title: string; right?: string; rows: ReadonlyArray<{ k: string; v: string; bad?: boolean }>; /** Vērtības ir teikumi: līdzina pa kreisi un kartīte ir platāka. */ text?: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={cx(v.c, v.lowCard, text && v.text)} data-qe-card={id} onClick={onOpen}>
      <Head title={title} right={right} />
      {rows.map((r, i) => (
        <span key={i} className={v.row}>
          <span>{r.k}</span>
          <span className={r.bad ? cx(v.bad, v.badge) : undefined}>{r.v}</span>
        </span>
      ))}
    </button>
  );
}
