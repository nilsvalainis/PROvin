"use client";

import { useEffect, useRef, useState } from "react";
import type { QuickEvalCountrySegment, QuickEvalLtabEvent, QuickEvalMileageDrop, QuickEvalMileagePoint } from "@/lib/quick-eval-summary";
import q from "./quick-eval.module.css";

/**
 * Nobraukuma grafiks ātrajā vērtējumā: valstu periodi fonā, kritums sarkanā posmā ar abiem rādījumiem,
 * negadījumi kā raustīta līnija. Krāsa ir tikai zīmēm, teksts vienmēr parastā krāsā.
 */

const TOP = 24;
const BOTTOM = 16;
const SIDE = 5;

const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const yearOf = (t: number) => new Date(t).getUTCFullYear();

export function AdminQuickEvalMileageChart({
  points,
  drops,
  ltab,
  countries = [],
  width: fixedWidth,
}: {
  points: readonly QuickEvalMileagePoint[];
  drops: readonly QuickEvalMileageDrop[];
  ltab: readonly QuickEvalLtabEvent[];
  countries?: readonly QuickEvalCountrySegment[];
  /** Testiem; lapā platumu izmēra. */
  width?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: fixedWidth ?? 326, h: 96 });
  useEffect(() => {
    const el = box.current;
    if (!el || fixedWidth) return;
    const measure = () => setSize({ w: Math.max(200, Math.round(el.clientWidth)), h: window.innerWidth >= 1024 ? 150 : 96 });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fixedWidth]);

  if (!points.length) return null;
  const { w: W, h: H } = size;
  const events = ltab.filter((e): e is QuickEvalLtabEvent & { t: number } => typeof e.t === "number");
  const times = [...points.map((p) => p.t), ...events.map((e) => e.t)];
  let t0 = Math.min(...times);
  let t1 = Math.max(...times);
  if (t1 === t0) {
    const pad = 180 * 24 * 3600_000;
    t0 -= pad;
    t1 += pad;
  }
  const max = Math.max(...points.map((p) => p.km));
  const min = Math.min(...points.map((p) => p.km)) * 0.6;
  const x = (t: number) => SIDE + ((Math.min(t1, Math.max(t0, t)) - t0) / (t1 - t0)) * (W - SIDE * 2);
  const y = (km: number) => H - BOTTOM - ((km - min) / Math.max(1, max - min)) * (H - TOP - BOTTOM);
  const bad = new Set(drops.flatMap((d) => [d.from, d.to]));
  const breaks = new Set(drops.map((d) => d.to));

  // Josla sākas tur, kur beidzas iepriekšējā; ārpus rādījumu laika esošos periodus nezīmē.
  const visible = countries.filter((c, i) => (countries[i + 1]?.startMs ?? Infinity) > t0 && (i === 0 || c.startMs < t1));
  const bands = (visible.length ? visible : [null]).map((c, i) => {
    const next = visible[i + 1];
    const a = i === 0 || !c ? 0 : x(c.startMs);
    const b = next ? x(next.startMs) - 2 : W;
    return { a, b, label: c ? `${c.code} ${yearOf(Math.max(t0, i === 0 ? t0 : c.startMs))}` : String(yearOf(t0)) };
  });
  const lastStart = bands[bands.length - 1]!.a;

  return (
    <div ref={box}>
      <svg className={q.chart} viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label="Nobraukuma grafiks">
        {bands.map((b, i) => (
          <g key={i} data-testid="country-band">
            <rect x={b.a} y={TOP - 8} width={Math.max(0, b.b - b.a)} height={H - BOTTOM - TOP + 8} rx="4" className={q.band} />
            {b.b - b.a > b.label.length * 7 + 4 ? (
              <text x={b.a} y={H - 1} className={q.mu}>
                {b.label}
              </text>
            ) : null}
          </g>
        ))}
        {W - lastStart > 100 && yearOf(t1) !== yearOf(t0) ? (
          <text x={W} y={H - 1} textAnchor="end" className={q.mu}>
            {yearOf(t1)}
          </text>
        ) : null}
        {events.map((e, i) => {
          const cx = x(e.t);
          const prev = events[i - 1];
          return (
            <g key={`${e.date}-${i}`} data-testid="ltab-marker">
              <title>{`${e.date} · ${e.label}`}</title>
              <path d={`M${cx} ${TOP - 8}V${H - BOTTOM}`} className={q.event} />
              {!prev || cx - x(prev.t) > 74 ? (
                <text x={Math.min(W - 34, Math.max(34, cx))} y={TOP - 13} textAnchor="middle">
                  Negadījums
                </text>
              ) : null}
            </g>
          );
        })}
        <path d={points.map((p, i) => `${i && !breaks.has(p) ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.km).toFixed(1)}`).join("")} className={q.line} />
        {drops.map((d, i) => {
          const fx = x(d.from.t);
          const tx = x(d.to.t);
          return (
            <g key={i} data-testid="mileage-drop">
              <path d={`M${fx} ${y(d.from.km)}L${tx} ${y(d.to.km)}`} className={q.drop} />
              {i === 0 ? (
                <>
                  <text x={fx > 60 ? fx - 7 : fx + 7} y={y(d.from.km) - 3} textAnchor={fx > 60 ? "end" : "start"}>
                    {num(d.from.km)}
                  </text>
                  <text x={tx < W - 60 ? tx + 7 : tx - 7} y={Math.min(H - BOTTOM - 2, y(d.to.km) + 13)} textAnchor={tx < W - 60 ? "start" : "end"}>
                    {num(d.to.km)}
                  </text>
                </>
              ) : null}
            </g>
          );
        })}
        {points.map((p, i) => (
          <circle key={i} cx={x(p.t).toFixed(1)} cy={y(p.km).toFixed(1)} r={bad.has(p) ? 3.5 : 2.8} className={bad.has(p) ? q.dotBad : q.dot}>
            <title>{`${p.date} · ${num(p.km)} km · ${p.source}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
