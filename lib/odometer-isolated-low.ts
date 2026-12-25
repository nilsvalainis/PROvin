/**
 * Odometra anomālija pēc TRAJEKTORIJAS (Nils 17.12.2026, Vivaro FlashMax).
 *
 * Vivaro: DE dīleris 08.2018 148 053 km, CSDD ārvalstu DE 20.03.2020 90 409 km, 16.03.2022 214 553 km,
 * 10.04.2024 254 062 km, LV 266 163 km. Kopsavilkums rakstīja «manipulāciju pazīmju nav» (aizliegts), noslēguma
 * pārbaude to pārrakstīja uz «visticamāk ievades kļūda» (pārāk kategoriski).
 *
 * Nils 17.12 (labojums): NAV pierādījumu ne vienai versijai - kanonisks teksts nosauc VAIRĀKAS versijas, katrai
 * aprēķināta intensitāte, bez «visticamāk»:
 * - ieraksta kļūda (tikai, ja rādījums ar iztrūkstošu ciparu iederas trajektorijā, piem. 90 409 -> 190 409);
 * - odometra korekcija pirms zemā rādījuma (tempi pēc tā);
 * - mēraparāta nomaiņa vai remonts.
 * IZOLĒTS ZEMS RĀDĪJUMS (secība atgriežas iepriekšējā līknē) un ĪSTS SAMAZINĀJUMS (BMW - turpinās no zemākā
 * līmeņa) atšķiras tikai ar versijām. SKAIDRAS ievades kļūdas (tā paša avota rādījumi abās pusēs ≤ 6 mēn.,
 * pretrunīgi rādījumi vienā dienā) šeit NAV - tās paliek esošajā loģikā (izslēgt / «ievades kļūda»).
 * Aizliegts «visticamāk ievades kļūda», «manipulāciju pazīmju nav», «bez neatbilstībām», ja anomālija ir.
 *
 * Tīrs fails.
 */
import { ALL_NEXT_STEP_ENTRIES } from "@/lib/report-next-step-by-country";

export type TrajectoryReading = {
  date: string;
  km: number;
  source?: string;
  /** Valsts (LV nosaukums), kurā rādījums fiksēts - «pēc ievešanas Latvijā» formulējumam. */
  country?: string;
  /** false - avotā tikai mēnesis (carVertical «01.08.2023»); nav - pēc datuma formāta. */
  dayPrecise?: boolean;
};

export type OdometerLowReading = {
  kind: "isolated_low" | "real_drop";
  /** Zemā rādījuma datums (DD.MM.GGGG vai kā avotā). */
  date: string;
  km: number;
  prevDate: string;
  prevKm: number;
  nextDate?: string;
  nextKm?: number;
  /** UTC ms (aprēķiniem). */
  t?: number;
  prevT?: number;
  nextT?: number;
  /** Zemā rādījuma un iepriekšējā maksimuma valsts (ja zināma). */
  country?: string;
  prevCountry?: string;
  /** Pasūtījumam ir sludinājuma nobraukums - «lielāks par sludinājumā norādīto» (Nila etalons 17.12). */
  listingStated?: boolean;
};

/** Kritums, ko ņem vērā (km un daļa no iepriekšējā). */
export const LOW_READING_MIN_DROP_KM = 5000;
export const LOW_READING_MIN_DROP_SHARE = 0.05;
/** Atgriešanās pie iepriekšējā līmeņa pusgada laikā - izolēts rādījums neatkarīgi no tempa. */
const QUICK_RETURN_DAYS = 183;
/** Tilts pāri zemajam rādījumam atbilst iepriekšējam tempam, ja attiecība ir šajās robežās. */
const BRIDGE_MIN_RATIO = 0.4;
const BRIDGE_MAX_RATIO = 2.5;
const YEAR_MS = 365.25 * 24 * 3600 * 1000;

function parseMs(raw: string): number {
  const t = (raw ?? "").trim();
  let m = t.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/\b(\d{1,2})[./]((?:19|20)\d{2})\b/);
  if (m) return Date.UTC(Number(m[2]), Number(m[1]) - 1, 1);
  return 0;
}

type Pt = { t: number; km: number; date: string; source: string; country: string; dayPrecise: boolean };
/** Skaidra ievades kļūda: tā paša avota rādījumi abās pusēs ne tālāk par tik dienām. */
const CLEAR_ERROR_NEIGHBOR_DAYS = 183;
const DAY_MS = 24 * 3600 * 1000;
/** Tā paša km rādījums tik dienu robežās ir dublikāts (cits avots / ievades diena). */
const DUP_SAME_KM_DAYS = 31;
/** «Nākamais» rādījums intensitātes aprēķinam - vismaz tik dienu pēc zemā. */
const NEXT_MIN_GAP_DAYS = 30;

function isDayPrecise(raw: string): boolean {
  return /\b\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d{2}\b|\b(?:19|20)\d{2}-\d{1,2}-\d{1,2}\b/.test(raw ?? "");
}

/** Klasificē rādījumus zem iepriekšējā maksimuma. Pēdējo rādījumu (nav nākamā) klasificē kā īstu samazinājumu. */
export function classifyLowOdometerReadings(readings: readonly TrajectoryReading[]): OdometerLowReading[] {
  const raw: Pt[] = readings
    .filter((r) => r.km > 0)
    .map((r) => ({
      t: parseMs(r.date),
      km: r.km,
      date: r.date.trim(),
      source: (r.source ?? "").trim(),
      country: (r.country ?? "").trim(),
      dayPrecise: r.dayPrecise ?? isDayPrecise(r.date),
    }))
    .filter((p) => p.t > 0)
    .sort((a, b) => a.t - b.t || b.km - a.km);
  // Viens punkts uz datumu (lielākais). Tā paša rādījuma dublikāts ≤ 31 d. (piem. 21.08 un 22.08.2023, abi 215 078 km,
  // vai «08.2023» un «22.08.2023») - viens punkts; datumam priekšroka dienas precizitātes avotam (17.12 BMW 530d).
  const pts: Pt[] = [];
  for (const p of raw) {
    const last = pts[pts.length - 1];
    if (last && last.t === p.t) continue;
    if (last && last.km === p.km && p.t - last.t <= DUP_SAME_KM_DAYS * DAY_MS) {
      // 17.12 (6. kārta): carVertical «01.08.2023» (tikai mēnesis) pret CSDD 22.08.2023 - CSDD datums.
      if (!last.dayPrecise && p.dayPrecise) pts[pts.length - 1] = p;
      continue;
    }
    pts.push(p);
  }
  const out: OdometerLowReading[] = [];
  let peakIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    const peak = pts[peakIdx]!;
    const cur = pts[i]!;
    if (cur.km >= peak.km) {
      peakIdx = i;
      continue;
    }
    const drop = peak.km - cur.km;
    if (drop < LOW_READING_MIN_DROP_KM || drop < peak.km * LOW_READING_MIN_DROP_SHARE) continue;
    // Nākamais: pirmais rādījums AUGSTĀK par zemo un ≥ 30 d. vēlāk (ne tā paša rādījuma dublikāts -> «0 km gadā»).
    const next = pts.slice(i + 1).find((p) => p.km > cur.km && p.t - cur.t >= NEXT_MIN_GAP_DAYS * DAY_MS);
    // Skaidra ievades kļūda (Nils 17.12): abās pusēs tuvā laikā tā paša avota konsekventi rādījumi - esošā loģika.
    const before = pts[i - 1]!;
    if (
      next &&
      cur.source &&
      before.source === cur.source &&
      next.source === cur.source &&
      (cur.t - before.t) / DAY_MS <= CLEAR_ERROR_NEIGHBOR_DAYS &&
      (next.t - cur.t) / DAY_MS <= CLEAR_ERROR_NEIGHBOR_DAYS &&
      next.km >= before.km
    ) {
      continue;
    }
    const base: OdometerLowReading = {
      kind: "real_drop",
      date: cur.date,
      km: cur.km,
      prevDate: peak.date,
      prevKm: peak.km,
      t: cur.t,
      prevT: peak.t,
      ...(next ? { nextDate: next.date, nextKm: next.km, nextT: next.t } : {}),
      ...(cur.country ? { country: cur.country } : {}),
      ...(peak.country ? { prevCountry: peak.country } : {}),
    };
    if (!next) {
      out.push(base);
      continue;
    }
    // Iepriekšējais temps: no pirmā rādījuma līdz maksimumam.
    const first = pts[0]!;
    const prevYears = (peak.t - first.t) / YEAR_MS;
    const prevRate = prevYears > 0.25 ? (peak.km - first.km) / prevYears : null;
    const bridgeYears = (next.t - peak.t) / YEAR_MS;
    const bridgeRate = bridgeYears > 0 ? (next.km - peak.km) / bridgeYears : -1;
    const quick = (next.t - cur.t) / (24 * 3600 * 1000) <= QUICK_RETURN_DAYS;
    const rateOk =
      prevRate == null || prevRate <= 0
        ? true
        : bridgeRate / prevRate >= BRIDGE_MIN_RATIO && bridgeRate / prevRate <= BRIDGE_MAX_RATIO;
    // 17.12 (6. kārta, BMW): kritums valsts maiņā (ievešana), nākamais rādījums jau jaunajā valstī - īsts
    // samazinājums pēc ievešanas, arī ja vēlāk rādījumi pārsniedz iepriekšējo maksimumu (Nila 18.11 formulējums).
    const importDrop = Boolean(cur.country && peak.country && cur.country !== peak.country && (!next.country || next.country === cur.country));
    const returns = !importDrop && next.km >= peak.km && (quick || rateOk);
    out.push({ ...base, kind: returns ? "isolated_low" : "real_drop" });
    if (!returns) peakIdx = i; // turpmākā līkne no zemākā līmeņa
  }
  return out;
}

function fmtKm(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function roundRate(kmPerYear: number): number {
  const step = kmPerYear >= 10_000 ? 1000 : 500;
  return Math.max(step, Math.round(kmPerYear / step) * step);
}

function monthYear(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

/**
 * «Iztrūkstošs cipars»: viena cipara ievietošana zemajā rādījumā, kas iederas starp iepriekšējo un nākamo
 * (90 409 -> 190 409 starp 148 053 un 214 553). Vairāki - tuvākais lineārajai interpolācijai; nav - null.
 */
export function missingDigitCandidate(r: OdometerLowReading): number | null {
  if (r.nextKm == null || r.t == null || r.prevT == null || r.nextT == null) return null;
  const digits = String(Math.round(r.km));
  const cands = new Set<number>();
  for (let pos = 0; pos <= digits.length; pos++) {
    for (let d = 0; d <= 9; d++) {
      const s = `${digits.slice(0, pos)}${d}${digits.slice(pos)}`;
      if (s.startsWith("0")) continue;
      const v = Number(s);
      if (v > r.prevKm && v < r.nextKm) cands.add(v);
    }
  }
  if (cands.size === 0) return null;
  const share = (r.t - r.prevT) / Math.max(1, r.nextT - r.prevT);
  const target = r.prevKm + (r.nextKm - r.prevKm) * share;
  return [...cands].sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0]!;
}

/** Pierādāms kritums - tas pats slieksnis, kas `ODOMETER_CORRECTION_MIN_PROVABLE_KM` (testā salīdzināts). */
export const LOW_READING_PROVEN_DROP_KM = 20_000;
/** Neliels kritums starp valstu reģistriem - `CROSS_COUNTRY_CAUTIOUS_DROP_MAX_KM` (testā salīdzināts). */
export const LOW_READING_CROSS_COUNTRY_CAUTIOUS_KM = 10_000;
/** Gada temps no īsāka posma ir maldinošs (tas pats slieksnis, kas provizoriskajai korekcijai: 6 mēn.). */
const YEARLY_RATE_MIN_YEARS = 0.5;
/** Jūdzes, kas ierakstītas kā km - kritums ar šādu attiecību nav manipulācijas pierādījums. */
const MILES_TO_KM = 1.609344;

/** Gada temps vai `null`, ja posms īsāks par 6 mēn. (tad to neraksta). */
function yearlyRate(km: number, fromT: number, toT: number): number | null {
  const years = (toT - fromT) / YEAR_MS;
  // Pusgads kalendārā var būt 181 diena.
  return years >= YEARLY_RATE_MIN_YEARS - 0.01 && km > 0 ? roundRate(km / years) : null;
}

/**
 * «Tā ir odometra manipulācija» tikai pierādāmam kritumam: > 20 000 km, turpmākie rādījumi iet no zemākā līmeņa,
 * nav jūdžu / km sajaukuma un viens izlaists cipars to neizskaidro. Pārējais - «iespējama odometra korekcija».
 */
function isProvenDrop(r: OdometerLowReading, missingDigit: number | null): boolean {
  if (r.kind !== "real_drop" || r.nextKm == null || missingDigit != null) return false;
  if (r.prevKm - r.km <= LOW_READING_PROVEN_DROP_KM) return false;
  return Math.abs(r.prevKm / r.km - MILES_TO_KM) / MILES_TO_KM > 0.02;
}

/** Skaidrojuma teikumi; pirmais vienmēr ir korekcijas / manipulācijas versija (Nils 17.12). */
function explanationSentencesLv(r: OdometerLowReading, missingDigit: number | null): string[] {
  const when = r.t != null ? monthYear(r.t) : r.date;
  const shown = r.listingStated ? "par sludinājumā norādīto" : "par rādīto";
  if (r.kind === "isolated_low") {
    return [`Tā var būt odometra korekcija pirms ${when}, un faktiskais nobraukums var būt lielāks ${shown}.`];
  }
  const cross = Boolean(r.country && r.prevCountry && r.country !== r.prevCountry);
  if (isProvenDrop(r, missingDigit)) {
    const before = cross && r.country === "Latvija" ? "reģistrācijas Latvijā" : when;
    return [
      `Tā ir odometra manipulācija: turpmākie rādījumi pieaug no zemākā līmeņa, tātad nobraukums samazināts pirms ${before}.`,
      `Faktiskais nobraukums ir lielāks ${shown}.`,
    ];
  }
  const what =
    cross && r.prevKm - r.km < LOW_READING_CROSS_COUNTRY_CAUTIOUS_KM
      ? "Iespējama odometra korekcija vai datu neatbilstība starp valstu reģistriem"
      : "Iespējama odometra korekcija";
  return [
    r.nextKm != null
      ? `${what}: turpmākie rādījumi pieaug no zemākā līmeņa, tāpēc faktiskais nobraukums var būt lielāks ${shown}.`
      : `${what}, tāpēc faktiskais nobraukums var būt lielāks ${shown}.`,
  ];
}

/** «Lai rādījums būtu īsts …» - tikai izolētam rādījumam; bez nākamā rādījuma teikuma nav. */
function ifRealSentenceLv(r: OdometerLowReading): string | null {
  if (r.kind !== "isolated_low" || r.t == null || r.nextT == null || r.nextKm == null || !(r.nextT > r.t)) return null;
  const km = r.nextKm - r.km;
  const need = km >= 10_000 ? Math.round(km / 1000) * 1000 : km;
  const rate = yearlyRate(km, r.t, r.nextT);
  return `Lai rādījums būtu īsts, no ${monthYear(r.t)} līdz ${monthYear(r.nextT)} būtu jānobrauc ap ${fmtKm(need)} km${rate != null ? ` - ap ${fmtKm(rate)} km gadā` : ""}.`;
}

/** Ievades kļūda - tikai alternatīva un tikai, ja viens izlaists cipars iederas secībā un temps ir aprēķināms. */
function missingDigitSentenceLv(r: OdometerLowReading, k: number | null): string | null {
  if (k == null || r.t == null || r.prevT == null || r.nextT == null || r.nextKm == null) return null;
  const avg = yearlyRate(r.nextKm - r.prevKm, r.prevT, r.nextT);
  if (avg == null) return null;
  const before = (k - r.prevKm) / Math.max(1, r.t - r.prevT);
  const after = (r.nextKm - k) / Math.max(1, r.nextT - r.t);
  // «Vienmērīga» tikai, ja abi posmi tiešām ir līdzīgi; citādi godīgi - vidējais.
  const even = Math.max(before, after) <= Math.min(before, after) * 1.5;
  return `Ja, ievadot rādījumu, izlaists viens cipars (piemēram, ${fmtKm(k)} km), ${
    even ? `secība ir vienmērīga - ap ${fmtKm(avg)} km gadā` : `rādījums iekļaujas secībā - vidēji ap ${fmtKm(avg)} km gadā`
  }.`;
}

export const ODOMETER_DIAGNOSTICS_ADVICE_LV = "Diagnostikā ieteicams salīdzināt nobraukumu vairākos vadības blokos.";

/**
 * Kanonisks klienta teksts (nobraukuma lauks, kopsavilkums) - vienkāršots pēc Nila 25.12.2026 gala teksta (BMW 530d);
 * aizstāj garo 17.12 formu («Vienlaikus ir citas ticamas alternatīvas …»). Secība: fakts, korekcijas versija pirmā,
 * aprēķins, ievades kļūda tikai kā alternatīva, viens ieteikums. Nekad «visticamāk ievades kļūda».
 * Tulkojumi: lib/odometer-low-reading-i18n.ts - mainot teikumu, jāmaina arī tur (tests to pārbauda).
 */
export function odometerLowReadingSentenceLv(r: OdometerLowReading, opts: { advice?: boolean } = {}): string {
  const k = missingDigitCandidate(r);
  return [
    `${r.prevDate} fiksēti ${fmtKm(r.prevKm)} km, bet ${r.date} tikai ${fmtKm(r.km)} km - par ${fmtKm(r.prevKm - r.km)} km mazāk.`,
    ...explanationSentencesLv(r, k),
    ifRealSentenceLv(r),
    missingDigitSentenceLv(r, k),
    opts.advice === false ? null : ODOMETER_DIAGNOSTICS_ADVICE_LV,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Vairāki rādījumi: diagnostikas ieteikums tikai pēc pēdējā (Nils 25.12: ieteikumu laukā vienreiz). */
export function odometerLowReadingTextsLv(lows: readonly OdometerLowReading[]): string[] {
  return lows.map((l, i) => odometerLowReadingSentenceLv(l, { advice: i === lows.length - 1 }));
}

/** Apgalvojumi «nav anomāliju», kas ir aizliegti, ja anomālija IR. */
export const NO_ANOMALY_CLAIM_RE =
  /manipulācij\p{L}*\s+(?:pazīm\p{L}*\s+)?(?:nav|netika|nekonstatē|nav\s+konstatēt)|(?:nav|bez)\s+(?:\p{L}+\s+){0,2}(?:manipulācij|neatbilstīb|anomālij|kritum)\p{L}*|(?:kritumu|neatbilstību|anomāliju)\s+nav|vienmērīg\p{L}*\s+(?:un\s+)?(?:bez|loģisk)/iu;

/** Turpinājuma teikums par to pašu anomāliju (bez datuma/km). */
const ANOMALY_FOLLOWUP_RE =
  /^(?:(?:šis|šāds|tas|tā|šī|šāda)\s|(?:iespējam\p{L}*|varbūt|visticamāk|vienlaikus)(?!\p{L})|lai\s+(?:šis\s+)?rādījums|ja,?\s+ievadot)|kritum|korekcij|ievades\s+kļūd|ieraksta\s+kļūd|mēraparāt|odometr|nobraukuma\s+(?:samazin|neatbilst|anomālij)/iu;

/** Vecais ieteikums (līdz 25.12) un modeļa variants par vadības blokiem - kanonā ieteikums jau ir vienreiz. */
const DUPLICATE_ADVICE_RE =
  /^(?:Ieteicams|Vēlams)\s+pieprasīt\s+servisa\s+(?:un\s+apskašu\s+)?dokumentus\s+(?:par\s+period|no\s+period)|(?:salīdzināt|pārbaudīt)\s+nobraukum\p{L}*[^.]*vadības\s+blok/iu;

function digitsOnly(s: string): string {
  return s.replace(/(\d)[\s\u00a0\u202f.,'](?=\d{3}\b)/g, "$1");
}

function dateVariants(raw: string): string[] {
  const out = new Set<string>([raw.trim()]);
  const ms = parseMs(raw);
  if (ms > 0 && isDayPrecise(raw)) {
    const d = new Date(ms);
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const y = d.getUTCFullYear();
    out.add(`${dd}.${mm}.${y}`);
    out.add(`${d.getUTCDate()}.${mm}.${y}`);
    out.add(`${y}-${mm}-${dd}`);
  }
  return [...out].filter(Boolean);
}

/**
 * Vai modeļa teikums runā par šo zemo rādījumu: datums (dažādos formātos) VAI tā km (arī «215078», «215,078»)
 * VAI iepriekšējā rādījuma km kopā ar krituma vārdiem.
 */
export function sentenceMentionsLowReading(sentence: string, l: OdometerLowReading): boolean {
  if (!sentence) return false;
  if (dateVariants(l.date).some((d) => sentence.includes(d))) return true;
  const flat = digitsOnly(sentence);
  const kmRe = (n: number) => new RegExp(`(?<!\\d)${Math.round(n)}(?!\\d)`);
  if (kmRe(l.km).test(flat)) return true;
  if (kmRe(l.prevKm).test(flat) && /kritum|zemāk|samazin|mazāk|korekcij|anomālij/iu.test(sentence)) return true;
  return false;
}

function sentencesOf(p: string): string[] {
  return p
    .split(/(?<=[.!?…])\s+(?=[\p{Lu}„"«(\d])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

const SIMILAR_STOP = new Set(["un", "par", "vai", "kas", "lai", "arī", "ar", "no", "uz", "pie", "ir", "tā", "šo", "šī", "tas"]);
function similarityTokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3 && !SIMILAR_STOP.has(w) && !/^\d+$/.test(w))
      .map((w) => w.slice(0, 6)),
  );
}

/**
 * Teikumu līdzība dublikātu izmešanai: vienādi pirmie 5 vārdi (bez cipariem), vārdu sakņu Jaccard ≥ 0,6 vai
 * vienādi pirmie 3 vārdi un Jaccard ≥ 0,45.
 */
export function sentencesAreSimilar(a: string, b: string): boolean {
  const head = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\s]+/gu, " ")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 5)
      .join(" ");
  const ha = head(a);
  if (ha.split(" ").length >= 5 && ha === head(b)) return true;
  const ta = similarityTokens(a);
  const tb = similarityTokens(b);
  if (ta.size < 4 || tb.size < 4) return false;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  const j = inter / (ta.size + tb.size - inter);
  // Tas pats ieteikums ar citu periodu / formulējumu («Ieteicams pieprasīt servisa (un apskašu) dokumentus …»).
  const head3 = (s: string) => head(s).split(" ").slice(0, 3).join(" ");
  return j >= 0.6 || (j >= 0.45 && head3(a) === head3(b));
}

/**
 * Teksts ar anomāliju: teikumi «manipulāciju pazīmju nav / bez neatbilstībām / kritumu nav» ārā; ja kanoniskā teksta
 * (pēc datuma) nav - ieliek to `insertAt` rindkopā (kopsavilkumā 2.; nobraukuma laukā - pirmā). Bez anomālijas - nemaina.
 */
export function enforceOdometerLowReadingText(
  text: string,
  lows: readonly OdometerLowReading[],
  opts: { insertParagraph?: number } = {},
): string {
  if (!text?.trim() || lows.length === 0) return text;
  const canon = odometerLowReadingTextsLv(lows);
  const canonSentences = new Set(canon.flatMap(sentencesOf));
  const at0 = opts.insertParagraph ?? 0;
  const mentionsLow = (s: string) => lows.some((l) => sentenceMentionsLowReading(s, l));
  const paras = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  // 17.12 (6. kārta): kanona teikums tekstā tikai vienreiz; modeļa gandrīz tāds pats teikums («Ieteicams pieprasīt
  // servisa un apskašu dokumentus …» ar citu periodu) - ārā (dublēta rindkopa nobraukuma laukā un kopsavilkumā).
  const seenCanon = new Set<string>();
  // Valstu tabulas nākamais solis («Ieteicams pieprasīt HU apskašu protokolus …») nav dublikāts.
  const nextSteps = new Set(ALL_NEXT_STEP_ENTRIES.map((e) => e.sentenceLv.trim()));
  const nearCanon = (x: string) =>
    !nextSteps.has(x.trim()) && (DUPLICATE_ADVICE_RE.test(x) || [...canonSentences].some((c) => sentencesAreSimilar(x, c)));
  const cleaned = paras.map((p, idx) => {
    // 17.12 (6. kārta): kopsavilkumā 1. rindkopa ir koda secinājums («Datos ir punkts, kas jāpārbauda: 20.03.2020 …»,
    // «Datos fiksēts nobraukuma samazinājums … (230 000 -> 215 078 km)») - tas piemin to pašu rādījumu, bet nav
    // modeļa pārfrāze; agrāk tika izmests un kopsavilkums palika bez secinājuma (Opel, BMW).
    if (idx === 0 && at0 > 0) return p;
    let dropTail = false;
    return (
      sentencesOf(p)
        // «nav anomāliju» apgalvojumi un modeļa paša (pārfrāzētie) teikumi par šo rādījumu ārā; kanons paliek.
        // Teikums tūlīt pēc izmesta, kas turpina to pašu tēmu («Šis kritums var liecināt…») - arī ārā (17.12 dublikāts).
        .filter((x) => {
          if (canonSentences.has(x)) {
            dropTail = false;
            if (seenCanon.has(x)) return false;
            seenCanon.add(x);
            return true;
          }
          if (mentionsLow(x) || NO_ANOMALY_CLAIM_RE.test(x) || nearCanon(x)) {
            dropTail = mentionsLow(x) || nearCanon(x);
            return false;
          }
          if (dropTail && ANOMALY_FOLLOWUP_RE.test(x)) return false;
          dropTail = false;
          return true;
        })
        .join(" ")
    );
  });
  const missing = canon.filter((c) => !cleaned.some((p) => p.includes(c)));
  if (missing.length > 0) {
    // Kanona daļas (piem. tikai «Ieteicams pieprasīt …») ārā - viss kanons tiek ielikts vienā vietā.
    const parts = new Set(missing.flatMap(sentencesOf));
    for (let i = 0; i < cleaned.length; i++) {
      if (i === 0 && at0 > 0) continue;
      cleaned[i] = sentencesOf(cleaned[i]!)
        .filter((x) => !parts.has(x))
        .join(" ");
    }
    const at = Math.min(at0, Math.max(0, cleaned.length - 1));
    cleaned[at] = `${cleaned[at] ?? ""} ${missing.join(" ")}`.trim();
  }
  return cleaned.filter(Boolean).join("\n\n");
}
