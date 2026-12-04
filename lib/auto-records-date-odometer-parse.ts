/**
 * AUTO RECORDS: elastīgi datuma / odometra tokeni no netīra PDF teksta.
 * Nobraukuma cipari nāk no kanoniskā `readOdometerKm`.
 */
import { cleanDateInput, parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import {
  extractCountryFromLocation,
  formatAutoRecordsDateForOutput,
  type AutoRecordsServiceRow,
} from "@/lib/auto-records-paste-parse";
import { normalizeCountryNameLv } from "@/lib/country-names-lv";
import { ODOMETER_NUMBER_SOURCE, readOdometerKm } from "@/lib/odometer-parse";

const DATE_TOKEN =
  /(\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}|\d{1,2}-\d{1,2}-\d{4})/;

const SCAN_DATE = String.raw`\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}`;

const MILES_AFTER_RE = /^\s*(?:miles|mi|my|jūdžes|jūdže|jūdz)\b/i;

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
  const out = formatAutoRecordsDateForOutput(t);
  return parseDotOrIsoDateToMs(out) > 0 ? out : "";
}

export function extractOdometerFromFragment(fragment: string): string {
  return readOdometerKm(fragment);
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
    `(${SCAN_DATE})([^\\d]{0,160}?)(${ODOMETER_NUMBER_SOURCE})(?!\\d)`,
    "gi",
  );

  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const dateRaw = m[1] ?? "";
    const after = text.slice(m.index + m[0].length);
    if (MILES_AFTER_RE.test(after)) {
      if (m.index === re.lastIndex) re.lastIndex += 1;
      continue;
    }
    const tailStart = m.index + dateRaw.length;
    const contextTail = text.slice(tailStart, tailStart + 220);
    const row = rowFromDateKmFragment(dateRaw, contextTail);
    if (row?.date && row.odometer) {
      const key = `${row.date}|${row.odometer}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(row);
      }
    }
    if (m.index === re.lastIndex) re.lastIndex += 1;
  }
  return out;
}
