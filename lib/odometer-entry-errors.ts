/**
 * 03.12.2026 (Nils): odometra datu IEVADES kļūdu atpazīšana (admin dīlera tabula, vēlāk PDF nobraukuma sadaļa).
 *
 * Tīra funkcija bez atkarībām no UI vai servera. Princips - «ja šaubas, neatzīmē»:
 * - atzīmē tikai IZOLĒTU izlēcēju: viens rādījums nesaskan ar abiem kaimiņiem, bet kaimiņi savā starpā ir loģiski
 *   (nobraukums nesamazinās, saprātīgs km dienā);
 * - NEKAD neatzīmē ilgstošu kritumu, pēc kura rādījumi turpinās no zemākā līmeņa - tā ir reāla korekcija /
 *   manipulācija, ko rāda `classifyOdometerAnomalies` («rollback») un `computeOdometerCorrection` (> 20 000 km);
 * - kritumu, kas atgūstas vēlāk par 183 dienām, neatzīmē (tabula to uzskata par «rollback»);
 * - kritumu valsts maiņas brīdī neatzīmē (Nils 18.11: tā ir manipulācija arī tad, ja vēlāk rādījumi atgūstas);
 * - pirmo / pēdējo rādījumu (tikai viens kaimiņš) atzīmē tikai pie ļoti augstas pārliecības (lieks cipars / x10);
 *   pēdējo rādījumu, kas ir ZEMĀKS par iepriekšējo, neatzīmē nekad (svaigākā korekcija izskatās tieši tā).
 * Nekad neko nedzēš - tikai iezīmē, lēmums operatoram.
 */
import { SMALL_ODOMETER_DROP_MAX_KM } from "@/lib/odometer-small-drop";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { isFutureLvDate } from "@/lib/mileage-future-date";

export type OdometerEntryReading = {
  /** `DD.MM.YYYY`, `MM.YYYY`, `YYYY-MM-DD`, `YYYY-MM`. */
  date: string;
  /** km kā skaitlis vai teksts («103 435»). */
  km: number | string | null | undefined;
  country?: string | null;
  source?: string | null;
};

export type OdometerEntryErrorReason =
  | "missing_digit"
  | "extra_digit"
  | "swapped_digits"
  | "times10"
  | "div10"
  | "zero_km"
  | "future_date"
  | "unrealistic_rate"
  | "outlier";

export type OdometerEntryErrorConfidence = "high" | "medium";

export type OdometerEntryError = {
  /** Indekss ievades masīvā (ne hronoloģiskajā secībā). */
  index: number;
  reason: OdometerEntryErrorReason;
  confidence: OdometerEntryErrorConfidence;
  /** Pareizā vērtība - tikai, ja cipari to nosaka viennozīmīgi (citādi nav, lai neieteiktu nepareizu skaitli). */
  expectedKm?: number;
};

export const ODOMETER_ENTRY_ERROR_REASON_LV: Record<OdometerEntryErrorReason, string> = {
  missing_digit: "trūkst cipara",
  extra_digit: "lieks cipars",
  swapped_digits: "samainīti cipari",
  times10: "10 reizes par lielu",
  div10: "10 reizes par mazu",
  zero_km: "0 km",
  future_date: "nākotnes datums",
  unrealistic_rate: "nereāls km dienā",
  outlier: "nesakrīt ar blakus rādījumiem",
};

export function odometerEntryErrorLabelLv(reason: OdometerEntryErrorReason): string {
  return `Iespējama ievades kļūda: ${ODOMETER_ENTRY_ERROR_REASON_LV[reason]}`;
}

/** Īsais iemesls + ieteiktā vērtība, ja zināma: «trūkst cipara - iespējams 96 120 km». */
export function odometerEntryErrorHintLv(e: Pick<OdometerEntryError, "reason" | "expectedKm">): string {
  const base = ODOMETER_ENTRY_ERROR_REASON_LV[e.reason];
  if (e.expectedKm == null || !Number.isFinite(e.expectedKm)) return base;
  const km = String(Math.round(e.expectedKm)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${base} - iespējams ${km} km`;
}

/** Min. novirze, lai rādījums skaitītos izlēcējs (= `UNIFIED_MILEAGE_ANOMALY_MIN_DROP_KM`). */
export const ODOMETER_ENTRY_MIN_DEVIATION_KM = SMALL_ODOMETER_DROP_MAX_KM;
/** Kaimiņi «loģiski»: nākamais drīkst būt mazliet zemāks (dīlera vizītes atvēršana / aizvēršana, avotu noapaļošana). */
export const ODOMETER_ENTRY_NEIGHBOR_SLACK_KM = 200;
/** Saprātīgs maksimums km dienā (ilgstoši); virs tā - nereāli. */
export const ODOMETER_ENTRY_MAX_KM_PER_DAY = 400;
/** Īsiem intervāliem: līdz tik km var nobraukt vienā braucienā. */
export const ODOMETER_ENTRY_SHORT_TRIP_KM = 3_000;
/** Kritums ar atgūšanos: atgūšanās ne vēlāk kā (= `ISOLATED_MILEAGE_DROP_MAX_RECOVERY_MS`). */
export const ODOMETER_ENTRY_MAX_RECOVERY_DAYS = 183;

const DAY_MS = 24 * 60 * 60 * 1000;

function parseKm(raw: OdometerEntryReading["km"]): number | null {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : null;
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return null;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) ? n : null;
}

function parseDateMs(raw: string): number | null {
  const t = (raw ?? "").trim().replace(/\.$/, "");
  if (!t) return null;
  const ms = parseDotOrIsoDateToMs(t);
  if (ms > 0) return ms;
  const my = t.match(/^(\d{1,2})\.(\d{4})$/) ?? null;
  if (my) {
    const m = Number(my[1]);
    const y = Number(my[2]);
    if (m >= 1 && m <= 12 && y >= 1900 && y <= 2100) return Date.UTC(y, m - 1, 15);
  }
  const ym = t.match(/^(\d{4})-(\d{2})$/);
  if (ym) {
    const y = Number(ym[1]);
    const m = Number(ym[2]);
    if (m >= 1 && m <= 12 && y >= 1900 && y <= 2100) return Date.UTC(y, m - 1, 15);
  }
  return null;
}

function isFutureDate(raw: string, now: Date): boolean {
  const t = (raw ?? "").trim();
  if (isFutureLvDate(t, now)) return true;
  const iso = t.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (!iso) return false;
  const ms = Date.UTC(Number(iso[1]), Number(iso[2]) - 1, iso[3] ? Number(iso[3]) : 1);
  return Number.isFinite(ms) && ms > now.getTime() + DAY_MS;
}

function normCountry(raw: string | null | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

/** Maksimālais saprātīgais nobraukums starp diviem laikiem. */
function maxPlausibleKm(days: number): number {
  return Math.max(ODOMETER_ENTRY_SHORT_TRIP_KM, ODOMETER_ENTRY_MAX_KM_PER_DAY * Math.max(0, days));
}

type Pt = { index: number; km: number; t: number; country: string };

/** Kaimiņi savā starpā loģiski: nesamazinās un saprātīgs km dienā. */
function neighborsConsistent(a: Pt, b: Pt): boolean {
  if (b.km < a.km - ODOMETER_ENTRY_NEIGHBOR_SLACK_KM) return false;
  const days = (b.t - a.t) / DAY_MS;
  return b.km - a.km <= maxPlausibleKm(days);
}

function inRange(v: number, lo: number, hi: number): boolean {
  return v >= lo && v <= hi;
}

/**
 * Ciparu skaidrojums: vai, izlabojot vienu tipisku ievades kļūdu, `km` iekrīt [lo, hi].
 * Secība: trūkst cipara / lieks cipars / samainīti blakus cipari / x10 / ÷10.
 */
export function explainOdometerDigitError(
  km: number,
  lo: number,
  hi: number,
  /** Sagaidāmā vērtība (piem. interpolācija starp kaimiņiem); no vairākiem labojumiem izvēlas tuvāko. */
  target?: number,
): {
  reason: Exclude<OdometerEntryErrorReason, "zero_km" | "future_date" | "unrealistic_rate" | "outlier">;
  expectedKm: number;
  /** Tikai viens iespējamais labojums - drīkst ieteikt konkrētu vērtību. */
  unique: boolean;
} | null {
  if (!(km > 0) || !(hi >= lo)) return null;
  const s = String(km);
  const aim = target != null && Number.isFinite(target) ? target : (lo + hi) / 2;
  let unique = false;
  const pick = (cands: number[]): number | null => {
    const ok = [...new Set(cands.filter((v) => inRange(v, lo, hi)))];
    if (ok.length === 0) return null;
    unique = ok.length === 1;
    return ok.reduce((best, v) => (Math.abs(v - aim) < Math.abs(best - aim) ? v : best));
  };
  // Trūkst cipara: ievieto vienu ciparu jebkurā vietā.
  const missing: number[] = [];
  for (let pos = 0; pos <= s.length; pos++) {
    for (let d = 0; d <= 9; d++) {
      if (pos === 0 && d === 0) continue;
      missing.push(Number(s.slice(0, pos) + String(d) + s.slice(pos)));
    }
  }
  const m = pick(missing);
  if (m != null) return { reason: "missing_digit", expectedKm: m, unique };
  // Lieks cipars: izņem vienu ciparu.
  const extra: number[] = [];
  if (s.length >= 2) {
    for (let pos = 0; pos < s.length; pos++) {
      const rest = s.slice(0, pos) + s.slice(pos + 1);
      if (!rest.startsWith("0")) extra.push(Number(rest));
    }
  }
  const e = pick(extra);
  if (e != null) return { reason: "extra_digit", expectedKm: e, unique };
  // Samainīti blakus cipari.
  const swapped: number[] = [];
  for (let pos = 0; pos + 1 < s.length; pos++) {
    if (s[pos] === s[pos + 1]) continue;
    const sw = s.slice(0, pos) + s[pos + 1] + s[pos] + s.slice(pos + 2);
    if (!sw.startsWith("0")) swapped.push(Number(sw));
  }
  const w = pick(swapped);
  if (w != null) return { reason: "swapped_digits", expectedKm: w, unique };
  // x10 / ÷10 ar 5 % pielaidi (piem. 1 298 765 pret ~124 000).
  const tol = Math.max(hi - lo, hi) * 0.05;
  if (inRange(km / 10, lo - tol, hi + tol)) return { reason: "times10", expectedKm: Math.round(km / 10), unique: true };
  if (inRange(km * 10, lo - tol, hi + tol)) return { reason: "div10", expectedKm: km * 10, unique: true };
  return null;
}

const MAGNITUDE_REASONS = new Set<OdometerEntryErrorReason>(["extra_digit", "times10"]);

/**
 * Atrod iespējamās odometra ievades kļūdas. Ievades secība nav svarīga (kārto pēc datuma).
 * Rādījumi bez datuma vai km netiek vērtēti un nav kaimiņi.
 */
export function detectOdometerEntryErrors(
  readings: readonly OdometerEntryReading[],
  opts: { now?: Date } = {},
): OdometerEntryError[] {
  const now = opts.now ?? new Date();
  const out = new Map<number, OdometerEntryError>();
  const flag = (e: OdometerEntryError) => {
    if (!out.has(e.index)) out.set(e.index, e);
  };

  const all: Pt[] = [];
  readings.forEach((r, index) => {
    const km = parseKm(r.km);
    const t = parseDateMs(r.date ?? "");
    if (km == null || t == null) return;
    all.push({ index, km, t, country: normCountry(r.country) });
  });

  // 1) Nākotnes datums - rādījums nevar būt nākotnē.
  for (const p of all) {
    if (isFutureDate(readings[p.index]!.date ?? "", now)) flag({ index: p.index, reason: "future_date", confidence: "high" });
  }
  // 2) 0 / 1 km, kad agrāk (vai tajā pašā dienā) jau fiksēts reāls nobraukums. Jauna auto 0 km sākumā - nav kļūda.
  for (const p of all) {
    if (p.km > 1 || out.has(p.index)) continue;
    if (all.some((o) => o !== p && o.t <= p.t && o.km > ODOMETER_ENTRY_MIN_DEVIATION_KM)) {
      flag({ index: p.index, reason: "zero_km", confidence: "high" });
    }
  }

  const pts = all
    .filter((p) => !out.has(p.index))
    .sort((a, b) => a.t - b.t || a.index - b.index);

  for (let i = 0; i < pts.length; i++) {
    const c = pts[i]!;
    const p = i > 0 ? pts[i - 1]! : null;
    const n = i + 1 < pts.length ? pts[i + 1]! : null;

    if (p && n) {
      if (!neighborsConsistent(p, n)) continue;
      const lo = p.km - ODOMETER_ENTRY_NEIGHBOR_SLACK_KM;
      const hi = n.km + ODOMETER_ENTRY_NEIGHBOR_SLACK_KM;
      const share = n.t > p.t ? (c.t - p.t) / (n.t - p.t) : 0.5;
      const target = p.km + (n.km - p.km) * Math.min(1, Math.max(0, share));

      // Kritums ar atgūšanos (rādījums zemāks par abiem kaimiņiem).
      if (c.km < p.km - ODOMETER_ENTRY_MIN_DEVIATION_KM) {
        // Valsts maiņas brīdī kritums ir manipulācijas pazīme (Nils 18.11) - neatzīmē.
        if (p.country && c.country && p.country !== c.country) continue;
        // Atgūšanās vēlāk par 183 dienām - nobraukuma tabula to jau uzskata par kritumu («rollback»): neatzīmē.
        const recoveryDays = (n.t - c.t) / DAY_MS;
        if (recoveryDays > ODOMETER_ENTRY_MAX_RECOVERY_DAYS) continue;
        const digit = explainOdometerDigitError(c.km, lo, hi, target);
        if (digit) flag({ index: c.index, reason: digit.reason, confidence: "high", ...(digit.unique ? { expectedKm: digit.expectedKm } : {}) });
        else flag({ index: c.index, reason: "outlier", confidence: "medium" });
        continue;
      }

      // Lēciens uz augšu (rādījums augstāks par abiem kaimiņiem).
      if (c.km > n.km + ODOMETER_ENTRY_MIN_DEVIATION_KM) {
        const days = (c.t - p.t) / DAY_MS;
        const unrealistic = c.km - p.km > maxPlausibleKm(days);
        const digit = explainOdometerDigitError(c.km, lo, hi, target);
        const magnitude = digit != null && MAGNITUDE_REASONS.has(digit.reason) && c.km >= 3 * n.km;
        // Ja lēciens fiziski iespējams un nav kārtas kļūdas - šaubas (var būt reāls kritums pēc tā): neatzīmē.
        if (!unrealistic && !magnitude) continue;
        if (digit) flag({ index: c.index, reason: digit.reason, confidence: "high", ...(digit.unique ? { expectedKm: digit.expectedKm } : {}) });
        else flag({ index: c.index, reason: "unrealistic_rate", confidence: "high" });
      }
      continue;
    }

    // Pirmais rādījums: tikai kārtas kļūda (lieks cipars / x10), ja nākamie divi savā starpā loģiski.
    if (!p && n && i + 2 < pts.length) {
      const n2 = pts[i + 2]!;
      if (!neighborsConsistent(n, n2)) continue;
      if (c.km <= n.km + ODOMETER_ENTRY_MIN_DEVIATION_KM || c.km < 3 * n.km) continue;
      const days = Math.max(0, (n.t - c.t) / DAY_MS);
      const digit = explainOdometerDigitError(c.km, n.km - maxPlausibleKm(days), n.km + ODOMETER_ENTRY_NEIGHBOR_SLACK_KM);
      if (digit && MAGNITUDE_REASONS.has(digit.reason)) {
        flag({ index: c.index, reason: digit.reason, confidence: "high", ...(digit.unique ? { expectedKm: digit.expectedKm } : {}) });
      }
      continue;
    }

    // Pēdējais rādījums: tikai lēciens uz augšu ar kārtas kļūdu un nereālu km dienā. Kritumu neatzīmē nekad.
    if (p && !n && i - 2 >= 0) {
      const p2 = pts[i - 2]!;
      if (!neighborsConsistent(p2, p)) continue;
      if (c.km <= p.km + ODOMETER_ENTRY_MIN_DEVIATION_KM || c.km < 3 * p.km) continue;
      const days = Math.max(0, (c.t - p.t) / DAY_MS);
      if (c.km - p.km <= maxPlausibleKm(days)) continue;
      const digit = explainOdometerDigitError(c.km, p.km - ODOMETER_ENTRY_NEIGHBOR_SLACK_KM, p.km + maxPlausibleKm(days));
      if (digit && MAGNITUDE_REASONS.has(digit.reason)) {
        flag({ index: c.index, reason: digit.reason, confidence: "high", ...(digit.unique ? { expectedKm: digit.expectedKm } : {}) });
      }
    }
  }

  return [...out.values()].sort((a, b) => a.index - b.index);
}
