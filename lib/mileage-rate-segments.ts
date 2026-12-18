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
  /** 17.12: kritums pie valsts maiņas - tempi katrā valstī atsevišķi (pats kritums ir atsevišķs fakts). */
  crossCountryDrops?: MileageCrossCountryDrop[];
  /** 17.12: temps katrā valstī (B2B kopsavilkumam, ja modelis tempus izlaiž). */
  countryRates?: MileageCountryRate[];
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

/** Kritums pie valsts maiņas (ievešana): tempi tiek rēķināti katrā valstī atsevišķi, kritums ir atsevišķs fakts. */
export type MileageCrossCountryDrop = {
  fromLabel: string;
  toLabel: string;
  fromKm: number;
  toKm: number;
  fromCountry: string;
  toCountry: string;
};

/** Temps visā valsts periodā (pirmais -> pēdējais apstiprinātais rādījums tajā valstī). */
export type MileageCountryRate = {
  country: string;
  fromLabel: string;
  toLabel: string;
  fromKm: number;
  toKm: number;
  years: number;
  ratePerYear: number | null;
};

/**
 * 17.12 (BMW reālais tests): sīka nesakritība starp tuviem dīlera ierakstiem (≤ 3 000 km, piem. 113 960 -> 111 011
 * pēc 2 nedēļām) ir ievades troksnis, nevis kritums - šo rādījumu tempos neņem. Lielāks kritums tajā pašā valstī -
 * tempi netiek rēķināti (kā līdz šim).
 */
export const MILEAGE_RATE_NOISE_DROP_KM = 3000;

function segmentsForRun(run: Pt[], opts: { countryAt?: (t: number) => string }): MileageRateSegment[] {
  const pts = run;
  if (pts.length < 2) return [];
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
  return segments;
}

function countryRatesForRuns(runs: Pt[][], countryAt?: (t: number) => string): MileageCountryRate[] {
  if (!countryAt) return [];
  const out: MileageCountryRate[] = [];
  for (const run of runs) {
    let cur: { country: string; a: Pt; b: Pt } | null = null;
    const flush = () => {
      if (!cur || cur.b.t <= cur.a.t) return;
      const yrs = (cur.b.t - cur.a.t) / YEAR_MS;
      out.push({
        country: cur.country,
        fromLabel: cur.a.label,
        toLabel: cur.b.label,
        fromKm: cur.a.km,
        toKm: cur.b.km,
        years: Math.round(yrs * 10) / 10,
        ratePerYear: yrs * 12 >= MIN_RATE_MONTHS ? roundRatePerYear((cur.b.km - cur.a.km) / yrs) : null,
      });
    };
    for (const p of run) {
      const c = countryAt(p.t);
      if (!c) {
        if (cur) cur.b = p;
        continue;
      }
      if (cur && cur.country === c) {
        cur.b = p;
        continue;
      }
      flush();
      cur = { country: c, a: p, b: p };
    }
    flush();
  }
  return out;
}

export function buildMileageRateSegments(
  readings: readonly MileageRateReading[],
  opts: {
    firstRegDate?: string | null;
    /** Izslēdzamie rādījumi (ievades kļūdas, sludinājums): `${km}|${date}`. */
    excludeKeys?: ReadonlySet<string>;
    /** Sludinājuma avota pazīme (sludinājuma km nav apstiprināts rādījums). */
    isListingSource?: (source: string) => boolean;
    countryAt?: (t: number) => string;
    /**
     * 17.12: kritums, ko faktu lapa jau atzinusi par kritumu pie valsts maiņas (ievešana), ja `countryAt` valstis
     * nezina (reģistra periodu nav). Atgriež valstis vai null.
     */
    crossCountryDrop?: (fromKm: number, toKm: number) => { fromCountry: string; toCountry: string } | null;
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
  const merged: Pt[] = [];
  for (const p of raw) {
    const last = merged[merged.length - 1];
    if (last && last.t === p.t) {
      last.km = Math.max(last.km, p.km);
      continue;
    }
    merged.push({ ...p });
  }
  // Monotoni posmi: sīku troksni izmet; kritums pie valsts maiņas sāk jaunu posmu; cits kritums - tempus nerēķina.
  const runs: Pt[][] = [];
  const drops: MileageCrossCountryDrop[] = [];
  let run: Pt[] = [];
  for (const p of merged) {
    const last = run[run.length - 1];
    if (last && p.km < last.km) {
      if (last.km - p.km <= MILEAGE_RATE_NOISE_DROP_KM) continue;
      let ca = opts.countryAt?.(last.t) ?? "";
      let cb = opts.countryAt?.(p.t) ?? "";
      if (!ca || !cb || ca === cb) {
        const known = opts.crossCountryDrop?.(last.km, p.km);
        if (!known || !known.fromCountry || !known.toCountry || known.fromCountry === known.toCountry) {
          return { ...empty, hasDrop: true };
        }
        ca = known.fromCountry;
        cb = known.toCountry;
      }
      drops.push({ fromLabel: last.label, toLabel: p.label, fromKm: last.km, toKm: p.km, fromCountry: ca, toCountry: cb });
      runs.push(run);
      run = [];
    }
    run.push(p);
  }
  if (run.length) runs.push(run);
  const pts0 = runs[0] ?? [];

  const frMs = parseMileageRateDateMs(opts.firstRegDate);
  if (frMs > 0 && pts0.length > 0 && frMs < pts0[0]!.t - MONTH_MS) {
    pts0.unshift({ t: frMs, km: 0, label: monthLabel(frMs), firstReg: true });
  } else if (frMs > 0 && pts0.length > 0 && Math.abs(pts0[0]!.t - frMs) <= MONTH_MS) {
    pts0[0]!.firstReg = true;
  }
  if (runs.reduce((n, r) => n + r.length, 0) < 2) return empty;

  const segments: MileageRateSegment[] = runs.flatMap((r) => segmentsForRun(r, opts));
  if (segments.length === 0) return empty;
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
  const result: MileageRateSegmentsResult = { segments, overallRatePerYear: null, hasDrop: false };
  if (drops.length === 0) {
    const first = pts0[0]!;
    const last = pts0[pts0.length - 1]!;
    const totalMonths = (last.t - first.t) / MONTH_MS;
    result.overallRatePerYear =
      totalMonths >= MIN_RATE_MONTHS ? roundRatePerYear((last.km - first.km) / ((last.t - first.t) / YEAR_MS)) : null;
  } else {
    result.crossCountryDrops = drops;
  }
  let countryRates = countryRatesForRuns(runs, opts.countryAt).filter((c) => !(c.fromKm === 0 && c.toKm === 0));
  if (countryRates.length === 0 && drops.length > 0) {
    // Reģistra periodu nav - posmu valsts no krituma (pirms - izcelsmes valsts, pēc - ievešanas valsts).
    countryRates = runs.flatMap((r, i) => {
      const country = i < drops.length ? drops[i]!.fromCountry : drops[drops.length - 1]!.toCountry;
      return countryRatesForRuns([r], () => country);
    });
  }
  if (countryRates.length > 0) result.countryRates = countryRates;
  return result;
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
  if (result.crossCountryDrops?.length) {
    for (const d of result.crossCountryDrops) {
      lines.push(
        `- Kritums pie valsts maiņas: ${d.fromLabel} ${d.fromCountry} ${formatKmInt(d.fromKm)} km -> ${d.toLabel} ${d.toCountry} ${formatKmInt(d.toKm)} km (atsevišķs fakts - nobraukuma samazinājums); tempi ir katrā valstī atsevišķi, pāri kritumam NERĒĶINI`,
      );
    }
  } else {
    lines.push("- Vienmērīgums: kritumu starp apstiprinātajiem rādījumiem nav");
  }
  return lines.join("\n");
}

/** «Vācija» -> «Vācijā», «Nīderlande» -> «Nīderlandē»; citādi bez izmaiņām. */
export function countryLocativeLv(country: string): string {
  const c = country.trim();
  if (/[^\s]a$/u.test(c)) return `${c.slice(0, -1)}ā`;
  if (/[^\s]e$/u.test(c)) return `${c.slice(0, -1)}ē`;
  return c;
}

/**
 * 17.12 (BMW B2B reālais tests): deterministisks teikums ar tempiem pa valstīm - ja modelis tempus (km gadā)
 * izlaida, kods to ieliek no faktu lapas. "" - ja nav ko teikt.
 */
export function formatCountryRatesSentenceLv(result: MileageRateSegmentsResult | null | undefined): string {
  const rates = (result?.countryRates ?? []).filter((c) => c.ratePerYear != null && c.toKm > c.fromKm);
  if (rates.length === 0) return "";
  const parts = rates.map((c) => `${countryLocativeLv(c.country)} ap ${formatKmInt(c.ratePerYear!)} km gadā`);
  return `Vidējais temps: ${parts.join(", ")}.`;
}

/** Starpība < 25 % -> «līdzīga» (17.12, 2. kārta). */
export const RATE_SIMILAR_MAX_DIFF = 0.25;

/**
 * 17.12 (2. kārta): kanonisks tempu teikums kopsavilkumam - skaitļi TIEŠI no `buildMileageRateSegments`, ne no modeļa.
 * - kritums pie ievešanas / vairākas valstis -> pa valstīm (`formatCountryRatesSentenceLv`);
 * - citādi pirmais posms pret pārējo periodu: «Līdz 2014. gadam ap 4 000 km gadā, pēc tam ap 3 000 km gadā -
 *   intensitāte visā periodā līdzīga.» (starpība < 25 % - līdzīga).
 * "" - ja tempu nav.
 */
export function formatRateSummarySentenceLv(
  result: MileageRateSegmentsResult | null | undefined,
  opts: { hasRateAnomaly?: boolean } = {},
): string {
  if (!result || result.hasDrop) return "";
  const countries = new Set((result.countryRates ?? []).map((c) => c.country));
  if (result.crossCountryDrops?.length || countries.size > 1) return formatCountryRatesSentenceLv(result);
  const segs = result.segments.filter((s) => s.ratePerYear != null && s.years > 0);
  if (segs.length === 0) return "";
  if (segs.length === 1) return `Vidējais temps ap ${formatKmInt(segs[0]!.ratePerYear!)} km gadā.`;
  const [first, ...rest] = segs;
  const restKm = rest.reduce((n, s) => n + s.km, 0);
  const restYears = rest.reduce((n, s) => n + s.years, 0);
  if (restYears <= 0) return `Vidējais temps ap ${formatKmInt(first!.ratePerYear!)} km gadā.`;
  const r1 = first!.km / first!.years;
  const r2 = restKm / restYears;
  const diff = Math.abs(r1 - r2) / Math.max(r1, r2);
  const verdict =
    diff < RATE_SIMILAR_MAX_DIFF ? "intensitāte visā periodā līdzīga" : r2 > r1 ? "intensitāte pieaugusi" : "intensitāte samazinājusies";
  const year = first!.toLabel.slice(-4);
  const base = `Līdz ${year}. gadam ap ${formatKmInt(roundRatePerYear(r1))} km gadā, pēc tam ap ${formatKmInt(roundRatePerYear(r2))} km gadā`;
  // 18.12 (BMW 530d): ja ir tempa anomālija (vidējais to noslēpj), «līdzīga» ir maldinoši - tikai skaitļi.
  if (opts.hasRateAnomaly && diff < RATE_SIMILAR_MAX_DIFF) return `${base} vidēji.`;
  return `${base} - ${verdict}.`;
}
