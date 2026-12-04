import {
  QUICK_EVAL_MILEAGE_KIND_LABEL,
  type QuickEvalCountrySegment,
  type QuickEvalLtabEvent,
  type QuickEvalMileageDrop,
  type QuickEvalMileageKind,
  type QuickEvalMileagePoint,
} from "@/lib/quick-eval-summary";

/**
 * Nobraukuma grafiks ātrā vērtējuma kopsavilkumā: visi rādījumi (marķiera forma = avota tips),
 * valstu periodi gaiši pelēkā fonā ar robežām un kodu, kritums sarkanā joslā ar žetonu,
 * LTAB negadījumi kā plāna sarkana līnija ar žetonu «LTAB». Sarkans tikai fons / zīme, ne teksts.
 */

const W = 600;
const H = 200;
const PAD = { l: 48, r: 12, t: 30, b: 28 };
const INK = "#1d1d1f";
const MUTED = "#6e6e73";
const LINE = "#e5e5ea";
const ACC = "#2563eb";
const RED = "#d92d20";
const RED_SOFT = "#fde4e1";
const COUNTRY_FILLS = ["#f7f7f9", "#efeff3"] as const;

export function QuickEvalMileageMarker({ kind, x, y, size = 5 }: { kind: QuickEvalMileageKind; x: number; y: number; size?: number }) {
  const r = size;
  if (kind === "service") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} rx={1.5} fill="#fff" stroke={INK} strokeWidth={1.6} />;
  if (kind === "auction")
    return <polygon points={`${x},${y - r - 1} ${x + r + 1},${y + r} ${x - r - 1},${y + r}`} fill="#fff" stroke={INK} strokeWidth={1.6} />;
  if (kind === "listing")
    return <polygon points={`${x},${y - r - 1} ${x + r + 1},${y} ${x},${y + r + 1} ${x - r - 1},${y}`} fill={ACC} stroke="#fff" strokeWidth={1.2} />;
  if (kind === "other") return <circle cx={x} cy={y} r={r - 1} fill="#fff" stroke={MUTED} strokeWidth={1.4} />;
  return <circle cx={x} cy={y} r={r} fill={INK} stroke="#fff" strokeWidth={1.2} />;
}

function kmTick(n: number): string {
  return n >= 1000 ? `${Math.round(n / 1000)} tk` : String(n);
}

function kmLv(n: number): string {
  return `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} km`;
}

/** Laika diapazons, kopīgs grafikam un laikposma joslai zem tā. */
export function quickEvalChartRange(
  points: readonly QuickEvalMileagePoint[],
  ltab: readonly QuickEvalLtabEvent[],
  countries: readonly QuickEvalCountrySegment[],
): { tMin: number; tMax: number } | null {
  const ts = [
    ...points.map((p) => p.t),
    ...ltab.flatMap((e) => (typeof e.t === "number" ? [e.t] : [])),
    ...countries.flatMap((c) => [c.startMs, c.endMs]),
  ];
  if (!ts.length) return null;
  let tMin = Math.min(...ts);
  let tMax = Math.max(...ts);
  const pad = 1000 * 60 * 60 * 24 * 120;
  if (tMax - tMin < pad * 1.5) {
    tMin -= pad;
    tMax += pad;
  }
  return { tMin, tMax };
}

export function AdminQuickEvalMileageChart({
  points,
  drops,
  ltab,
  countries = [],
}: {
  points: readonly QuickEvalMileagePoint[];
  drops: readonly QuickEvalMileageDrop[];
  ltab: readonly QuickEvalLtabEvent[];
  countries?: readonly QuickEvalCountrySegment[];
}) {
  const ltabDated = ltab.filter((e): e is QuickEvalLtabEvent & { t: number } => typeof e.t === "number");
  const range = quickEvalChartRange(points, ltab, countries);
  if (points.length === 0 || !range) {
    return (
      <div className="flex h-[110px] items-center justify-center rounded-[10px] bg-[#f5f5f7] text-[13px] text-[var(--color-provin-muted)]">
        Nobraukuma rādījumu nav
      </div>
    );
  }
  const { tMin, tMax } = range;
  const kmMaxRaw = Math.max(...points.map((p) => p.km));
  const step = kmMaxRaw > 200_000 ? 100_000 : kmMaxRaw > 80_000 ? 50_000 : 20_000;
  const kmMax = Math.max(step, Math.ceil((kmMaxRaw * 1.05) / step) * step);
  const x = (t: number) => PAD.l + ((t - tMin) / (tMax - tMin)) * (W - PAD.l - PAD.r);
  const y = (km: number) => H - PAD.b - (km / kmMax) * (H - PAD.t - PAD.b);
  const yTicks: number[] = [];
  for (let v = 0; v <= kmMax; v += step) yTicks.push(v);
  const y0 = new Date(tMin).getUTCFullYear();
  const y1 = new Date(tMax).getUTCFullYear();
  const yearStep = Math.max(1, Math.ceil((y1 - y0 + 1) / 7));
  const years: number[] = [];
  for (let yr = y0 + 1; yr <= y1; yr += yearStep) years.push(yr);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.km).toFixed(1)}`).join(" ");
  const plotL = PAD.l;
  const plotR = W - PAD.r;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto max-h-[190px] w-full" role="img" aria-label="Nobraukuma grafiks">
      {countries.map((c, i) => {
        const next = countries[i + 1];
        const a = i === 0 ? plotL : Math.max(plotL, x(c.startMs));
        const b = next ? Math.min(plotR, x(next.startMs)) : plotR;
        if (b - a < 1) return null;
        return (
          <g key={`c${i}`} data-testid="country-band">
            <rect x={a} y={PAD.t} width={b - a} height={H - PAD.t - PAD.b} fill={COUNTRY_FILLS[i % 2]} />
            {i > 0 ? <line x1={a} x2={a} y1={PAD.t - 12} y2={H - PAD.b} stroke="#c7c7cc" strokeWidth={1} /> : null}
            <text x={a + 4} y={PAD.t - 6} fontSize={12} fontWeight={600} fill={MUTED}>
              {c.code}
            </text>
          </g>
        );
      })}
      {yTicks.map((v) => (
        <g key={`y${v}`}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={LINE} strokeWidth={1} />
          <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize={12} fill={MUTED}>
            {kmTick(v)}
          </text>
        </g>
      ))}
      {years.map((yr) => {
        const t = Date.UTC(yr, 0, 1);
        if (t < tMin || t > tMax) return null;
        return (
          <text key={`x${yr}`} x={x(t)} y={H - 8} textAnchor="middle" fontSize={12} fill={MUTED}>
            {yr}
          </text>
        );
      })}
      {drops.map((d, i) => (
        <rect
          key={`band${i}`}
          data-testid="mileage-drop-band"
          x={x(d.from.t)}
          y={PAD.t}
          width={Math.max(4, x(d.to.t) - x(d.from.t))}
          height={H - PAD.t - PAD.b}
          fill={RED_SOFT}
        />
      ))}
      <path d={path} fill="none" stroke={ACC} strokeWidth={1.8} strokeLinejoin="round" />
      {drops.map((d, i) => (
        <line key={`dl${i}`} x1={x(d.from.t)} y1={y(d.from.km)} x2={x(d.to.t)} y2={y(d.to.km)} stroke={RED} strokeWidth={2.4} />
      ))}
      {points.map((p, i) => (
        <g key={`p${i}`}>
          <title>{`${p.date} · ${kmLv(p.km)} · ${QUICK_EVAL_MILEAGE_KIND_LABEL[p.kind]} (${p.source})`}</title>
          <QuickEvalMileageMarker kind={p.kind} x={x(p.t)} y={y(p.km)} />
        </g>
      ))}
      {points.length === 1 ? (
        // Viens rādījums: nav līnijas un krituma loģikas, tikai punkts ar vērtību un datumu.
        <text
          data-testid="mileage-single-label"
          x={Math.max(PAD.l + 75, Math.min(x(points[0]!.t), W - PAD.r - 75))}
          y={Math.max(PAD.t + 14, y(points[0]!.km) - 14)}
          textAnchor="middle"
          fontSize={13}
          fontWeight={600}
          fill="#1d1d1f"
        >
          {`${kmLv(points[0]!.km)} · ${points[0]!.date}`}
        </text>
      ) : null}
      {ltabDated.map((e, i) => {
        // LTAB (Nils 04.12, variants B): plāna sarkana vertikāla līnija ar mazu žetonu «LTAB» augšā.
        const cx = x(e.t);
        const top = PAD.t - 2;
        return (
          <g key={`l${i}`} data-testid="ltab-marker">
            <title>{`LTAB ${e.date} · ${e.label}`}</title>
            <line x1={cx} x2={cx} y1={top + 12} y2={H - PAD.b} stroke={RED} strokeWidth={1} />
            <rect x={cx - 17} y={top} width={34} height={14} rx={7} fill={RED} />
            <text x={cx} y={top + 10.5} textAnchor="middle" fontSize={10} fontWeight={600} fill="#fff">
              LTAB
            </text>
          </g>
        );
      })}
      {drops.map((d, i) => {
        // Žetons «-52 600 km» virs krituma (balts teksts uz sarkana fona - žetons, ne teksta krāsa).
        const label = `-${kmLv(d.km)}`;
        const w = label.length * 6.6 + 14;
        const cx = Math.min(plotR - w / 2, Math.max(plotL + w / 2, (x(d.from.t) + x(d.to.t)) / 2));
        // Ja augšā tuvumā ir LTAB žetons - krituma žetonu liek zem krituma punkta (nepārklājas).
        const nearLtab = ltabDated.some((e) => Math.abs(x(e.t) - cx) < w / 2 + 20);
        const top = nearLtab ? Math.min(H - PAD.b - 22, y(d.to.km) + 10) : Math.max(PAD.t + 16, y(d.from.km) - 26);
        return (
          <g key={`db${i}`} data-testid="mileage-drop-badge">
            <rect x={cx - w / 2} y={top} width={w} height={18} rx={9} fill={RED} />
            <text x={cx} y={top + 13} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#fff">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Neliela laikposma josla zem grafika: valstu segmenti ar gadiem (tie paši toņi kā pasūtījuma laika joslā). */
const SEGMENT_SHADES = ["#1d1d1f", "#48484a", "#6e6e73", "#8e8e93", "#aeaeb2"] as const;

export function AdminQuickEvalCountryStrip({
  countries,
  tMin,
  tMax,
}: {
  countries: readonly QuickEvalCountrySegment[];
  tMin: number;
  tMax: number;
}) {
  if (!countries.length || tMax <= tMin) return null;
  const span = tMax - tMin;
  return (
    <div className="mt-1.5 flex gap-[3px] pl-[8%] pr-[2%]" aria-label="Valstu laikposmi" data-testid="country-strip">
      {countries.map((c, i) => {
        const next = countries[i + 1];
        const end = next ? next.startMs : tMax;
        const start = i === 0 ? tMin : c.startMs;
        const grow = Math.max(0.02, (end - start) / span);
        return (
          <div key={`${c.code}-${c.startMs}`} className="flex min-w-[44px] flex-col gap-0.5" style={{ flexGrow: grow, flexBasis: 0 }} title={`${c.country}: ${c.yearLabel}`}>
            <span className="block h-1 rounded-[3px]" style={{ background: SEGMENT_SHADES[Math.min(i, SEGMENT_SHADES.length - 1)] }} aria-hidden />
            <span className="truncate text-[11px] leading-tight text-[var(--color-provin-muted)]">
              <b className="font-semibold text-[var(--color-apple-text)]">{c.code}</b> {c.yearLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}
