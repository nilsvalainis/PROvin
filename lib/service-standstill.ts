/**
 * Slēptā uzturēšanās servisā / stāvēšana pirms pārdošanas ilgāk par 3 nedēļām - kā formula (22.12.2026).
 *
 * - `service`: divi secīgi dīlera ieraksti ar praktiski to pašu nobraukumu (≤ 50 km) un vairāk nekā 21 dienu starpā;
 * - `before_sale`: ievestam auto starp apstiprinātu pirmo LV reģistrāciju un sludinājuma ievietošanu > 21 diena UN
 *   rādījumi abos galos ir zināmi un nav būtiski auguši (citādi īpašnieks ar auto vienkārši brauca).
 * Kods tikai nosauc abus datumus un nedēļas; iemeslu neviens neminē («iemesls datos nav redzams»).
 *
 * Tīrs fails (klients + serveris).
 */
import { lawSentencesOf } from "@/lib/law-text-guards";

export const STANDSTILL_MIN_DAYS = 21;
/** Ilgāks par gadu nav «serviss» - to nosauc nobraukuma tempa anomālijas un datu robi. */
export const STANDSTILL_MAX_DAYS = 365;
const SAME_KM_TOLERANCE = 50;
/** Mazāks kritums ir noapaļots vai novēloti ievadīts rādījums, ne izolēta kļūda. */
const LOW_DROP_MIN_KM = 1_000;
/** Pirms pārdošanas auto drīkst nobraukt līdz apskatei / fotografēšanai. */
const SALE_KM_TOLERANCE = 500;
/** Rādījums «pie datuma» - ne tālāk par tik dienām. */
const NEAR_DATE_DAYS = 30;
/** Pirmspārdošanas sagatavošana jaunam auto (pāris km) nav remonts. */
const MIN_KM = 500;
const DAY_MS = 86_400_000;

export type Standstill = { kind: "service" | "before_sale"; fromDate: string; toDate: string; weeks: number };

function fullDateMs(raw: string): number | null {
  const t = raw.trim();
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

function lvDate(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${d.getUTCFullYear()}`;
}

/** Dīlera rindas datums tajā pašā formātā kā `Standstill.fromDate` («» - nav pilns datums). */
export function standstillDate(raw: string): string {
  const ms = fullDateMs(raw);
  return ms == null ? "" : lvDate(ms);
}

function span(kind: Standstill["kind"], from: number, to: number): Standstill | null {
  const days = Math.round((to - from) / DAY_MS);
  if (days <= STANDSTILL_MIN_DAYS || days > STANDSTILL_MAX_DAYS) return null;
  return { kind, fromDate: lvDate(from), toDate: lvDate(to), weeks: Math.round(days / 7) };
}

type KmPoint = { t: number; km: number };

function kmPoints(rows: readonly { date: string; odometer: string }[]): KmPoint[] {
  return rows
    .map((r) => ({ t: fullDateMs(r.date), km: Number(r.odometer.replace(/\D/g, "")) }))
    .filter((p): p is KmPoint => p.t != null && p.km > 0)
    .sort((a, b) => a.t - b.t || a.km - b.km);
}

/** Cik ierakstu uz priekšu meklē atgriešanos iepriekšējā līmenī. */
const LOW_RECOVERY_LOOKAHEAD = 4;

/**
 * Izolēti zemi rādījumi (29.12: «1 km» un «633 km» starp diviem 65 519 km ierakstiem): pēc tiem nobraukums atgriežas
 * iepriekšējā līmenī. Tie ir ievades kļūdas, ne nobraukums - dīkstāves ķēdi tie nedrīkst pārraut.
 */
function splitIsolatedLows(pts: readonly KmPoint[]): { kept: KmPoint[]; lows: (KmPoint & { nearKm: number })[] } {
  const kept: KmPoint[] = [];
  const lows: (KmPoint & { nearKm: number })[] = [];
  pts.forEach((p, i) => {
    const prev = kept.at(-1);
    if (prev && p.km < prev.km - LOW_DROP_MIN_KM) {
      const back = pts.slice(i + 1, i + 1 + LOW_RECOVERY_LOOKAHEAD).find((x) => x.km >= prev.km - SAME_KM_TOLERANCE);
      if (back) {
        lows.push({ ...p, nearKm: back.km });
        return;
      }
    }
    kept.push(p);
  });
  return { kept, lows };
}

export type OdometerEntryError = { date: string; km: number; nearKm: number };

/** Acīmredzamas ievades kļūdas: izolēts rādījums, kas ir vismaz ~7 reizes mazāks par auto nobraukumu tajā laikā (arī izlaists cipars). */
export function odometerEntryErrors(rows: readonly { date: string; odometer: string }[]): OdometerEntryError[] {
  return splitIsolatedLows(kmPoints(rows)).lows.filter((l) => l.km <= l.nearKm * 0.15).map((l) => ({ date: lvDate(l.t), km: l.km, nearKm: l.nearKm }));
}

/** Vai bez izolētajiem zemajiem rādījumiem nobraukums aug secīgi; pēdējais ieraksts. `null` - nav secīgs. */
export function monotoneLastReading(rows: readonly { date: string; odometer: string }[]): { date: string; km: number } | null {
  const { kept } = splitIsolatedLows(kmPoints(rows));
  for (let i = 1; i < kept.length; i++) if (kept[i]!.km < kept[i - 1]!.km - SAME_KM_TOLERANCE) return null;
  const last = kept.at(-1);
  return last ? { date: lvDate(last.t), km: last.km } : null;
}

export function serviceStandstills(rows: readonly { date: string; odometer: string }[]): Standstill[] {
  const pts = splitIsolatedLows(kmPoints(rows)).kept.filter((p) => p.km >= MIN_KM);
  const out: Standstill[] = [];
  for (let i = 0; i < pts.length - 1; ) {
    // Viss posms ar to pašu nobraukumu ir viena stāvēšana (serviss var ierakstīt vairākus darbus).
    let j = i;
    while (j + 1 < pts.length && Math.abs(pts[j + 1]!.km - pts[i]!.km) <= SAME_KM_TOLERANCE) j += 1;
    const s = j > i ? span("service", pts[i]!.t, pts[j]!.t) : null;
    if (s) out.push(s);
    i = Math.max(j, i + 1);
  }
  return out;
}

/** Tikai ievestam auto ar apstiprinātu LV datumu; citādi periods ir īpašnieka lietošana, ne stāvēšana. */
export function beforeSaleStandstill(input: {
  importedFromLv: string;
  lvFirstRegDate: string;
  lvFirstRegDerived: boolean;
  listingCreated: string;
  /** Datēti rādījumi (arī sludinājuma) - bez tiem nevar zināt, vai auto stāvēja vai ar to brauca. */
  readings: readonly { date: string; km: number }[];
}): Standstill | null {
  if (!input.importedFromLv || input.lvFirstRegDerived) return null;
  const from = fullDateMs(input.lvFirstRegDate);
  const to = fullDateMs(input.listingCreated);
  if (from == null || to == null) return null;
  const pts = input.readings.map((r) => ({ t: fullDateMs(r.date), km: r.km })).filter((p): p is { t: number; km: number } => p.t != null && p.km > 0);
  const near = (t: number) =>
    pts.filter((p) => Math.abs(p.t - t) <= NEAR_DATE_DAYS * DAY_MS).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
  const start = near(from);
  const end = near(to);
  if (!start || !end || start === end || end.t <= start.t || Math.abs(end.km - start.km) > SALE_KM_TOLERANCE) return null;
  return span("before_sale", from, to);
}

export function standstillSentenceLv(s: Standstill): string {
  return s.kind === "service"
    ? `Starp dīlera ierakstiem ${s.fromDate} un ${s.toDate} ir ${s.weeks} nedēļas bez nobraukuma pieauguma; iemesls datos nav redzams.`
    : `Starp pirmo reģistrāciju Latvijā ${s.fromDate} un sludinājumu ${s.toDate} ir ${s.weeks} nedēļas; iemesls datos nav redzams.`;
}

/** Vai tekstā ir abi datumi (pilns datums vai mēnesis.gads) - operators drīkst formulēt citādi. */
export function textMentionsStandstill(text: string, s: Standstill): boolean {
  const has = (d: string) => text.includes(d) || new RegExp(`(?<!\\d)${d.slice(3).replace(".", "\\.")}(?!\\d)`).test(text);
  return has(s.fromDate) && has(s.toDate);
}

const REASON_GUESS_RE = /slēpt\p{L}*|remontē\p{L}*|stāvēj\p{L}*\s+remont|visticamāk|iespējams|acīmredzot/iu;

/** Teikums ar šiem datumiem, kas iemeslu piedomā klāt. */
export function findStandstillReasonGuess(text: string, s: Standstill): string | null {
  return lawSentencesOf(text).find((x) => textMentionsStandstill(x, s) && REASON_GUESS_RE.test(x)) ?? null;
}
