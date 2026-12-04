/**
 * AUTO RECORDS — elastīgi datuma / odometra tokeni no netīra PDF teksta.
 */
import { cleanDateInput } from "@/lib/clean-date-str";
import {
  extractCountryFromLocation,
  formatAutoRecordsDateForOutput,
  normalizeAutoRecordsOdometer,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";
import { normalizeCountryNameLv } from "@/lib/country-names-lv";

const DATE_TOKEN =
  /(\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}|\d{1,2}-\d{1,2}-\d{4})/;

/** Nobraukuma cipari: neļaut `\d{1,3}` nogriezt garāku skaitli (piem. 202 no 2023). */
const ODOMETER_NUMBER = /(?:\d{1,3}(?:[,.]\d{3})*|\d{4,7})(?!\d)/;

const ODOMETER_TOKEN = new RegExp(
  `(${ODOMETER_NUMBER.source})\\s*(?:km)?(?:\\s*ServiceVisit)?`,
  "i",
);

/** 19xx/20xx bez km vienības nav nobraukums (tikai km, ne tkm/mi). */
export function isAutoRecordsYearFalsePositive(km: string, hasExplicitKmUnit: boolean): boolean {
  if (hasExplicitKmUnit) return false;
  if (!/^\d{4}$/.test(km)) return false;
  const year = Number.parseInt(km, 10);
  return year >= 1980 && year <= 2100;
}

export function parseFlexibleDateToken(raw: string): string {
  const t = cleanDateInput(raw);
  if (!t) return "";
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return formatAutoRecordsDateForOutput(t);
  const slash = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    return formatAutoRecordsDateForOutput(`${slash[1]}.${slash[2]}.${slash[3]}`);
  }
  const dash = t.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (dash) {
    return formatAutoRecordsDateForOutput(`${dash[1]}.${dash[2]}.${dash[3]}`);
  }
  return formatAutoRecordsDateForOutput(t);
}

export function extractOdometerFromFragment(fragment: string): string {
  const kmMatch = fragment.match(/([\d]{1,3}(?:[,.]\d{3})*|\d[\d\s]{0,7})\s*km\b/i);
  if (kmMatch?.[1]) {
    const km = normalizeAutoRecordsOdometer(kmMatch[1]);
    if (km) return km;
  }

  const withoutIsoDate = fragment.replace(/^\d{4}-\d{2}-\d{2}\s*[-–—]?\s*/, "");
  const m = withoutIsoDate.match(ODOMETER_TOKEN);
  if (!m?.[1]) return "";
  const km = normalizeAutoRecordsOdometer(m[1]);
  if (!km || km.length < 1) return "";
  if (isAutoRecordsYearFalsePositive(km, /\bkm\b/i.test(m[0] ?? ""))) return "";
  return km;
}

export function findDateInString(s: string): string | null {
  const m = s.match(DATE_TOKEN);
  if (!m?.[1]) return null;
  const d = parseFlexibleDateToken(m[1]);
  return d || null;
}

export function rowFromDateKmFragment(
  dateRaw: string,
  context: string,
): AutoRecordsServiceRow | null {
  const date = parseFlexibleDateToken(dateRaw);
  const odometer = extractOdometerFromFragment(context);
  if (!date || !odometer) return null;
  const country = extractCountryFromLocation(context).replace(/\s+/g, " ").trim();
  return {
    date,
    odometer,
    country: country ? normalizeCountryNameLv(country) : "",
  };
}

/** Globāla skenēšana: datums + km pat pie pielīgušiem tokeniem. */
export function scanAutoRecordsDateOdometerPairs(text: string): AutoRecordsServiceRow[] {
  const out: AutoRecordsServiceRow[] = [];
  const seen = new Set<string>();
  const re = new RegExp(
    `(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[./]\\d{1,2}[./]\\d{4})[^\\d]{0,160}?(${ODOMETER_NUMBER.source})\\s*(?:km)?(?:\\s*ServiceVisit)?`,
    "gi",
  );

  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const dateRaw = m[1] ?? "";
    const kmRaw = m[2] ?? "";
    const kmNorm = normalizeAutoRecordsOdometer(kmRaw);
    if (!kmNorm || isAutoRecordsYearFalsePositive(kmNorm, /\bkm\b/i.test(m[0] ?? ""))) {
      continue;
    }
    const ctx = text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 40);
    const row = rowFromDateKmFragment(dateRaw, `${kmRaw} km ${ctx}`);
    if (!row?.date || !row.odometer) continue;
    const key = `${row.date}|${row.odometer}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}
