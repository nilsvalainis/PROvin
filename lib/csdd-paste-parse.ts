/**
 * CSDD „Smart Paste” — tehniskie pamatdati + apskates datumi (augša) + apvienota nobraukuma tabula.
 */

import {
  buildCsddGluedAxleDefectInDescRe,
  buildCsddGluedAxleDefectRawRe,
} from "@/lib/csdd-defect-code-regex";
import { protectCsddApiFields } from "@/lib/csdd-field-lock";
import { normalizeCountryNameLv } from "@/lib/country-names-lv";
import {
  CSDD_MILEAGE_COUNTRY_LV,
  emptyCsddFields,
  finalizeMileageHistory,
  normalizeOdometerFromPaste,
  type CsddFormFields,
  type CsddMileageRow,
} from "@/lib/admin-source-blocks";
import { parseCsddMileagePairsDense } from "@/lib/csdd-mileage-dense-parse";
import {
  parseOwnerRegistrationFromRaw,
  ownerFirstRegistrationInLatvia,
  parsePreviousRegistrationCountry,
  resolvePrevInspectionBlockFromRaw,
  parseLastTechnicalInspectionHead,
  parseTechnicalInspectionHistory,
  normalizeCsddRawText,
  lvDateToIsoFlexible,
  previousInspectionBlockHasData,
  extractFirstNextInspectionDateIso,
  findMileageDateForOdometer,
  isImplausibleSmokeOpacity,
  looksLikeSmokeOpacity,
  parseCurrentInspectionAboveIeprieksejas,
  sortCsddInspectionRows,
} from "@/lib/csdd-extended-parse";

function lvDateMs(s: string): number {
  const t = String(s ?? "").trim();
  const dot = t.match(/^(\d{2})[./](\d{2})[./](\d{4})/);
  if (dot) return Date.UTC(Number(dot[3]), Number(dot[2]) - 1, Number(dot[1]));
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  return Number.NEGATIVE_INFINITY;
}
import { csddOctaFieldValueFromRaw } from "@/lib/csdd-registry-signals";
import { nextCsddMeasurementsCarry } from "@/lib/csdd-measurements-carry";
import {
  extractRegistryStructuredFields,
  normalizeRoadTaxDisplay,
  parseLvRegistryBasics,
} from "@/lib/client-report-lv-parse";


/** Rindas, pēc kurām „Nākamās / Iepriekšējās apskates datums” vairs nedrīkst ņemt. */
const NEXT_INSPECTION_HEAD_BOUNDARY_RES = [
  /^\s*Iepriekšējās\s+apskates\s+dati\b/i,
  /^\s*Nobraukuma\s+vēsture/i,
  /^\s*Nobraukums\s+ārvalst/i,
];

function sliceTextBeforeNextInspectionHeadBoundary(text: string): string {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i];
    if (!L.trim()) continue;
    for (const re of NEXT_INSPECTION_HEAD_BOUNDARY_RES) {
      if (re.test(L)) return lines.slice(0, i).join("\n");
    }
  }
  return text;
}

function extractNextInspectionDateIsoFromHead(headText: string): string | null {
  const lines = headText.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/Nākamās\s+apskates\s+datums\s*:\s*(.+)$/i);
    if (!m?.[1]) continue;
    const rest = m[1].trim();
    const dm = rest.match(/\d{2}\.\d{2}\.\d{4}/);
    if (dm) {
      const iso = lvDateToIso(dm[0]);
      return iso || null;
    }
    const isoM = rest.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoM) return `${isoM[1]}-${isoM[2]}-${isoM[3]}`;
  }
  return null;
}

export function isLikelyStructuredCsddPaste(rawText: string): boolean {
  if (rawText.length > 200) return true;
  return (
    /\bIepriekšējās\s+reģistrācijas\s+valsts\b/i.test(rawText) ||
    /\bIepriekšējās\s+apskates\s+dati\b/i.test(rawText) ||
    /\bNobraukuma\s+vēsture/i.test(rawText) ||
    /\bNobraukums\s+ārvalst/i.test(rawText) ||
    /\bTehniskie\s+dati\b/i.test(rawText) ||
    /\bTehnisko\s+apskašu\s+vēsture/i.test(rawText) ||
    /\bDetalizētais\s+vērtējums/i.test(rawText) ||
    /\bTransportlīdzekļa\s+reģistrācija/i.test(rawText) ||
    /\bMarka\s*,\s*modelis\b/i.test(rawText)
  );
}

/** DD.MM.GGGG → YYYY-MM-DD (HTML date input). */
export function lvDateToIso(lv: string): string {
  const t = lv.trim();
  const m = t.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return "";
  const [, d, mo, y] = m;
  return `${y}-${mo}-${d}`;
}

/** CSDD datuma teksts → YYYY-MM-DD, ja iespējams. */
function looseLvDateToIso(s: string): string {
  const t = s.trim();
  const strict = lvDateToIso(t);
  if (strict) return strict;
  const m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += y < 50 ? 2000 : 1900;
    const d = m[1].padStart(2, "0");
    const mo = m[2].padStart(2, "0");
    return `${y}-${mo}-${d}`;
  }
  const isoL = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoL) return `${isoL[1]}-${isoL[2]}-${isoL[3]}`;
  return "";
}

function sameCsddDay(a: string, b: string): boolean {
  const ia = looseLvDateToIso(a);
  const ib = looseLvDateToIso(b);
  return Boolean(ia) && ia === ib;
}

/**
 * Tehniskie lauki no ielīmēta CSDD teksta (atslēga:vērtība, TAB, regex).
 * Nākamās apskates datums paste laikā tiek ņemts no dokumenta augšas; iepriekšējās — no LV nobraukuma tabulas (applyCsddPasteToForm).
 */
export function parseCsddTechnicalFields(
  raw: string,
): Omit<
  CsddFormFields,
  | "rawUnprocessedData"
  | "mileageHistory"
  | "nextInspectionDate"
  | "prevInspectionDate"
  | "technicalInspectionHistory"
  | "ownerRegistrationEvents"
  | "ownerCountLatvia"
  | "prevInspectionBlock"
  | "prevInspectionWarnings"
  | "technicalInspectionWarnings"
  | "photos"
  | "photoGroups"
  | "electricPowerKw"
  | "electricPowerKw2"
  | "cocCategory"
  | "cocType"
  | "cocApprovalNumber"
  | "cocVariant"
  | "cocVersion"
  | "insuranceValidUntil"
> {
  const st = extractRegistryStructuredFields(raw);
  const basics = parseLvRegistryBasics(raw);

  const makeModel = (st.makeModel ?? basics.markModel ?? "").trim();

  let registrationNumber = (st.plateNumber ?? basics.regNr ?? "").trim();
  const regPlateM = raw.match(
    /Reģistrācijas\s+numurs:\s*([A-ZĀČĒĢĪĶĻŅŠŪŽ0-9\-]+?)(?=Pirmās|$)/i,
  );
  if (regPlateM?.[1]) {
    registrationNumber = regPlateM[1].replace(/\s+/g, "").trim();
  } else {
    const regInline = raw.match(
      /Reģistrācijas\s+numurs\s+([A-ZĀČĒĢĪĶĻŅŠŪŽ0-9\-]{2,12})(?=\s*(?:\r?\n|Statuss|Pilna|Marka|$))/im,
    );
    if (regInline?.[1]) {
      registrationNumber = regInline[1].replace(/\s+/g, "").trim();
    } else {
      const regEnd = raw.match(
        /Reģistrācijas\s+numurs:\s*([-A-ZĀČĒĢĪĶĻŅŠŪŽ0-9]+)\s*$/im,
      );
      if (regEnd?.[1]) registrationNumber = regEnd[1].trim();
    }
  }

  const firstRegLatviaSrc = st.firstRegLatvia ?? basics.firstRegLatvia;
  const firstRegistrationLatvia = firstRegLatviaSrc
    ? looseLvDateToIso(firstRegLatviaSrc) || firstRegLatviaSrc.trim()
    : "";
  const firstRegSrc = st.firstReg ?? basics.firstReg;
  let firstRegistration = firstRegSrc
    ? looseLvDateToIso(firstRegSrc) || firstRegSrc.trim()
    : "";
  // „Pirmā reģistrācija Latvijā” nekad neaizpilda pasaules pirmo reģistrāciju.
  if (firstRegistration && firstRegistrationLatvia && sameCsddDay(firstRegistration, firstRegistrationLatvia)) {
    firstRegistration = "";
  }

  let engineDisplacementCm3 = (st.engineDisplacementCm3 ?? "").trim();
  if (!engineDisplacementCm3) {
    const m = raw.match(/motora\s+tilpums\s*[:\s]*([\d\s.,]+)\s*(?:cm³|cm3|kub\.?\s*cm)/i);
    if (m) engineDisplacementCm3 = m[1].replace(/\s+/g, "").replace(",", ".");
  }

  let enginePowerKw = (st.enginePower ?? basics.powerKw ?? "").trim();
  const kwExplicit = raw.match(
    /Motora\s+maksimāl[āa]\s+jauda\s*\(\s*kW\s*\)\s*:\s*(\d+)/i,
  );
  const kwLookbehind = raw.match(
    /(?<=Motora\s+maksimāl[āa]\s+jauda\s*\(\s*kW\s*\)\s*:\s*)(\d+)/i,
  );
  if (kwExplicit?.[1]) {
    enginePowerKw = kwExplicit[1];
  } else if (kwLookbehind?.[1]) {
    enginePowerKw = kwLookbehind[1];
  }
  const fuelType = (st.fuelType ?? "").trim();
  const emissionStandard = (st.euroStandard ?? basics.euro ?? "").trim();

  let grossMassKg = (st.grossWeight ?? basics.grossMassKg ?? "").trim();
  if (grossMassKg) grossMassKg = grossMassKg.replace(/\s+/g, " ");

  let curbMassKg = (st.curbWeight ?? basics.curbWeightKg ?? "").trim();
  if (curbMassKg) curbMassKg = curbMassKg.replace(/\s+/g, " ");

  let roadTaxEur = st.roadTax ?? basics.roadTaxEur;
  roadTaxEur = roadTaxEur ? normalizeRoadTaxDisplay(roadTaxEur) : "";

  const registrationStatus = (st.status ?? "").trim();

  let opacityCoefficient = (st.smokeOpacity ?? basics.smokeOpacity ?? "").trim();
  if (opacityCoefficient) opacityCoefficient = opacityCoefficient.replace(/\s+/g, " ").slice(0, 80);
  /** Daļiņu skaits (>= 50) nav dūmainība - to rāda „Atgāzu cietās daļiņas”. */
  if (opacityCoefficient && isImplausibleSmokeOpacity(opacityCoefficient)) opacityCoefficient = "";
  /** Tukšai e.csdd vērtībai nedrīkst palikt nākamās rindas/sadaļas teksts. */
  if (opacityCoefficient && !/^\d/.test(opacityCoefficient)) opacityCoefficient = "";

  let particulateMatter = (st.particulateMatter ?? "").trim();
  if (!particulateMatter) {
    const m = raw.match(
      /(?:atgāzu\s+)?cietās\s+daļiņas(?:\s*\([^)]*\))?\s*:?\s*([0-9][\d\s]*)/i,
    );
    if (m) particulateMatter = m[1].replace(/\s+/g, "").slice(0, 120);
  }

  const previousRegistrationCountry = parsePreviousRegistrationCountry(raw);

  let vehicleType = (st.vehicleType ?? "").trim();
  if (!vehicleType) {
    const m = raw.match(/Transportlīdzekļa\s+veids\s*:?\s*([^\n]+)/i);
    if (m?.[1]) vehicleType = m[1].replace(/\s+/g, " ").trim();
  }

  let seatCount = (st.seatCount ?? "").trim();
  if (!seatCount) {
    const m = raw.match(/Sēdvietu\s+skaits\s*:?\s*(\d+)/i);
    if (m?.[1]) seatCount = m[1];
  } else {
    const n = seatCount.match(/\d+/);
    if (n) seatCount = n[0];
  }

  const { vin, modelYear, color } = parseCsddIdentityFromRaw(raw);

  return {
    makeModel,
    registrationNumber,
    vin,
    modelYear,
    color,
    firstRegistration,
    firstRegistrationLatvia,
    engineDisplacementCm3,
    enginePowerKw,
    fuelType,
    emissionStandard,
    vehicleType,
    grossMassKg,
    curbMassKg,
    seatCount,
    roadTaxEur,
    registrationStatus,
    opacityCoefficient,
    particulateMatter,
    previousRegistrationCountry,
    comments: "",
    aiContextRaw: "",
  };
}

/**
 * VIN, izlaiduma gads un krāsa no CSDD izdrukas / PDF teksta
 * („VIN TMB…”, „VIN: TMB…”, „Izlaiduma gads 2022”, „Krāsa: Pelēka”).
 */
export function parseCsddIdentityFromRaw(raw: string): { vin: string; modelYear: string; color: string } {
  let vin = "";
  const vinM = raw.match(/(?:^|[\s\t])VIN(?:\s+kods)?\s*[:\t ]\s*([A-HJ-NPR-Z0-9]{17})(?![A-Z0-9])/im);
  if (vinM?.[1]) vin = vinM[1].toUpperCase();

  let modelYear = "";
  const yM = raw.match(/(?:Izlaiduma|Izgatavošanas)\s+gads\s*[:\t ]\s*((?:19|20)\d{2})\b/i);
  if (yM?.[1]) modelYear = yM[1];

  let color = "";
  const cM = raw.match(/(?:^|\n)\s*Krāsa\s*[:\t ]\s*([A-Za-zĀČĒĢĪĶĻŅŠŪŽāčēģīķļņšūž][^\n\t]{0,40})/i);
  if (cM?.[1]) color = cM[1].replace(/\s+/g, " ").trim();

  return { vin, modelYear, color };
}

function isCsddSectionHeaderLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  return (
    /^Nobraukuma\s+vēsture/i.test(t) ||
    /^Nobraukums\s+ārvalst/i.test(t) ||
    /^Tehniskie\s+dati/i.test(t) ||
    /^Detalizētais\s+vērtējums/i.test(t) ||
    /^Novērtējums\s*:/i.test(t) ||
    /^Iepriekšējās\s+apskates\s+dati\b/i.test(t) ||
    /^Tehnisko\s+apska[šs]u\s+vēsture/i.test(t) ||
    /^Ceļa\s+nodoklis/i.test(t) ||
    /^Marka\s*,\s*modelis/i.test(t) ||
    /^Pirmās\s+reģistrācijas/i.test(t)
  );
}

function looksLikeSectionHeader(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (/Nobraukuma\s+vēsture/i.test(t)) return false;
  if (isCsddSectionHeaderLine(line)) return true;
  if (/^(Tehniskie dati|Ceļa nodoklis)/i.test(t)) return true;
  return false;
}

/** Ārvalstu bloka iekšienē — LV sadaļas sākums jāpārtrauc pirms mēģinājuma parsēt rindu kā ārvalstu. */
function isNobraukumaVestureHeaderLine(line: string): boolean {
  return /Nobraukuma\s+vēsture/i.test(line.trim());
}

function pushLvRow(rows: CsddMileageRow[], date: string, odometerRaw: string): void {
  rows.push({
    date,
    odometer: normalizeOdometerFromPaste(odometerRaw),
    country: CSDD_MILEAGE_COUNTRY_LV,
  });
}

/**
 * „Nobraukuma vēsture LV” — viss fails, jebkāda bloku secība; var būt vairāki LV bloki.
 */
export function parseMileageHistoryLvBlock(text: string): CsddMileageRow[] {
  const lines = text.split(/\r?\n/);
  const rows: CsddMileageRow[] = [];

  let i = 0;
  while (i < lines.length) {
    if (/Nobraukuma\s+vēsture(?:\s+LV)?/i.test(lines[i])) {
      i++;
      while (i < lines.length) {
        const L0 = lines[i].trim();
        if (!L0) {
          i++;
          continue;
        }
        if (/^\s*(datums|odometrs|nobraukums)\b/i.test(L0)) {
          i++;
          continue;
        }
        if (looksLikeSectionHeader(L0) && !/^\d{2}\.\d{2}\.\d{4}/.test(L0)) break;

        const L = L0;
        const tabs = L.split("\t").map((c) => c.trim());
        if (tabs.length >= 2 && /^\d{2}\.\d{2}\.\d{4}$/.test(tabs[0])) {
          pushLvRow(rows, tabs[0], tabs[1] ?? "");
          i++;
          continue;
        }
        const sp = L.split(/\s+/).filter(Boolean);
        if (sp.length >= 2 && /^\d{2}\.\d{2}\.\d{4}$/.test(sp[0])) {
          pushLvRow(rows, sp[0], sp[1] ?? "");
          i++;
          continue;
        }
        const kmFirstDash = L.match(/^(\d[\d\s]*)\s*[-–—]\s*(\d{2}\.\d{2}\.\d{4})$/);
        if (kmFirstDash?.[1] && kmFirstDash[2]) {
          pushLvRow(rows, kmFirstDash[2], kmFirstDash[1]);
          i++;
          continue;
        }
        break;
      }
      continue;
    }
    i++;
  }
  return rows;
}

/**
 * Ārvalstu rinda pēc normalizētas rindas. Grupas: 1 = datums, 2 = odometrs, 3 = visa atlikusī valsts (bez vārdnīcas validācijas).
 * `\s` aptver tabus; 3. grupa ir `.+` — saglabā LIELAJUS burtus un jebkuru CSDD tekstu.
 */
const ABROAD_LINE_REGEX =
  /^(\d{2}\.\d{2}\.\d{4})\s+(\d+)(?:\s*km)?\s+(.+)$/iu;

/**
 * NBSP/BOM noņemšana + tikai atstarpju apkopošana starp CIPARIEM (piem. „161 524” → „161524”).
 * Nav globālas „visas \s+ → viena atstarpe”, lai nesaplūstu struktūra starp odometru / „km” / valsti.
 */
function collapseSpacesBetweenDigits(s: string): string {
  let out = s;
  let prev = out;
  do {
    prev = out;
    out = out.replace(/(\d)\s+(?=\d)/g, "$1");
  } while (out !== prev);
  return out;
}

function normalizeMileageLineForAbroadRegex(line: string): string {
  return collapseSpacesBetweenDigits(line.replace(/[\u00A0\uFEFF]/g, " ").trim());
}

function parseAbroadSpaceLine(sp: string[]): {
  date: string;
  odometer: string;
  country: string;
} | null {
  if (sp.length < 2 || !/^\d{2}\.\d{2}\.\d{4}$/.test(sp[0] ?? "")) return null;
  const date = sp[0]!;
  const odometer = normalizeOdometerFromPaste(sp[1] ?? "");
  if (sp.length === 2) return { date, odometer, country: "" };
  if (sp[2]!.toLowerCase() === "km") {
    if (sp.length >= 4) {
      return { date, odometer, country: normalizeCountryNameLv(sp.slice(3).join(" ").trim()) };
    }
    return { date, odometer, country: "" };
  }
  return { date, odometer, country: normalizeCountryNameLv(sp.slice(2).join(" ").trim()) };
}

/**
 * „Nobraukums ārvalstīs” — viss fails, jebkāda secība pret LV; var būt vairāki ārvalstu bloki.
 */
export function parseMileageAbroadBlock(text: string): CsddMileageRow[] {
  const lines = text.split(/\r?\n/);
  const rows: CsddMileageRow[] = [];

  let i = 0;
  while (i < lines.length) {
    if (/Nobraukums\s+ārvalstīs/i.test(lines[i])) {
      i++;
      while (i < lines.length) {
        const L0 = lines[i].trim();
        if (!L0) {
          i++;
          continue;
        }
        if (isNobraukumaVestureHeaderLine(L0)) break;
        if (/^\s*(datums|odometrs|avots|valsts|nobraukums)\b/i.test(L0)) {
          i++;
          continue;
        }
        if (looksLikeSectionHeader(L0) && !/^\d{2}\.\d{2}\.\d{4}/.test(L0)) break;

        const L = normalizeMileageLineForAbroadRegex(L0);

        const match = L.match(ABROAD_LINE_REGEX);
        if (match) {
          const date = match[1] ?? "";
          const odometerRaw = match[2] ?? "";
          const country = match[3] != null && match[3] !== "" ? match[3].trim() : "";
          rows.push({
            date,
            odometer: normalizeOdometerFromPaste(odometerRaw),
            country: normalizeCountryNameLv(country),
          });
          i++;
          continue;
        }

        const tabs = L0.split("\t").map((c) => c.trim());
        if (tabs.length >= 2 && /^\d{2}\.\d{2}\.\d{4}$/.test(tabs[0])) {
          const country =
            tabs.length >= 3 ? tabs.slice(2).join(" ").trim() : "";
          rows.push({
            date: tabs[0],
            odometer: normalizeOdometerFromPaste(tabs[1] ?? ""),
            country,
          });
          i++;
          continue;
        }
        const sp = L.split(/\s+/).filter(Boolean);
        const fromSp = parseAbroadSpaceLine(sp);
        if (fromSp) {
          rows.push({
            date: fromSp.date,
            odometer: fromSp.odometer,
            country: fromSp.country,
          });
          i++;
          continue;
        }
        break;
      }
      continue;
    }
    i++;
  }
  return rows;
}

export type CsddPasteParseResult = {
  mileageHistory: CsddMileageRow[];
  nextInspectionIso: string | null;
  /** Iepriekšējās apskates datums — no „Nobraukuma vēsture LV” pirmās (augšējās) rindas. */
  prevInspectionIso: string | null;
};

/** Iepriekšējās apskates datums = pirmās rindas datums LV nobraukuma tabulā (CSDD augšā). */
function extractPrevInspectionIsoFromLvFirstRow(raw: string): string | null {
  const lv = parseMileageHistoryLvBlock(raw);
  const d = lv[0]?.date?.trim();
  if (!d) return null;
  const iso = looseLvDateToIso(d);
  return iso || null;
}

export function parseCsddPaste(raw: string): CsddPasteParseResult {
  const fromLvBlock = parseMileageHistoryLvBlock(raw);
  const fromDense = parseCsddMileagePairsDense(raw);
  const lvSource =
    fromLvBlock.length >= fromDense.length ? fromLvBlock : fromDense.length > 0 ? fromDense : fromLvBlock;
  const lvRecords: CsddMileageRow[] = lvSource.map((row) => ({
    date: row.date,
    odometer: row.odometer,
    country: row.country?.trim() || CSDD_MILEAGE_COUNTRY_LV,
  }));
  const foreignRecords = parseMileageAbroadBlock(raw);
  const totalMileage = [...lvRecords, ...foreignRecords];
  const mileageHistory = finalizeMileageHistory(totalMileage);
  const headForDates = sliceTextBeforeNextInspectionHeadBoundary(raw);
  const nextInspectionIso = extractNextInspectionDateIsoFromHead(headForDates);
  const prevInspectionIso = extractPrevInspectionIsoFromLvFirstRow(raw);
  return {
    mileageHistory,
    nextInspectionIso,
    prevInspectionIso,
  };
}

/**
 * Katrs raw lauka mainījums: forma tiek atiestatīta uz parsēto (tīrīšana no vecajiem laukiem).
 */
export function applyCsddPasteToForm(
  current: CsddFormFields,
  rawText: string,
  parsed: CsddPasteParseResult,
): CsddFormFields {
  const normalizedRaw = normalizeCsddRawText(rawText);
  const tech = parseCsddTechnicalFields(normalizedRaw);
  const ownerReg = parseOwnerRegistrationFromRaw(normalizedRaw);
  const technicalInspectionHistory = parseTechnicalInspectionHistory(normalizedRaw);
  const prevInspectionBlock = resolvePrevInspectionBlockFromRaw(normalizedRaw);
  const lastTaHead = parseLastTechnicalInspectionHead(normalizedRaw);

  let nextInspectionDate = "";
  const firstNextIso = extractFirstNextInspectionDateIso(normalizedRaw);
  if (firstNextIso) {
    nextInspectionDate = firstNextIso;
  } else if (parsed.nextInspectionIso) {
    nextInspectionDate = parsed.nextInspectionIso;
  } else if (!isLikelyStructuredCsddPaste(normalizedRaw)) {
    nextInspectionDate = current.nextInspectionDate;
  }

  const firstLv = ownerFirstRegistrationInLatvia(ownerReg.events);
  const firstLvIso = firstLv?.date ? lvDateToIsoFlexible(firstLv.date) || firstLv.date : "";
  const firstRegistrationLatvia = tech.firstRegistrationLatvia.trim() || firstLvIso;
  // „Pirmā reģistrācija Latvijā” nekad neaizpilda pasaules pirmo reģistrāciju.
  let firstRegistration = tech.firstRegistration.trim();
  if (firstRegistration && firstRegistrationLatvia && sameCsddDay(firstRegistration, firstRegistrationLatvia)) {
    firstRegistration = "";
  }

  let prevInspectionDate = "";
  if (lastTaHead?.date) {
    const iso = lvDateToIsoFlexible(lastTaHead.date);
    if (iso) prevInspectionDate = iso;
  }
  if (!prevInspectionDate) {
    const iepRow = technicalInspectionHistory[0];
    if (iepRow?.date.trim()) {
      const iso = lvDateToIsoFlexible(iepRow.date);
      if (iso) prevInspectionDate = iso;
    }
  }
  if (!prevInspectionDate && parsed.prevInspectionIso) {
    prevInspectionDate = parsed.prevInspectionIso;
  } else if (!prevInspectionDate && !isLikelyStructuredCsddPaste(normalizedRaw)) {
    prevInspectionDate = current.prevInspectionDate;
  }

  let opacityCoefficient = tech.opacityCoefficient;
  const prevSmoke = prevInspectionBlock.smokeCoefficient.trim();
  // Jaunākās apskates dūmainība: bloks, citādi jaunākā vēstures rinda ar vērtību (rindu teksts var saturēt vairākas
  // «Dūmainības koeficients» rindas - pēdējā tekstā ir VECĀKĀ).
  const newestHistorySmoke =
    technicalInspectionHistory.map((r) => r.smokeCoefficient.trim()).find((v) => v && looksLikeSmokeOpacity(v)) ?? "";
  if (prevSmoke && looksLikeSmokeOpacity(prevSmoke)) {
    opacityCoefficient = prevSmoke;
  } else if (newestHistorySmoke) {
    opacityCoefficient = newestHistorySmoke;
  }

  let mileageHistory = parsed.mileageHistory;
  const detailedOdometer = prevInspectionBlock.odometer.trim();
  const detailedDate =
    prevInspectionBlock.inspectionDateText.trim() ||
    (detailedOdometer ? findMileageDateForOdometer(normalizedRaw, detailedOdometer) : "");
  if (detailedOdometer && detailedDate) {
    const exists = mileageHistory.some(
      (r) => r.odometer === detailedOdometer && r.date === detailedDate,
    );
    if (!exists) {
      mileageHistory = finalizeMileageHistory([
        ...mileageHistory,
        {
          date: detailedDate,
          odometer: detailedOdometer,
          country: CSDD_MILEAGE_COUNTRY_LV,
        },
      ]);
    }
  }

  if (lastTaHead?.odometer && lastTaHead.date) {
    const exists = mileageHistory.some(
      (r) => r.odometer === lastTaHead.odometer && r.date === lastTaHead.date,
    );
    if (!exists) {
      mileageHistory = finalizeMileageHistory([
        ...mileageHistory,
        {
          date: lastTaHead.date,
          odometer: lastTaHead.odometer,
          country: CSDD_MILEAGE_COUNTRY_LV,
        },
      ]);
    }
  }

  // `tech` satur tukšus `comments` / `aiContextRaw` - tie pieder operatoram, ne parserim.
  const { comments: _techComments, aiContextRaw: _techAi, ...techFields } = tech;
  void _techComments;
  void _techAi;
  const parsedScalars: Partial<CsddFormFields> = {
    ...techFields,
    firstRegistration,
    firstRegistrationLatvia,
    opacityCoefficient,
    ownerCountLatvia: ownerReg.ownerCount,
    nextInspectionDate,
    prevInspectionDate,
    // e.csdd „Civiltiesiskā apdrošināšana”: beigu datums vai „Nav” (API vērtību sargā protectCsddApiFields).
    insuranceValidUntil: csddOctaFieldValueFromRaw(normalizedRaw),
  };

  const base: CsddFormFields = { ...emptyCsddFields(), ...current };
  const merged: CsddFormFields = {
    ...base,
    ownerRegistrationEvents: ownerReg.events,
    technicalInspectionHistory,
    prevInspectionBlock,
    rawUnprocessedData: rawText,
    mileageHistory,
    prevInspectionWarnings: current.prevInspectionWarnings ?? [],
    technicalInspectionWarnings: current.technicalInspectionWarnings ?? [],
    comments: current.comments ?? "",
    aiContextRaw: current.aiContextRaw ?? "",
    photos: current.photos ?? [],
    photoGroups: current.photoGroups ?? [],
  };
  // Tukša RAW vērtība neiztukšo jau aizpildītu lauku (piem. no API vai iepriekšējā PDF).
  for (const [key, value] of Object.entries(parsedScalars) as [keyof CsddFormFields, unknown][]) {
    const v = typeof value === "string" ? value : "";
    if (v.trim()) (merged[key] as string) = v;
  }
  return protectCsddApiFields(current, merged, "raw");
}

/** Salipis defekta kods ar ass numuru: normalizētā tekstā „5.3.3. 1 2. tilts.”. */
const GLUED_AXLE_DEFECT_RE = buildCsddGluedAxleDefectRawRe();
/** Tas pats kods, kas vecajā parsēšanā palicis iepriekšējā defekta aprakstā. */
const GLUED_AXLE_DEFECT_IN_DESC_RE = buildCsddGluedAxleDefectInDescRe();

/** Backfill / zelta testiem: vai aprakstā ir salipis ass numurs ar kodu. */
export function hasGluedAxleDefectInDescription(description: string): boolean {
  return GLUED_AXLE_DEFECT_IN_DESC_RE.test(description);
}

/** Backfill / zelta testiem: vai normalizētajā RAW ir salipis ass numurs (kā `GLUED_AXLE_DEFECT_RE`). */
export function hasGluedAxleDefectInNormalizedRaw(rawUnprocessed: string): boolean {
  const raw = normalizeCsddRawText(rawUnprocessed);
  return GLUED_AXLE_DEFECT_RE.test(raw);
}

function countDefects(rows: readonly { defects?: unknown[] }[]): number {
  return rows.reduce((n, r) => n + (r.defects?.length ?? 0), 0);
}

/** Aizpilda jaunos laukus no jau saglabātā raw (piem. pēc deploy vai migrācijas). */
export function backfillCsddExtendedFromRaw(csdd: CsddFormFields): CsddFormFields {
  const raw = normalizeCsddRawText(csdd.rawUnprocessedData ?? "");
  if (!raw) return csdd;

  const country = parsePreviousRegistrationCountry(raw);
  const ownerReg = parseOwnerRegistrationFromRaw(raw);
  const ta = parseTechnicalInspectionHistory(raw);
  const prevBlock = resolvePrevInspectionBlockFromRaw(raw);

  const patch: Partial<CsddFormFields> = {};
  if (!csdd.previousRegistrationCountry.trim() && country) {
    patch.previousRegistrationCountry = country;
  }
  if (!csdd.ownerCountLatvia.trim() && ownerReg.ownerCount) {
    patch.ownerCountLatvia = ownerReg.ownerCount;
  }
  if (!(csdd.ownerRegistrationEvents ?? []).some((e) => e.date.trim()) && ownerReg.events.length > 0) {
    patch.ownerRegistrationEvents = ownerReg.events;
  }
  if (!csdd.firstRegistrationLatvia.trim()) {
    const firstLv = ownerFirstRegistrationInLatvia(ownerReg.events);
    if (firstLv?.date) patch.firstRegistrationLatvia = lvDateToIsoFlexible(firstLv.date) || firstLv.date;
  }
  if (!(csdd.technicalInspectionHistory ?? []).some((r) => r.date.trim()) && ta.length > 0) {
    patch.technicalInspectionHistory = ta;
  } else if (
    // Vecā parsēšana salipušu kodu („5.3.3.12. tilts.”) pievienoja iepriekšējam defektam - pārlasām no RAW.
    GLUED_AXLE_DEFECT_RE.test(raw) &&
    ta.length === (csdd.technicalInspectionHistory ?? []).length &&
    countDefects(ta) > countDefects(csdd.technicalInspectionHistory ?? []) &&
    (csdd.technicalInspectionHistory ?? []).some((r) =>
      (r.defects ?? []).some((d) => GLUED_AXLE_DEFECT_IN_DESC_RE.test(d.description)),
    )
  ) {
    patch.technicalInspectionHistory = ta;
  } else if (
    ta.length > 0 &&
    !(csdd.technicalInspectionHistory ?? []).some((r) => (r.defects?.length ?? 0) > 0) &&
    ta.some((r) => (r.defects?.length ?? 0) > 0)
  ) {
    patch.technicalInspectionHistory = ta;
  }

  // Vecais e.csdd formāts: «Tehniskie dati» galva = jaunākā apskate (piem. atkārtotā pārbaude), ko agrāk neparsēja.
  // Saglabātajā vēsturē tās nav -> pievieno (tikai jaunāku par visām esošajām) un pārceļ «Iepriekšējās apskates datums».
  const current = parseCurrentInspectionAboveIeprieksejas(raw);
  const storedTa = patch.technicalInspectionHistory ?? csdd.technicalInspectionHistory ?? [];
  if (current && storedTa.some((r) => r.date.trim())) {
    const curMs = lvDateMs(current.row.date);
    const known = storedTa.some((r) => lvDateMs(r.date) === curMs);
    const newerThanAll = storedTa.every((r) => !r.date.trim() || lvDateMs(r.date) < curMs);
    if (!known && newerThanAll) {
      patch.technicalInspectionHistory = sortCsddInspectionRows([current.row, ...storedTa]);
    }
    const inHistory = known || newerThanAll;
    const prevIso = String(csdd.prevInspectionDate ?? "").trim();
    if (inHistory && (!prevIso || lvDateMs(prevIso) < curMs)) {
      const iso = lvDateToIsoFlexible(current.row.date);
      if (iso) patch.prevInspectionDate = iso;
    }
  }

  const tech = parseCsddTechnicalFields(raw);
  if (!csdd.vehicleType.trim() && tech.vehicleType.trim()) {
    patch.vehicleType = tech.vehicleType;
  }
  if (!csdd.seatCount.trim() && tech.seatCount.trim()) {
    patch.seatCount = tech.seatCount;
  }
  if (!String(csdd.vin ?? "").trim() && tech.vin.trim()) patch.vin = tech.vin;
  if (!String(csdd.modelYear ?? "").trim() && tech.modelYear.trim()) patch.modelYear = tech.modelYear;
  if (!String(csdd.color ?? "").trim() && tech.color.trim()) patch.color = tech.color;
  if (!String(csdd.fuelType ?? "").trim() && tech.fuelType.trim()) patch.fuelType = tech.fuelType;
  if (!String(csdd.insuranceValidUntil ?? "").trim()) {
    const octa = csddOctaFieldValueFromRaw(raw);
    if (octa) patch.insuranceValidUntil = octa;
  }

  if (
    !previousInspectionBlockHasData(csdd.prevInspectionBlock) &&
    previousInspectionBlockHasData(prevBlock)
  ) {
    patch.prevInspectionBlock = prevBlock;
    if (!csdd.nextInspectionDate.trim()) {
      const iso = extractFirstNextInspectionDateIso(raw);
      if (iso) patch.nextInspectionDate = iso;
    }
    if (!csdd.opacityCoefficient.trim() && prevBlock.smokeCoefficient.trim() && looksLikeSmokeOpacity(prevBlock.smokeCoefficient)) {
      patch.opacityCoefficient = prevBlock.smokeCoefficient;
    }
  }

  if (Object.keys(patch).length === 0) return csdd;
  return { ...csdd, ...patch };
}

/** Operatora lauki, kurus PDF imports nekad nemaina. */
const CSDD_OPERATOR_OWNED_KEYS = [
  "comments",
  "aiContextRaw",
  "pdfChecklist",
  "photos",
  "photoGroups",
  "hidePhotoWatermarks",
  "prevInspectionWarnings",
  "technicalInspectionWarnings",
  "registry",
  "apiUnlocked",
  "conflicts",
] as const satisfies readonly (keyof CsddFormFields)[];

/**
 * CSDD PDF imports formā: PDF lauki aizpilda formu (tukšie PDF lauki neko neiztukšo),
 * operatora lauki paliek, un API bloķētie lauki paliek API vērtībās (atšķirība → `conflicts`, avots „pdf”).
 */
export function applyCsddPdfImportToForm(
  current: CsddFormFields,
  pdfFields: CsddFormFields,
  pdfRaw: string,
): CsddFormFields {
  const raw = pdfRaw.trim() || current.rawUnprocessedData;
  const unprotected: CsddFormFields = {
    ...emptyCsddFields(),
    ...current,
    registry: undefined,
    apiUnlocked: undefined,
    conflicts: undefined,
  };
  for (const [key, value] of Object.entries(pdfFields ?? {}) as [keyof CsddFormFields, unknown][]) {
    if ((CSDD_OPERATOR_OWNED_KEYS as readonly string[]).includes(key)) continue;
    if (typeof value === "string") {
      if (value.trim()) (unprotected[key] as string) = value;
    } else if (Array.isArray(value)) {
      if (value.length > 0) (unprotected as Record<string, unknown>)[key] = value;
    } else if (value && typeof value === "object") {
      (unprotected as Record<string, unknown>)[key] = value;
    }
  }
  unprotected.rawUnprocessedData = raw;
  const parsed = raw.trim() ? parseCsddPaste(raw) : parseCsddPaste(current.rawUnprocessedData);
  const filled = applyCsddPasteToForm(unprotected, raw, parsed);
  const withOperator: CsddFormFields = { ...filled };
  for (const key of CSDD_OPERATOR_OWNED_KEYS) {
    if (current[key] === undefined) delete (withOperator as Record<string, unknown>)[key];
    else (withOperator as Record<string, unknown>)[key] = current[key];
  }
  const out = protectCsddApiFields(current, withOperator, "pdf");
  // RAW aizvietots: iepriekšējā RAW tehniskie mērījumi (e.csdd «Tehniskie dati», bremzes) nedrīkst pazust (Nils 25.11).
  const carry = nextCsddMeasurementsCarry({
    prevRaw: current.rawUnprocessedData ?? "",
    prevTaDate: csddLastTaDateText(current),
    prevCarry: current.measurementsCarry,
    nextRaw: raw,
  });
  if (carry) out.measurementsCarry = carry;
  else delete out.measurementsCarry;
  return out;
}

/** Pēdējās TA datums DD.MM.YYYY no formas (`prevInspectionDate` ISO vai pēdējās apskates bloks). */
export function csddLastTaDateText(csdd: Pick<CsddFormFields, "prevInspectionDate" | "prevInspectionBlock">): string {
  const iso = String(csdd.prevInspectionDate ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  return (csdd.prevInspectionBlock?.inspectionDateText ?? "").trim();
}
