import {
  QUICK_EVAL_MILEAGE_KIND_LABEL,
  type QuickEvalLtabEvent,
  type QuickEvalMileageDrop,
  type QuickEvalMileageKind,
  type QuickEvalMileagePoint,
} from "@/lib/quick-eval-summary";

/**
 * Nobraukuma grafiks ātrā vērtējuma kopsavilkumā: visi rādījumi (marķiera forma = avota tips),
 * kritums sarkanā joslā, LTAB negadījumi kā sarkani rombi uz laika ass. Sarkans tikai fons / zīme, ne teksts.
 */

const W = 600;
const H = 190;
const PAD = { l: 48, r: 12, t: 12, b: 28 };
const INK = "#1d1d1f";
const MUTED = "#6e6e73";
const LINE = "#e5e5ea";
const ACC = "#2563eb";
const RED = "#d92d20";
const RED_SOFT = "#fde4e1";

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
  return n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
}

export function AdminQuickEvalMileageChart({
  points,
  drops,
  ltab,
}: {
  points: readonly QuickEvalMileagePoint[];
  drops: readonly QuickEvalMileageDrop[];
  ltab: readonly QuickEvalLtabEvent[];
}) {
  const ltabDated = ltab.filter((e): e is QuickEvalLtabEvent & { t: number } => typeof e.t === "number");
  if (points.length === 0) {
    return (
      <div className="flex h-[110px] items-center justify-center rounded-[10px] bg-[#f5f5f7] text-[13px] text-[var(--color-provin-muted)]">
        Nobraukuma rādījumu nav
      </div>
    );
  }
  const ts = [...points.map((p) => p.t), ...ltabDated.map((e) => e.t)];
  let tMin = Math.min(...ts);
  let tMax = Math.max(...ts);
  if (tMax - tMin < 1000 * 60 * 60 * 24 * 180) {
    tMin -= 1000 * 60 * 60 * 24 * 120;
    tMax += 1000 * 60 * 60 * 24 * 120;
  }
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

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto max-h-[180px] w-full" role="img" aria-label="Nobraukuma grafiks">
      {yTicks.map((v) => (
        <g key={`y${v}`}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke={LINE} strokeWidth={1} />
          <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize={13} fill={MUTED}>
            {kmTick(v)}
          </text>
        </g>
      ))}
      {years.map((yr) => {
        const t = Date.UTC(yr, 0, 1);
        if (t < tMin || t > tMax) return null;
        return (
          <text key={`x${yr}`} x={x(t)} y={H - 8} textAnchor="middle" fontSize={13} fill={MUTED}>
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
          <title>{`${p.date} · ${p.km.toLocaleString("lv-LV")} km · ${QUICK_EVAL_MILEAGE_KIND_LABEL[p.kind]} (${p.source})`}</title>
          <QuickEvalMileageMarker kind={p.kind} x={x(p.t)} y={y(p.km)} />
        </g>
      ))}
      {ltabDated.map((e, i) => {
        const cx = x(e.t);
        const cy = H - PAD.b;
        return (
          <g key={`l${i}`} data-testid="ltab-marker">
            <title>{`LTAB ${e.date} · ${e.label}`}</title>
            <line x1={cx} x2={cx} y1={PAD.t} y2={cy} stroke={RED} strokeWidth={1} strokeDasharray="3 3" />
            <rect x={cx - 5} y={cy - 5} width={10} height={10} fill={RED} transform={`rotate(45 ${cx} ${cy})`} />
          </g>
        );
      })}
    </svg>
  );
}
