/**
 * Kanoniskais nobraukuma lasītājs. PROVIN glabā tikai km.
 * Parsētāji (AUTO RECORDS, CarVertical, Mileage history) lieto šo, nevis savus regex.
 */
import { milesToKmRounded } from "@/lib/miles-to-km";

/** Augšējā robeža. 7 cipari paliek, garāks skaitlis nav nobraukums. */
export const MAX_PLAUSIBLE_ODOMETER_KM = 9_999_999;

/**
 * Tūkstoši (atstarpe, komats, punkts) vai 1-7 cipari.
 * Grupas ir pirms īsā `\d{1,7}`, lai "101 500" un "145,200" nav prefikss.
 */
export const ODOMETER_NUMBER_SOURCE =
  String.raw`\d{1,3}(?:[ \u00a0]\d{3})+|\d{1,3}(?:[,.]\d{3})+|\d{1,7}`;

const ODOMETER_NUMBER_RE = new RegExp(
  String.raw`(?<!\d)(${ODOMETER_NUMBER_SOURCE})(?!\d)`,
  "g",
);

const UNIT_RE = /^\s*(miles|mi|my|jūdžes|jūdže|jūdz|km)\b/i;

const EMBEDDED_DATE_RE =
  /\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./]\d{4}/g;

export type ReadOdometerOptions = {
  /** CarVertical: jūdzes pārrēķina uz km. AUTO RECORDS: jūdzes nav km. */
  convertMiles?: boolean;
};

function isMilesUnit(unit: string): boolean {
  return /^(?:miles|mi|my|jūdžes|jūdže|jūdz)$/i.test(unit);
}

function isYearLike(digits: string): boolean {
  if (!/^\d{4}$/.test(digits)) return false;
  const year = Number.parseInt(digits, 10);
  return year >= 1980 && year <= 2100;
}

/** Noņem komatus, atstarpes un „km”. Tā pati uzvedība kā agrākajam AUTO RECORDS normalizētājam. */
export function normalizeOdometerDigits(raw: string): string {
  const t = raw.replace(/\s*km\s*/gi, " ").trim();
  return t.replace(/,/g, "").replace(/\s/g, "").replace(/\D/g, "");
}

function stripEmbeddedDateTokens(fragment: string): string {
  return fragment.replace(EMBEDDED_DATE_RE, " ");
}

/**
 * Pirmais derīgais nobraukums fragmentā, cipari bez atdalītājiem.
 * Tukšs, ja nav skaitļa, ja ir mīnuss, ja gads bez km, ja jūdzes bez pārrēķina, vai ja km > 9999999.
 * 0 km paliek (reģistra starts).
 */
export function readOdometerKm(fragment: string, opts?: ReadOdometerOptions): string {
  const text = stripEmbeddedDateTokens(fragment).replace(/\u00a0/g, " ");
  if (!text.trim()) return "";

  const convertMiles = opts?.convertMiles === true;
  const re = new RegExp(ODOMETER_NUMBER_RE.source, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const rawNum = match[1] ?? "";
    const at = match.index;
    if (at > 0 && (text[at - 1] === "-" || text[at - 1] === "\u2212")) {
      continue;
    }
    const after = text.slice(at + rawNum.length);
    const unitMatch = after.match(UNIT_RE);
    const unit = unitMatch?.[1] ?? "";
    const miles = unit !== "" && isMilesUnit(unit);
    const explicitKm = /^km$/i.test(unit);
    if (miles && !convertMiles) continue;

    const digits = normalizeOdometerDigits(rawNum);
    if (!digits || !/^\d+$/.test(digits)) continue;
    if (isYearLike(digits) && !explicitKm && !miles) continue;

    const parsed = Number(digits);
    if (!Number.isFinite(parsed) || parsed < 0) continue;
    const km = miles ? milesToKmRounded(parsed) : parsed;
    if (km > MAX_PLAUSIBLE_ODOMETER_KM) continue;
    return String(km);
  }
  return "";
}
