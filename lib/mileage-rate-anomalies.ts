/**
 * NOBRAUKUMA TEMPA ANOMĀLIJAS (Nils 18.12.2026, BMW 530d).
 *
 * Problēma: 2018-2020 ap 27 000 km gadā, 06.2020-06.2022 tikai 9 900 km divos gados (ap 5 000 km gadā), pēc tam
 * ap 21 000 km gadā. AI to nosauca par «mierīgu lietošanas posmu». Prompti vien nestrādā - tempu posmi
 * (`mileage-rate-segments.ts`) dalās tikai pie robiem > 18 mēn., tāpēc ikgadējos rādījumos mazais periods
 * «izšķīst» vienā lielā posmā un netiek aprēķināts nekur.
 *
 * Risinājums (Nila princips «kur spējam, rakstam formulas kodā»): deterministisks aprēķins.
 * - Rādījumi -> enkuri ar soli ≥ 11 mēn. (ikgadēji intervāli; bieži dīlera ieraksti netraucē).
 * - Auto mediānas temps = intervālu tempu mediāna (bez pirmā posma no 1. reģistrācijas).
 * - Mazs: temps < 40 % no mediānas un < 8 000 km gadā, un < 50 % no katra kaimiņa perioda.
 * - Liels: temps > 2,5x mediānas, > 2,5x katra kaimiņa un ≥ 15 000 km gadā.
 * - Blakus esoši karogotie intervāli apvienoti; periods ≥ 12 mēn.
 * - Jauns auto (< 36 mēn. no 1. reģ. līdz pēdējam rādījumam) un pirmais posms no 1. reģ. - netiek vērtēts.
 * - Kritumi (rādījums zem iepriekšējā) dala virkni - tie ir atsevišķs fakts (odometer-isolated-low.ts).
 * - Negadījums / bojājums perioda laikā -> «iespējams skaidrojums» (ilgs remonts / stāvēšana).
 *
 * AI tikai noformē teikumu ap jau aprēķinātajiem skaitļiem; ja nepiemin vai sauc par «mierīgu / normālu» -
 * `enforceMileageRateAnomalyText` ieliek kanonisko teikumu (aizsargāts, sk. code-protected-sentences.ts),
 * faktu pārbaude pirms PDF rāda «Nav pieminēts: …».
 *
 * Tīrs fails (bez servera importiem).
 */
import { isCodeProtectedSentence } from "@/lib/code-protected-sentences";
import { formatKmInt, parseMileageRateDateMs, roundRatePerYear } from "@/lib/mileage-rate-segments";

export type RateAnomalyReading = { date: string; km: number; source?: string };

export type MileageRateAnomaly = {
  kind: "low" | "high";
  /** «06.2020» */
  fromLabel: string;
  toLabel: string;
  fromT: number;
  toT: number;
  fromKm: number;
  toKm: number;
  km: number;
  months: number;
  /** Noapaļots km gadā. */
  ratePerYear: number;
  /** Kaimiņu periodu temps (noapaļots), null - ja kaimiņa nav. */
  beforeRatePerYear: number | null;
  afterRatePerYear: number | null;
  /** Auto mediānas temps (noapaļots). */
  medianRatePerYear: number;
  /** Iespējamie skaidrojumi (latviski, īsi). */
  explanations: string[];
};

export const RATE_ANOMALY_MIN_INTERVAL_MONTHS = 11;
export const RATE_ANOMALY_MIN_PERIOD_MONTHS = 12;
export const RATE_ANOMALY_LOW_SHARE = 0.4;
export const RATE_ANOMALY_LOW_MAX_KM_YEAR = 8000;
export const RATE_ANOMALY_HIGH_RATIO = 2.5;
export const RATE_ANOMALY_HIGH_MIN_KM_YEAR = 15000;
/** Jauns auto - tempa anomālijas nevērtē. */
export const RATE_ANOMALY_NEW_CAR_MONTHS = 36;
const NEIGHBOR_LOW_SHARE = 0.5;
const NOISE_DROP_KM = 3000;
const MONTH_MS = 30.4375 * 24 * 3600 * 1000;
const YEAR_MS = 12 * MONTH_MS;

type Pt = { t: number; km: number };

function monthLabel(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

type Interval = { a: Pt; b: Pt; rate: number; fromFirstReg: boolean };

function rateOf(a: Pt, b: Pt): number {
  const y = (b.t - a.t) / YEAR_MS;
  return y > 0 ? (b.km - a.km) / y : 0;
}

/** Enkuri ar soli ≥ 11 mēn.; pēdējais punkts vienmēr enkurs (pēdējais īsais posms pievienots iepriekšējam). */
function anchorsOf(run: Pt[]): Pt[] {
  if (run.length < 2) return run;
  const out: Pt[] = [run[0]!];
  for (let i = 1; i < run.length; i++) {
    const p = run[i]!;
    if ((p.t - out[out.length - 1]!.t) / MONTH_MS >= RATE_ANOMALY_MIN_INTERVAL_MONTHS) out.push(p);
  }
  const last = run[run.length - 1]!;
  if (out[out.length - 1] !== last) {
    if (out.length >= 2) out[out.length - 1] = last;
    else out.push(last);
  }
  return out;
}

export type RateAnomalyEvent = { date: string; label: string };

function explanationsFor(kind: "low" | "high", fromT: number, toT: number, events: readonly RateAnomalyEvent[]): string[] {
  const out: string[] = [];
  if (kind === "low") {
    const covidFrom = Date.UTC(2020, 2, 1);
    const covidTo = Date.UTC(2021, 11, 31);
    const overlapsCovid = fromT < covidTo && toT > covidFrom;
    out.push(
      overlapsCovid
        ? "auto šajā laikā lietots mazāk vai stāvēja (piem. 2020-2021 pārvietošanās ierobežojumi)"
        : "auto šajā laikā lietots mazāk vai stāvēja",
    );
    for (const e of events) {
      const t = parseMileageRateDateMs(e.date);
      if (t > 0 && t >= fromT - 2 * MONTH_MS && t <= toT) {
        out.push(`${e.date} fiksēts ${e.label} - iespējams ilgs remonts vai stāvēšana`);
        break;
      }
    }
    out.push("nepilnīgi vai neprecīzi rādījumi", "odometra korekcija šajā periodā");
  } else {
    out.push("intensīva lietošana šajā periodā", "neprecīzs rādījums perioda sākumā vai beigās");
  }
  return out;
}

/**
 * Tempa anomālijas no apstiprinātajiem rādījumiem (bez sludinājuma km, bez ievades kļūdām / izolētiem zemiem -
 * tos padod `excludeKeys` `${km}|${date}`).
 */
export function detectMileageRateAnomalies(
  readings: readonly RateAnomalyReading[],
  opts: {
    firstRegDate?: string | null;
    excludeKeys?: ReadonlySet<string>;
    /** Negadījumi / bojājumi (datēti) - «iespējams skaidrojums». */
    events?: readonly RateAnomalyEvent[];
  } = {},
): MileageRateAnomaly[] {
  const raw: Pt[] = [];
  for (const r of readings) {
    if (!(r.km > 0)) continue;
    if (opts.excludeKeys?.has(`${r.km}|${r.date.trim()}`)) continue;
    const t = parseMileageRateDateMs(r.date);
    if (t > 0) raw.push({ t, km: r.km });
  }
  raw.sort((a, b) => a.t - b.t || a.km - b.km);
  const merged: Pt[] = [];
  for (const p of raw) {
    const last = merged[merged.length - 1];
    if (last && last.t === p.t) last.km = Math.max(last.km, p.km);
    else merged.push({ ...p });
  }
  // Monotonas virknes: sīks troksnis ārā, lielāks kritums sāk jaunu virkni.
  const runs: Pt[][] = [];
  let run: Pt[] = [];
  for (const p of merged) {
    const last = run[run.length - 1];
    if (last && p.km < last.km) {
      if (last.km - p.km <= NOISE_DROP_KM) continue;
      runs.push(run);
      run = [];
    }
    run.push(p);
  }
  if (run.length) runs.push(run);

  const frMs = parseMileageRateDateMs(opts.firstRegDate);
  const lastT = merged[merged.length - 1]?.t ?? 0;
  const ageMonths = frMs > 0 && lastT > 0 ? (lastT - frMs) / MONTH_MS : (lastT - (merged[0]?.t ?? lastT)) / MONTH_MS;
  if (ageMonths < RATE_ANOMALY_NEW_CAR_MONTHS) return [];

  const out: MileageRateAnomaly[] = [];
  runs.forEach((r, runIdx) => {
    const pts = [...r];
    let firstRegPt = false;
    if (runIdx === 0 && frMs > 0 && pts.length > 0 && frMs < pts[0]!.t - MONTH_MS) {
      pts.unshift({ t: frMs, km: 0 });
      firstRegPt = true;
    }
    const anchors = anchorsOf(pts);
    const intervals: Interval[] = [];
    for (let i = 1; i < anchors.length; i++) {
      const a = anchors[i - 1]!;
      const b = anchors[i]!;
      if (b.t <= a.t) continue;
      intervals.push({ a, b, rate: rateOf(a, b), fromFirstReg: i === 1 && (firstRegPt || Math.abs(a.t - frMs) <= MONTH_MS) });
    }
    const rated = intervals.filter((iv) => !iv.fromFirstReg);
    if (rated.length < 3) return;
    const med = median(rated.map((iv) => iv.rate));
    if (!(med > 0)) return;

    const classify = (iv: Interval): "low" | "high" | null => {
      if (iv.fromFirstReg) return null;
      if (iv.rate < med * RATE_ANOMALY_LOW_SHARE && iv.rate < RATE_ANOMALY_LOW_MAX_KM_YEAR) return "low";
      if (iv.rate > med * RATE_ANOMALY_HIGH_RATIO && iv.rate >= RATE_ANOMALY_HIGH_MIN_KM_YEAR) return "high";
      return null;
    };
    const cls = intervals.map(classify);
    for (let i = 0; i < intervals.length; ) {
      const kind = cls[i];
      if (!kind) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 < intervals.length && cls[j + 1] === kind) j++;
      const a = intervals[i]!.a;
      const b = intervals[j]!.b;
      const months = (b.t - a.t) / MONTH_MS;
      // Kaimiņi: no virknes sākuma (bez 1. reģ. posma) līdz periodam un no perioda līdz beigām.
      const startIdx = intervals[0]!.fromFirstReg ? 1 : 0;
      const before = i > startIdx ? rateOf(intervals[startIdx]!.a, a) : null;
      const after = j < intervals.length - 1 ? rateOf(b, intervals[intervals.length - 1]!.b) : null;
      const rate = rateOf(a, b);
      const neighbors = [before, after].filter((x): x is number => x != null && x > 0);
      const neighborOk =
        neighbors.length > 0 &&
        neighbors.every((n) => (kind === "low" ? rate < n * NEIGHBOR_LOW_SHARE : rate > n * RATE_ANOMALY_HIGH_RATIO));
      if (months >= RATE_ANOMALY_MIN_PERIOD_MONTHS && neighborOk) {
        out.push({
          kind,
          fromLabel: monthLabel(a.t),
          toLabel: monthLabel(b.t),
          fromT: a.t,
          toT: b.t,
          fromKm: a.km,
          toKm: b.km,
          km: b.km - a.km,
          months: Math.round(months),
          ratePerYear: roundRatePerYear(rate),
          beforeRatePerYear: before != null && before > 0 ? roundRatePerYear(before) : null,
          afterRatePerYear: after != null && after > 0 ? roundRatePerYear(after) : null,
          medianRatePerYear: roundRatePerYear(med),
          explanations: explanationsFor(kind, a.t, b.t, opts.events ?? []),
        });
      }
      i = j + 1;
    }
  });
  return out;
}

function yearsWord(months: number): string {
  const y = Math.round((months / 12) * 10) / 10;
  if (Math.abs(y - Math.round(y)) < 0.05) {
    const n = Math.round(y);
    return n === 1 ? "vienā gadā" : n === 2 ? "divos gados" : n === 3 ? "trijos gados" : `${n} gados`;
  }
  return `${String(y).replace(".", ",")} gados`;
}

/**
 * Kanonisks klienta teksts (nobraukuma lauks, kopsavilkums): fakts ar skaitļiem no koda, salīdzinājums ar pirms/pēc,
 * līdzsvaroti iespējamie skaidrojumi (bez sliekšņa uz vienu versiju) un izpildāms solis.
 */
export function mileageRateAnomalySentenceLv(a: MileageRateAnomaly): string {
  const cmp: string[] = [];
  if (a.beforeRatePerYear != null) cmp.push(`pirms tam ap ${formatKmInt(a.beforeRatePerYear)} km gadā`);
  if (a.afterRatePerYear != null) cmp.push(`pēc tam ap ${formatKmInt(a.afterRatePerYear)} km gadā`);
  const head =
    a.kind === "low"
      ? `No ${a.fromLabel} līdz ${a.toLabel} nobraukums pieaudzis tikai par ${formatKmInt(a.km)} km ${yearsWord(a.months)} (ap ${formatKmInt(a.ratePerYear)} km gadā), lai gan ${cmp.join(" un ")} - šim auto tas ir neparasti maz.`
      : `No ${a.fromLabel} līdz ${a.toLabel} nobraukums pieaudzis par ${formatKmInt(a.km)} km ${yearsWord(a.months)} (ap ${formatKmInt(a.ratePerYear)} km gadā), lai gan ${cmp.join(" un ")} - šim auto tas ir neparasti daudz.`;
  const expl = `Iespējamie skaidrojumi: ${a.explanations.join(", ")}.`;
  const step =
    a.kind === "low"
      ? ` Ieteicams pieprasīt servisa un apskašu dokumentus par periodu ${a.fromLabel}-${a.toLabel}.`
      : "";
  return `${head} ${expl}${step}`;
}

/** Īss apraksts brīdinājumam / situācijas kartei: «mazs nobraukums 06.2020-06.2022 (ap 5 000 km gadā …)». */
export function mileageRateAnomalyShortLv(a: MileageRateAnomaly): string {
  const what = a.kind === "low" ? "mazs nobraukums" : "liels nobraukums";
  const cmp = [
    a.beforeRatePerYear != null ? `pirms ap ${formatKmInt(a.beforeRatePerYear)}` : "",
    a.afterRatePerYear != null ? `pēc ap ${formatKmInt(a.afterRatePerYear)}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return `${what} ${a.fromLabel}-${a.toLabel}: ${formatKmInt(a.km)} km, ap ${formatKmInt(a.ratePerYear)} km gadā (${cmp} km gadā)`;
}

const CALM_RE =
  /mierīg|normāl|vienmērīg|stabil|ierast|parast(?!a\s+maz)|līdzsvarot|loģisk|atbilst\p{L}*\s+(?:auto|vecum|lietošan)|saprātīg/iu;
const UNUSUAL_RE = /neparast|aizdom|ievērojami\s+(?:maz|zem|liel)|būtiski\s+(?:maz|zem|liel)|krasi|anomāl|tikai\s+(?:ap\s+)?\d/iu;

function digitsOnly(s: string): string {
  return s.replace(/(\d)[\s  .,'](?=\d{3}\b)/g, "$1");
}

/** Vai teikums runā par šo periodu: abi gadi / mēneša etiķetes vai perioda km. */
export function sentenceMentionsRateAnomaly(sentence: string, a: MileageRateAnomaly): boolean {
  if (!sentence) return false;
  if (sentence.includes(a.fromLabel) && sentence.includes(a.toLabel)) return true;
  const y1 = a.fromLabel.slice(-4);
  const y2 = a.toLabel.slice(-4);
  const yearRe = (y: string) => new RegExp(`(?<!\\d)${y}(?!\\d)`);
  if (y1 !== y2 && yearRe(y1).test(sentence) && yearRe(y2).test(sentence)) return true;
  const flat = digitsOnly(sentence);
  if (new RegExp(`(?<!\\d)${a.km}(?!\\d)`).test(flat)) return true;
  return false;
}

/** Vai teksts pareizi piemin anomāliju: ir teikums par periodu, kas to nesauc par mierīgu / normālu. */
export function textMentionsRateAnomaly(text: string, a: MileageRateAnomaly): boolean {
  const ss = sentencesOf(text);
  return ss.some((s, i) => {
    if (!sentenceMentionsRateAnomaly(s, a)) return false;
    const ctx = `${s} ${ss[i + 1] ?? ""}`;
    return !CALM_RE.test(s) || UNUSUAL_RE.test(ctx);
  });
}

/** Teikums sauc anomālijas periodu par mierīgu / normālu lietošanu (kļūda). */
export function sentenceCallsRateAnomalyCalm(sentence: string, a: MileageRateAnomaly): boolean {
  return sentenceMentionsRateAnomaly(sentence, a) && CALM_RE.test(sentence) && !UNUSUAL_RE.test(sentence);
}

/** Vispārīgs «nobraukums vienmērīgs / stabils» apgalvojums - nepatiess, ja tempa anomālija ir. */
const UNIFORM_CLAIM_RE =
  /(?:nobraukum|lietošan|intensitāt|temp|pieaugum)\p{L}*[^.!?]{0,60}(?:vienmērīg|stabil|bez\s+(?:būtisk\p{L}*\s+)?(?:svārstīb|izmaiņ|lēcien))|(?:vienmērīg|stabil)\p{L}*[^.!?]{0,40}(?:nobraukum|lietošan|intensitāt|temp|pieaugum)|intensitāte\s+visā\s+periodā\s+līdzīga/iu;

function sentencesOf(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(\d])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

/**
 * Pēcapstrāde: ja anomālija nav pieminēta vai nosaukta par mierīgu / normālu - nepareizie teikumi ārā un kanons
 * `insertParagraph` rindkopas beigās (nobraukuma laukā 0., kopsavilkumā 1.). Idempotents. Bez anomālijām - nemaina.
 */
export function enforceMileageRateAnomalyText(
  text: string,
  anomalies: readonly MileageRateAnomaly[],
  opts: { insertParagraph?: number } = {},
): string {
  if (!text?.trim() || anomalies.length === 0) return text;
  const canon = anomalies.map(mileageRateAnomalySentenceLv);
  const canonSentences = new Set(canon.flatMap(sentencesOf));
  const at0 = opts.insertParagraph ?? 0;
  const paras = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const cleaned = paras.map((p, idx) => {
    if (idx === 0 && at0 > 0) return p; // kopsavilkuma 1. rindkopa - koda secinājums
    return sentencesOf(p)
      .filter((s) => {
        if (canonSentences.has(s) || isCodeProtectedSentence(s)) return true;
        if (anomalies.some((a) => sentenceCallsRateAnomalyCalm(s, a))) return false;
        if (UNIFORM_CLAIM_RE.test(s)) return false;
        return true;
      })
      .join(" ");
  });
  const joined = cleaned.join("\n\n");
  const missing = anomalies
    .map((a, i) => ({ a, c: canon[i]! }))
    .filter(({ a, c }) => !joined.includes(c) && !textMentionsRateAnomaly(joined, a))
    .map(({ c }) => c);
  if (missing.length > 0) {
    const at = Math.min(at0, Math.max(0, cleaned.length - 1));
    cleaned[at] = `${cleaned[at] ?? ""} ${missing.join(" ")}`.trim();
  }
  return cleaned.filter(Boolean).join("\n\n");
}

export const MILEAGE_RATE_ANOMALY_BLOCK_HEADER = "NOBRAUKUMA TEMPA ANOMĀLIJAS";

/** Faktu lapas bloks (AI kontekstam). Tukšs, ja nav. */
export function formatMileageRateAnomalyBlock(anomalies: readonly MileageRateAnomaly[]): string {
  if (anomalies.length === 0) return "";
  return [
    `${MILEAGE_RATE_ANOMALY_BLOCK_HEADER} (aprēķinātas kodā; OBLIGĀTI pieminēt nobraukuma komentārā un kopsavilkumā ar šiem skaitļiem; NEKAD nesauc par „mierīgu / normālu / vienmērīgu lietošanu”; skaidrojumus min līdzsvaroti, bez vienas versijas uzspiešanas):`,
    ...anomalies.map((a) => `- ${mileageRateAnomalyShortLv(a)}; iespējamie skaidrojumi: ${a.explanations.join("; ")}`),
  ].join("\n");
}
