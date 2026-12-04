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

/** Nobraukuma cipari: vispirms formāti ar tūkstošiem, tad 4–7 ciparu vesels skaitlis. */
const ODOMETER_DIGITS =
  String.raw`\d{1,3}(?:\s\d{3})+(?!\d)|\d{1,3}(?:[,.]\d{3})+(?!\d)|\d{4,7}(?!\d)`;

const ODOMETER_TOKEN = new RegExp(
  `(${ODOMETER_DIGITS})\\s*(?:km)?(?:\\s*ServiceVisit)?`,
  "i",
);

const MAX_PLAUSIBLE_ODOMETER_KM = 9_999_999;

function isYearLikeOdometer(km: string): boolean {
  return /^\d{4}$/.test(km) && Number.parseInt(km, 10) >= 1980 && Number.parseInt(km, 10) <= 2100;
}

function isMilesSuffixAfter(fragment: string, indexAfterDigits: number): boolean {
  const tail = fragment.slice(indexAfterDigits).trimStart();
  return /^(?:mi(?:les)?|my|jūdzes?)\b/i.test(tail);
}

function hasExtraDigitsAfter(fragment: string, digitsStart: number, raw: string): boolean {
  const pos = digitsStart + raw.length;
  return /\d/.test(fragment[pos] ?? "");
}

function hasDigitBefore(fragment: string, digitsStart: number): boolean {
  return digitsStart > 0 && /\d/.test(fragment[digitsStart - 1] ?? "");
}

function finalizeOdometerFromRaw(
  raw: string,
  opts?: { fragment?: string; digitsStart?: number; digitsEndIndex?: number },
): string {
  if (opts?.fragment != null && opts.digitsStart != null) {
    if (hasDigitBefore(opts.fragment, opts.digitsStart)) return "";
    if (hasExtraDigitsAfter(opts.fragment, opts.digitsStart, raw)) return "";
  }
  if (opts?.fragment != null && opts.digitsEndIndex != null) {
    if (isMilesSuffixAfter(opts.fragment, opts.digitsEndIndex)) return "";
  }
  const km = normalizeAutoRecordsOdometer(raw);
  if (!km) return "";
  const n = Number.parseInt(km, 10);
  if (!Number.isFinite(n) || n <= 0 || n > MAX_PLAUSIBLE_ODOMETER_KM) return "";
  if (isYearLikeOdometer(km)) return "";
  return km;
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
  const kmExplicit = new RegExp(`(${ODOMETER_DIGITS}|\\d{1,3})\\s*km\\b`, "i");
  const kmMatch = fragment.match(kmExplicit);
  if (kmMatch?.[1] && kmMatch.index != null) {
    return finalizeOdometerFromRaw(kmMatch[1], {
      fragment,
      digitsStart: kmMatch.index,
    });
  }

  const withoutIsoDate = fragment.replace(/^\d{4}-\d{2}-\d{2}\s*[-–—]?\s*/, "");
  const m = withoutIsoDate.match(ODOMETER_TOKEN);
  if (!m?.[1] || m.index == null) return "";
  const digitsEndInWithout = m.index + m[1].length;
  const offset = fragment.length - withoutIsoDate.length;
  return finalizeOdometerFromRaw(m[1], {
    fragment,
    digitsStart: offset + m.index,
    digitsEndIndex: offset + digitsEndInWithout,
  });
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
    String.raw`(\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4})[^\d]{0,160}?(${ODOMETER_DIGITS})\s*(?:km)?(?:\s*ServiceVisit)?`,
    "gi",
  );

  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const dateRaw = m[1] ?? "";
    const tailStart = m.index + dateRaw.length;
    const contextTail = text.slice(tailStart, tailStart + 200);
    const row = rowFromDateKmFragment(dateRaw, contextTail);
    if (!row?.date || !row.odometer) continue;
    const key = `${row.date}|${row.odometer}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}
