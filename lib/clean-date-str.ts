/**
 * Šveices / AutoDNA importi bieži lieto dienu `00` (mēnesis bez precīzas dienas, piem. `00.01.2026`).
 * Profesionālam attēlojumam normalizējam uz `01.` (mēneša sākums).
 */

const RIGA_TZ = "Europe/Riga";

/** `00.MM.YYYY` (un tekstā iegultie) → `01.MM.YYYY`. */
export function normalizeUnknownDayDatesInText(s: string): string {
  if (typeof s !== "string" || !s) return typeof s === "string" ? s : "";
  return s.replace(/\b00\.(\d{2}\.\d{4})\b/g, "01.$1");
}

/** Ja datums sākas ar `00.`, aizstāj dienu ar `01.` */
export function cleanDateStr(dateStr: string): string {
  if (typeof dateStr !== "string") return "";
  const t = normalizeUnknownDayDatesInText(dateStr.trim());
  if (t.startsWith("00.")) {
    return `01.${t.substring(3)}`;
  }
  return t;
}

export function cleanDateInput(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return cleanDateStr(raw.trim());
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Vai (gads, mēnesis, diena) ir derīgs kalendāra datums (bez laika). */
export function isValidCalendarYmd(y: number, m: number, d: number): boolean {
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return false;
  if (m < 1 || m > 12 || y < 1900 || y > 2100 || d < 1) return false;
  const days = [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
  return d <= days;
}

function rigaOffsetMs(utcMs: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RIGA_TZ,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Europe/Riga kalendārā `(gads, mēnesis, diena)` no UTC ms. */
export function rigaYmdFromMs(ms: number): { y: number; m: number; d: number } | null {
  if (!Number.isFinite(ms)) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: RIGA_TZ,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const y = get("year");
  const m = get("month");
  const d = get("day");
  if (!y || !m || !d) return null;
  return { y, m, d };
}

export function sameRigaCalendarMonth(a: number, b: number): boolean {
  const ya = rigaYmdFromMs(a);
  const yb = rigaYmdFromMs(b);
  if (!ya || !yb) return false;
  return ya.y === yb.y && ya.m === yb.m;
}

/** Validēts kalendārs → UTC pusnakts (saderība ar nobraukuma/timeline aprēķiniem). */
function utcValidatedMidnightMs(y: number, m: number, d: number): number {
  if (!isValidCalendarYmd(y, m, d)) return 0;
  const ms = Date.UTC(y, m - 1, d);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return 0;
  return ms;
}

/** Kalendārās dienas sākums Europe/Riga. 0, ja datums nederīgs. (Jauniem laukiem; timeline vēl DEBT-003.) */
export function rigaCalendarDayToMs(y: number, m: number, d: number): number {
  if (!isValidCalendarYmd(y, m, d)) return 0;
  const guess = Date.UTC(y, m - 1, d, 0, 0, 0);
  let utc = guess - rigaOffsetMs(guess);
  utc = guess - rigaOffsetMs(utc);
  return Number.isFinite(utc) ? utc : 0;
}

/**
 * DD.MM.YYYY, YYYY-MM-DD → ms (validēts kalendārs, UTC pusnakts).
 * Nederīgs kalendārs → 0; bez Date.parse un bez rollover.
 */
export function parseDotOrIsoDateToMs(raw: unknown): number {
  const t = cleanDateInput(raw);
  if (!t) return 0;
  try {
    const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      return utcValidatedMidnightMs(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    }
    const isoMonth = t.match(/^(\d{4})-(\d{2})$/);
    if (isoMonth) {
      return utcValidatedMidnightMs(Number(isoMonth[1]), Number(isoMonth[2]), 1);
    }
    const lv = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (lv) {
      return utcValidatedMidnightMs(Number(lv[3]), Number(lv[2]), Number(lv[1]));
    }
    return 0;
  } catch {
    return 0;
  }
}

/** Kā `parseDotOrIsoDateToMs`, bet nederīgam — `-Infinity` (nobraukuma kārtošanai). */
export function parseMileageSortTime(raw: unknown): number {
  const ms = parseDotOrIsoDateToMs(raw);
  return ms > 0 ? ms : Number.NEGATIVE_INFINITY;
}