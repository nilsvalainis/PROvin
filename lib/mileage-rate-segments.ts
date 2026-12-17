/**
 * NOBRAUKUMA TEMPI pa periodiem (Nils 17.12.2026, Golf etalons).
 *
 * Problēma: modelis pats rēķināja km/gadā un, ja starp rādījumiem bija ilgs robs, rakstīja tikai «datu pārtraukums».
 * Nila etalonā robu aizpilda ar aprēķinu: «līdz 2014. g. 7 000 km (ap 3 500 km gadā); 2014-2026 vēl 36 143 km,
 * t. i. ap 3 000 km gadā - intensitāte līdzīga».
 *
 * Risinājums: deterministisks aprēķins no apstiprinātajiem rādījumiem (bez sludinājuma km, bez ievades kļūdām).
 * Posmi: pirmie ~2 gadi, katrs robs > 18 mēn. bez rādījumiem kā atsevišķs posms, valsts maiņa (ja zināma).
 * Temps noapaļots līdz 500 km gadā (≥ 10 000 - līdz 1 000). Modelis skaitļus nepārrēķina.
 *
 * Tīrs fails (bez servera importiem).
 */

export type MileageRateReading = { date: string; km: number; source?: string };

export type MileageRateSegment = {
  fromLabel: string;
  toLabel: string;
  fromKm: number;
  toKm: number;
  km: number;
  /** Gadi ar vienu zīmi aiz komata. */
  years: number;
  /** Noapaļots km gadā; null, ja posms īsāks par 3 mēn. */
  ratePerYear: number | null;
  /** Posmā nav starprādījumu > 18 mēn. (robs, ko aizpilda ar aprēķinu). */
  longGap: boolean;
  /** Pirmais posms no pirmās reģistrācijas. */
  fromFirstReg: boolean;
  /** Valsts posma vidū, ja zināma. */
  country: string;
  /** Salīdzinājums ar iepriekšējo posmu ar tempu. */
  vsPrevious: "līdzīgs" | "palielinājies" | "samazinājies" | null;
};

export type MileageRateSegmentsResult = {
  segments: MileageRateSegment[];
  /** Vidējais temps visam periodam (noapaļots). */
  overallRatePerYear: number | null;
  /** Pēc izslēgšanas rādījumi joprojām nav monotoni - tempi netiek rēķināti (kritums ir atsevišķs fakts). */
  hasDrop: boolean;
};

export const MILEAGE_RATE_GAP_MONTHS = 18;
export const MILEAGE_RATE_FIRST_YEARS_MONTHS = 24;
/** Robs no pirmās reģistrācijas (pirmā apskate parasti pēc 2-4 gadiem). */
export const MILEAGE_RATE_FIRST_REG_GAP_MONTHS = 48;
/** Robs (mēn.), no kura nākamais solis (valstu dokumenti) kļūst aktuāls. */
export const MILEAGE_RATE_NEXT_STEP_GAP_MONTHS = 36;
const MIN_RATE_MONTHS = 3;
const MONTH_MS = 30.4375 * 24 * 3600 * 1000;
const YEAR_MS = 12 * MONTH_MS;

/** dd.mm.yyyy, yyyy-mm-dd, mm.yyyy, yyyy -> UTC ms (0, ja nav). */
export function parseMileageRateDateMs(raw: string | null | undefined): number {
  const t = (raw ?? "").trim();
  if (!t) return 0;
  let m = t.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/\b(\d{1,2})[./]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[2]), Number(m[1]) - 1, 1);
  m = t.match(/\b((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[1]), 0, 1);
  return 0;
}

function monthLabel(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

/** Noapaļo tempu: < 10 000 - līdz 500, citādi līdz 1 000. */
export function roundRatePerYear(kmPerYear: number): number {
  if (!Number.isFinite(kmPerYear) || kmPerYear <= 0) return 0;
  const step = kmPerYear >= 10_000 ? 1000 : 500;
  return Math.max(step, Math.round(kmPerYear / step) * step);
}

export function compareRates(prev: number, next: number): "līdzīgs" | "palielinājies" | "samazinājies" {
  const ratio = next / prev;
  if (ratio > 1.5) return "palielinājies";
  if (ratio < 0.67) return "samazinājies";
  return "līdzīgs";
}

/** Tūkstošu atstarpe («36 143»). */
export function formatKmInt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function formatYears(y: number): string {
  return y.toFixed(1).replace(".", ",");
}

type Pt = { t: number; km: number; label: string; firstReg?: boolean };

export function buildMileageRateSegments(
  readings: readonly MileageRateReading[],
  opts: {
    firstRegDate?: string | null;
    /** Izslēdzamie rādījumi (ievades kļūdas, sludinājums): `${km}|${date}`. */
    excludeKeys?: ReadonlySet<string>;
    /** Sludinājuma avota pazīme (sludinājuma km nav apstiprināts rādījums). */
    isListingSource?: (source: string) => boolean;
    countryAt?: (t: number) => string;
  } = {},
): MileageRateSegmentsResult {
  const empty: MileageRateSegmentsResult = { segments: [], overallRatePerYear: null, hasDrop: false };
  const raw: Pt[] = [];
  for (const r of readings) {
    if (!(r.km > 0)) continue;
    if (opts.excludeKeys?.has(`${r.km}|${r.date.trim()}`)) continue;
    if (r.source && opts.isListingSource?.(r.source)) continue;
    const t = parseMileageRateDateMs(r.date);
    if (t <= 0) continue;
    raw.push({ t, km: r.km, label: monthLabel(t) });
  }
  raw.sort((a, b) => a.t - b.t || a.km - b.km);
  // Viens punkts uz datumu (lielākais km tajā dienā - vairāki avoti).
  const pts: Pt[] = [];
  for (const p of raw) {
    const last = pts[pts.length - 1];
    if (last && last.t === p.t) {
      last.km = Math.max(last.km, p.km);
      continue;
    }
    pts.push({ ...p });
  }
  for (let i = 1; i < pts.length; i++) {
    if (pts[i]!.km < pts[i - 1]!.km) return { ...empty, hasDrop: true };
  }

  const frMs = parseMileageRateDateMs(opts.firstRegDate);
  if (frMs > 0 && pts.length > 0 && frMs < pts[0]!.t - MONTH_MS) {
    pts.unshift({ t: frMs, km: 0, label: monthLabel(frMs), firstReg: true });
  } else if (frMs > 0 && pts.length > 0 && Math.abs(pts[0]!.t - frMs) <= MONTH_MS) {
    pts[0]!.firstReg = true;
  }
  if (pts.length < 2) return empty;

  // Enkuri: pirmais, pēdējais, robu abi gali, ~2 gadi pēc 1. reģistrācijas, valsts maiņa.
  const anchors = new Set<number>([0, pts.length - 1]);
  for (let i = 1; i < pts.length; i++) {
    if ((pts[i]!.t - pts[i - 1]!.t) / MONTH_MS > MILEAGE_RATE_GAP_MONTHS) {
      anchors.add(i - 1);
      anchors.add(i);
    }
  }
  if (pts[0]!.firstReg) {
    const limit = pts[0]!.t + MILEAGE_RATE_FIRST_YEARS_MONTHS * MONTH_MS;
    let idx = -1;
    for (let i = 1; i < pts.length; i++) if (pts[i]!.t <= limit + 3 * MONTH_MS) idx = i;
    if (idx > 0) anchors.add(idx);
  }
  if (opts.countryAt) {
    let prev = opts.countryAt(pts[0]!.t);
    for (let i = 1; i < pts.length; i++) {
      const c = opts.countryAt(pts[i]!.t);
      if (c && prev && c !== prev) {
        anchors.add(i - 1);
        anchors.add(i);
      }
      if (c) prev = c;
    }
  }
  let idxs = [...anchors].sort((a, b) => a - b);
  // Ļoti īsus posmus (< 3 mēn.) bez roba apvieno ar nākamo.
  idxs = idxs.filter((ix, k) => {
    if (k === 0 || k === idxs.length - 1) return true;
    const prev = idxs[k - 1]!;
    const gapBefore = (pts[ix]!.t - pts[prev]!.t) / MONTH_MS;
    const isGapEnd = ix - prev === 1 && gapBefore > MILEAGE_RATE_GAP_MONTHS;
    const next = idxs[k + 1]!;
    const isGapStart = next - ix === 1 && (pts[next]!.t - pts[ix]!.t) / MONTH_MS > MILEAGE_RATE_GAP_MONTHS;
    return gapBefore >= MIN_RATE_MONTHS || isGapEnd || isGapStart;
  });

  const segments: MileageRateSegment[] = [];
  for (let k = 1; k < idxs.length; k++) {
    const a = pts[idxs[k - 1]!]!;
    const b = pts[idxs[k]!]!;
    const months = (b.t - a.t) / MONTH_MS;
    if (months <= 0) continue;
    const km = b.km - a.km;
    const years = Math.round(((b.t - a.t) / YEAR_MS) * 10) / 10;
    const ratePerYear = months >= MIN_RATE_MONTHS ? roundRatePerYear(km / ((b.t - a.t) / YEAR_MS)) : null;
    // No pirmās reģistrācijas līdz pirmajam rādījumam ~2-4 gadi ir normāli (pirmā apskate), tas nav robs.
    const longGap =
      idxs[k]! - idxs[k - 1]! === 1 &&
      months > (a.firstReg ? MILEAGE_RATE_FIRST_REG_GAP_MONTHS : MILEAGE_RATE_GAP_MONTHS);
    segments.push({
      fromLabel: a.label,
      toLabel: b.label,
      fromKm: a.km,
      toKm: b.km,
      km,
      years,
      ratePerYear,
      longGap,
      fromFirstReg: a.firstReg === true,
      country: opts.countryAt?.((a.t + b.t) / 2) ?? "",
      vsPrevious: null,
    });
  }
  let prevRate: number | null = null;
  let prevRaw: number | null = null;
  for (const s of segments) {
    const rawRate = s.years > 0 ? s.km / s.years : null;
    if (s.ratePerYear != null && rawRate != null && prevRaw != null && prevRate != null) {
      s.vsPrevious = compareRates(prevRaw, rawRate);
    }
    if (s.ratePerYear != null && rawRate != null) {
      prevRate = s.ratePerYear;
      prevRaw = rawRate;
    }
  }
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  const totalMonths = (last.t - first.t) / MONTH_MS;
  const overallRatePerYear =
    totalMonths >= MIN_RATE_MONTHS ? roundRatePerYear((last.km - first.km) / ((last.t - first.t) / YEAR_MS)) : null;
  return { segments, overallRatePerYear, hasDrop: false };
}

/** Garākais robs mēnešos (posms bez starprādījumiem). */
export function longestMileageGapMonths(result: MileageRateSegmentsResult): number {
  let max = 0;
  for (const s of result.segments) if (s.longGap) max = Math.max(max, s.years * 12);
  return max;
}

export const MILEAGE_RATE_BLOCK_HEADER = "NOBRAUKUMA TEMPI";

/** Faktu lapas / kopsavilkuma bloks. Tukšs, ja nav ko rādīt. */
export function formatMileageRateBlock(result: MileageRateSegmentsResult): string {
  if (result.hasDrop) {
    return `${MILEAGE_RATE_BLOCK_HEADER}: netiek rēķināti (apstiprināto rādījumu secība nav augoša); robu ar tempu NEAIZPILDI.`;
  }
  if (result.segments.length === 0) return "";
  const lines = [
    `${MILEAGE_RATE_BLOCK_HEADER} (aprēķināti kodā no apstiprinātajiem rādījumiem; skaitļus NEPĀRRĒĶINI, raksti „ap N km gadā”; „par N km vairāk” tikai kopā ar km gadā):`,
  ];
  for (const s of result.segments) {
    const span = `${s.fromLabel}-${s.toLabel}${s.country ? ` (${s.country})` : ""}`;
    const from = s.fromFirstReg && s.fromKm === 0 ? "no 1. reģistrācijas" : `${formatKmInt(s.fromKm)} km`;
    const rate = s.ratePerYear != null ? `, ap ${formatKmInt(s.ratePerYear)} km gadā` : "";
    const gap = s.longGap ? " - ilgs posms bez rādījumiem: robu aizpildi ar šo aprēķinu, NE tikai „datu pārtraukums”" : "";
    lines.push(`- ${span}: ${from} -> ${formatKmInt(s.toKm)} km = ${formatKmInt(s.km)} km ${formatYears(s.years)} gados${rate}${gap}`);
  }
  const cmp = result.segments.filter((s) => s.vsPrevious != null);
  if (cmp.length > 0) {
    lines.push(
      `- Salīdzinājums: ${cmp.map((s) => `${s.fromLabel}-${s.toLabel} temps ${s.vsPrevious} pret iepriekšējo posmu`).join("; ")}`,
    );
  }
  if (result.overallRatePerYear != null && result.segments.length > 1) {
    lines.push(`- Vidēji visā periodā: ap ${formatKmInt(result.overallRatePerYear)} km gadā`);
  }
  lines.push("- Vienmērīgums: kritumu starp apstiprinātajiem rādījumiem nav");
  return lines.join("\n");
}
