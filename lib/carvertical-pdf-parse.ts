/**
 * CarVertical PDF / iekopēts RAW - odometrs, vēstures laikposms, bojājumi.
 * Atbalsta fragmentētu PDF tekstu (vārdi un datumi sadalīti pa rindām).
 */

import type { AutoRecordsServiceRow } from "@/lib/auto-records-paste-parse";
import {
  formatAutoRecordsDateForOutput,
  normalizeAutoRecordsOdometer,
  sanitizeMileageCountryField,
  sortAutoRecordsDescending,
} from "@/lib/auto-records-paste-parse";
import type { LtabIncidentRow } from "@/lib/admin-source-blocks";
import { CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL } from "@/lib/admin-source-blocks";
import {
  countryLabelToIso2,
  iso2ToLvDisplayName,
  matchLeadingCountryNameLv,
} from "@/lib/country-names-lv";
import { iso3ToIso2 } from "@/lib/iso3166-alpha3";
import { clipVendorDamageField } from "@/lib/damage-zones";
import { milesToKmRounded } from "@/lib/miles-to-km";
import { reattachLatvianPdfDiacritics } from "@/lib/pdf-text-normalize";
import { sanitizePdfTextForParsing } from "@/lib/pdf-text-sanitize-for-parse";

export const CARVERTICAL_TIMELINE_TITLE = "Transportlīdzekļa ierakstu laikposms";

export type CarVerticalTimelineRow = {
  date: string;
  country: string;
  description: string;
  /** Reģistra hronoloģija (tjekbil u.c.) - km pie notikuma, ja zināms. */
  odometer?: string;
  /**
   * 03.12: notikuma vieta, kā avotā («Atrašanās vieta Jelgava» -> «Jelgava»: apskates stacija, serviss, adrese).
   * Iet AI / FLASH MAX kontekstā - lai pārbaude neapgalvo «vieta nav norādīta», ja avotā tā ir.
   */
  location?: string;
  /** 03.12: pārējie notikuma lauki no avota («Tehniskā apskate derīga līdz …», «Iepriekšējās reģistrācijas valsts …»). */
  details?: string;
  /** Operatora izvēle: rādīt PDF laikposma joslā. Ielasīšanas noklusējums: false. */
  includeInPdf?: boolean;
};

/** Tehniskās apskates rinda (LV «apskate», DK «toldsyn/syn», AT «§57a», DE «Hauptuntersuchung»). */
const TIMELINE_INSPECTION_RE = /apskat|toldsyn|periodisk syn|registreringssyn|§\s*57a|hauptuntersuchung/i;

/**
 * Ielasīšanas noklusējums laikposma rindai «PDF»: tehniskās apskates ieslēgtas (Nils 25.11 - tām jābūt
 * laikjoslā), pārējās izslēgtas. Operators jebkuru rindu var izslēgt.
 */
export function vendorTimelineRowDefaultInPdf(description: string): boolean {
  return TIMELINE_INSPECTION_RE.test(description);
}

export function emptyCarVerticalTimelineRow(): CarVerticalTimelineRow {
  return { date: "", country: "", description: "", includeInPdf: false };
}

export function carVerticalTimelineRowHasData(r: CarVerticalTimelineRow): boolean {
  return Boolean(r.date.trim() || r.description.trim() || (r.odometer ?? "").trim());
}

export function carVerticalTimelineRowInPdf(r: CarVerticalTimelineRow): boolean {
  return r.includeInPdf !== false && carVerticalTimelineRowHasData(r);
}

export function normalizeCarVerticalTimelineRow(raw: unknown): CarVerticalTimelineRow {
  const x = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const odometer = String(x.odometer ?? "").replace(/\D/g, "").slice(0, 12);
  const location = String(x.location ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const details = String(x.details ?? "").trim().slice(0, 600);
  return {
    date: String(x.date ?? "").slice(0, 40),
    country: String(x.country ?? "").slice(0, 120),
    description: String(x.description ?? "").slice(0, 400),
    ...(odometer ? { odometer } : {}),
    ...(location ? { location } : {}),
    ...(details ? { details } : {}),
    includeInPdf: x.includeInPdf === true,
  };
}

export type CarVerticalDamageDetailRow = {
  date: string;
  country: string;
  lossAmount: string;
  damagedSides: string;
  damageGroups: string;
};

export type CarVerticalParseResult = {
  serviceHistory: AutoRecordsServiceRow[];
  timeline: CarVerticalTimelineRow[];
  incidents: LtabIncidentRow[];
  damageDetails: CarVerticalDamageDetailRow[];
};

/** Salīdzina fragmentētu CarVertical PDF tekstu parsēšanai. */
export function normalizeCarVerticalPdfText(raw: string): string {
  let t = sanitizePdfTextForParsing(raw);
  t = t.replace(/[\u000c\u200b]/g, "");
  // pdf.js sadalīti vārdi (tikai zināmi fragmenti - nevis vispārīga salīmēšana)
  t = t.replace(/Transportlīdzek\s+ļ\s+a/gi, "Transportlīdzekļa");
  t = t.replace(/Transportl\s+[īi]\s*dzek\s+ļ\s+a/gi, "Transportlīdzekļa");
  t = t.replace(/Ra\s+ž\s+ots/gi, "Ražots");
  t = t.replace(/Nov\s+[eē]\s+rt\s+[eē]\s+j\s+ums/gi, "Novērtējums");
  t = t.replace(/lai\s+kposms/gi, "laikposms");
  // Ģenerēšanas datums: 24.05.2 + 26 → 24.05.2026
  t = t.replace(/(\d{1,2}\.\d{1,2}\.\d)\s+(\d{2})\b/g, "$1$2");
  // Īsi sadalīti vārdu fragmenti (1-3 burti nākamajā rindā)
  t = t.replace(/([a-zāčēģīķļņšūž])\s*\n\s*([a-zāčēģīķļņšūž]{1,3})(?=\s|\n|$|[,.:;])/gi, "$1$2");
  // MM.YYYY: 12.2 + 016. → 12.2016.
  t = t.replace(/(\d{1,2})\.(\d)\s*\n?\s*(\d{3})\./g, (_, a, b, c) => `${a}.${b}${c}.`);
  // MM.YYYY: 06.2 + 24. → 06.2024. (pirms valsts vai km)
  t = t.replace(
    /(\d{1,2})\.(\d)\s*\n?\s*(\d{2})\.(?=\s*(?:[A-Za-zĀČĒĢĪĶĻŅŠŪŽ]|$|[\d\s]*km\b))/g,
    (_, a, b, c) => `${a}.${b}${c}.`,
  );
  // 2.2 + 2 + 0. 113 km → 2.2020. 113 km
  t = t.replace(
    /(\d{1,2})\.(\d)\s*\n\s*(\d)\s*\n\s*(\d)\.\s+([\d\s]+km\b)/gi,
    (_, mo, _y1, y2, y3, km) => `${mo}.20${y2}${y3}. ${km}`,
  );
  // Timeline: 04.2 + 0 + 24. Itālija → 04.2024. Itālija
  t = t.replace(
    /(\d{1,2})\.(\d)\s*\n\s*(\d)\s*\n\s*(\d{2})\.(?=\s*[A-Za-zĀČĒĢĪĶĻŅŠŪŽ])/g,
    (_, a, b, c, d) => `${a}.${b}${c}${d}.`,
  );
  // pdf.js: 06.2 0 24. Šveice → 06.2024. Šveice
  t = t.replace(
    /(\d{1,2})\.(\d)\s+(\d)\s+(\d{2})\.(?=\s*[A-Za-zĀČĒĢĪĶĻŅŠŪŽ])/g,
    (_, a, b, c, d) => `${a}.${b}${c}${d}.`,
  );
  t = t.replace(/Raž\s*\n\s*o\s*\n\s*ts/gi, "Ražots");
  t = t.replace(/Raž\s*\n\s*ots/gi, "Ražots");
  t = t.replace(/Nov[eē]rt[eē]j\s*\n\s*ums/gi, "Novērtējums");
  // PDF kļūdaini salīmēts gads: 2.220. → 2.2020., 04.221. → 04.2021.
  t = t.replace(/(\d{1,2})\.2(\d)(\d)\./g, (_, mo, y2, y3) => `${mo}.20${y2}${y3}.`);
  // Nobraukums sadalīts pa rindām: 107 + 567 km, 173 30 + 2 km
  t = t.replace(/(\d{1,2}\.\d{4}\.\s*\d{1,2})\s*\n\s*(\d[\d\s]*km\b)/gi, "$1$2");
  t = t.replace(/(\d[\d\s]{2,})\s*\n\s*(\d\s*km\b)/gi, "$1$2");
  t = t.replace(/(\d)\s*\n\s*(\d[\d\s]*km\b)/g, "$1$2");
  t = t.replace(/(\d)\s+km\b/gi, "$1 km");
  // Atjauno atstarpes ap atslēgvārdiem
  t = t.replace(/rādījumuieraksti/gi, "rādījumu ieraksti");
  t = t.replace(/laikposms([A-ZĀ])/g, "laikposms\n$1");
  t = t.replace(/laikposms/gi, "laikposms");
  t = t.replace(/lai\s*\n\s*kposms/gi, "laikposms");
  t = t.replace(/valsts([A-ZĀ])/g, "valsts\n$1");
  t = t.replace(/(Itālija|Latvija|Šveice|Vācija|Polija)([A-ZĀ])/g, "$1\n$2");
  return joinCarVerticalOdometerColumnTwo(t);
}

/** 2. odometra kolonna: fragmenti PIRMS „ieraksti”, km - pēc. */
function joinCarVerticalOdometerColumnTwo(text: string): string {
  const matches = [...text.matchAll(/ieraksti/gi)];
  if (matches.length < 2) return text;
  const splitAt = matches[1]!.index!;
  const before = text.slice(0, splitAt);
  const after = text.slice(splitAt);

  const linesBefore = before.split("\n");
  const frags: string[] = [];
  for (let i = linesBefore.length - 1; i >= 0; i--) {
    const l = linesBefore[i]!.trim();
    if (/^\d{1,2}\.\d$/.test(l)) frags.unshift(l);
    else if (frags.length > 0) break;
  }

  const kmLines = [...after.matchAll(/(\d{2})\.\s*([\d\s\u00a0]+)\s*km\b/gi)];
  if (frags.length === 0 || frags.length !== kmLines.length) return text;

  const joinedLines: string[] = [];
  for (let i = 0; i < frags.length; i++) {
    const f = frags[i]!.match(/^(\d{1,2})\.(\d)$/);
    const k = kmLines[i];
    if (!f || !k) continue;
    joinedLines.push(`${f[1]}.20${k[1]}. ${k[2]!.trim()} km`);
  }
  if (joinedLines.length === 0) return text;

  const fragStart = before.lastIndexOf(frags[0]!);
  const lastKm = kmLines[kmLines.length - 1];
  const kmEndIdx =
    lastKm?.index != null && lastKm[0]
      ? splitAt + after.indexOf(lastKm[0]) + lastKm[0].length
      : text.length;

  return `${text.slice(0, fragStart).trimEnd()}\n${joinedLines.join("\n")}\n${text.slice(kmEndIdx).trimStart()}`;
}

function extractSection(text: string, startRe: RegExp, endRes: RegExp[]): string {
  const m = startRe.exec(text);
  if (m == null) return "";
  const from = m.index + m[0].length;
  let end = text.length;
  for (const er of endRes) {
    const em = er.exec(text.slice(from));
    if (em?.index != null && em.index < end) end = em.index;
  }
  return text.slice(from, from + end);
}

/** MM.YYYY vai DD.MM.YYYY → displeja formāts; bez dienas → `01.MM.YYYY`. */
export function normalizeCarVerticalDateToken(raw: string): string {
  const t = raw.trim().replace(/\.$/, "");
  if (!t) return "";

  const ddmmyyyy = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (ddmmyyyy) {
    const d = Number.parseInt(ddmmyyyy[1] ?? "", 10);
    const m = Number.parseInt(ddmmyyyy[2] ?? "", 10);
    const y = Number.parseInt(ddmmyyyy[3] ?? "", 10);
    if (m < 1 || m > 12 || y < 1980 || y > 2100) return "";
    if (d < 1 || d > 31) return "";
    return formatAutoRecordsDateForOutput(`${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`);
  }

  const mmyyyy = t.match(/^(\d{1,2})\.(\d{4})$/);
  if (mmyyyy) {
    const mo = Number.parseInt(mmyyyy[1] ?? "", 10);
    const y = Number.parseInt(mmyyyy[2] ?? "", 10);
    if (mo < 1 || mo > 12 || y < 1980 || y > 2100) return "";
    return formatAutoRecordsDateForOutput(`01.${String(mo).padStart(2, "0")}.${y}`);
  }

  return "";
}

function rowKey(date: string, odometer: string): string {
  return `${date}|${odometer}`;
}

const CV_ODOMETER_HEADER_RE = /^\s*Odometra\s+r[aā]d[īi]jumu\s+ieraksti\s*$/i;

const CV_ODOMETER_UNIT_RE = /^([\d\s\u00a0,.]+)\s*(km|mi|miles|jūdž(?:es)?)\b/i;

function odometerDigitsToKm(digits: string, unit: string): string {
  const km = normalizeAutoRecordsOdometer(digits);
  if (!km) return "";
  const n = Number.parseInt(km, 10);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (/^(mi|miles|jūdž)/i.test(unit)) return String(milesToKmRounded(n));
  return km;
}

/** Teksts pēc datuma: opcija valsts, tad km vai jūdzes. */
function parseCarverticalOdometerTail(tail: string): { country: string; odometer: string } | null {
  let rest = tail.replace(/^[---]\s*/, "").trim();
  if (!rest) return null;

  let country = "";
  const countryHit = matchLeadingCountryNameLv(rest);
  if (countryHit) {
    country = countryHit.country;
    rest = countryHit.rest.trim();
  }

  const unitM = rest.match(CV_ODOMETER_UNIT_RE);
  if (!unitM) return null;
  const odometer = odometerDigitsToKm(unitM[1] ?? "", unitM[2] ?? "km");
  if (!odometer) return null;
  return { country, odometer };
}

function rowFromCarverticalOdometerParts(
  dateToken: string,
  tail: string,
): AutoRecordsServiceRow | null {
  const date = normalizeCarVerticalDateToken(dateToken);
  const parsed = parseCarverticalOdometerTail(tail);
  if (!date || !parsed) return null;
  return {
    date,
    odometer: parsed.odometer,
    country: sanitizeMileageCountryField(parsed.country),
  };
}

/** Viena rinda: MM.YYYY. … km vai DD.MM.YYYY. … km (CarVertical iekopēts žurnāls). */
export function parseCarverticalOdometerLine(line: string): AutoRecordsServiceRow | null {
  const s = line.replace(/\u00a0/g, " ").trim().replace(/[;\s]+$/g, "");
  if (!s || CV_ODOMETER_HEADER_RE.test(s)) return null;

  const ddmmyyyy = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?\s*(.*)$/i);
  if (ddmmyyyy) {
    const row = rowFromCarverticalOdometerParts(
      `${ddmmyyyy[1]}.${ddmmyyyy[2]}.${ddmmyyyy[3]}`,
      ddmmyyyy[4] ?? "",
    );
    if (row) return row;
  }

  const mmyyyy = s.match(/^(\d{1,2})\.(\d{4})\.?\s*(.*)$/i);
  if (mmyyyy) {
    const row = rowFromCarverticalOdometerParts(`${mmyyyy[1]}.${mmyyyy[2]}`, mmyyyy[3] ?? "");
    if (row) return row;
  }

  return null;
}

function parseCarverticalOdometerLines(text: string): AutoRecordsServiceRow[] {
  const out: AutoRecordsServiceRow[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const row = parseCarverticalOdometerLine(line);
    if (!row) continue;
    const key = rowKey(row.date, row.odometer);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function pushOdometerRow(
  out: AutoRecordsServiceRow[],
  seen: Set<string>,
  dateRaw: string,
  kmRaw: string,
  countryRaw = "",
): void {
  const date = normalizeCarVerticalDateToken(dateRaw);
  const km = normalizeAutoRecordsOdometer(kmRaw);
  if (!date || !km) return;
  const key = rowKey(date, km);
  if (seen.has(key)) return;
  seen.add(key);
  out.push({ date, odometer: km, country: sanitizeMileageCountryField(countryRaw) });
}

function pushOdometerRowFromTail(
  out: AutoRecordsServiceRow[],
  seen: Set<string>,
  dateRaw: string,
  tail: string,
): void {
  const row = rowFromCarverticalOdometerParts(dateRaw, tail);
  if (!row) return;
  const key = rowKey(row.date, row.odometer);
  if (seen.has(key)) return;
  seen.add(key);
  out.push(row);
}

/** Odometra ieraksti no normalizēta vai fragmentēta teksta. */
export function parseCarverticalOdometerFromText(text: string): AutoRecordsServiceRow[] {
  const norm = normalizeCarVerticalPdfText(text);

  const lineRows = parseCarverticalOdometerLines(norm);
  if (lineRows.length > 0) return sortAutoRecordsDescending(lineRows);

  const section =
    extractSection(norm, /Odometra\s+r[aā]d[īi]jumu\s+ieraksti/i, [
      /Brauk[sš]anas\s+parad/i,
      /Juridisk[aā]\s+statusa/i,
      /\+44/,
      /VIN\s+numurs/i,
    ]) || norm;

  const out: AutoRecordsServiceRow[] = [];
  const seen = new Set<string>();

  // Pilni datumi + km vienā rindā
  const fullDateRe =
    /(\d{1,2}\.\d{1,2}\.\d{4})\.?\s*[---]?\s*([\d\s\u00a0]+)\s*km\b/gi;
  let m: RegExpExecArray | null;
  while ((m = fullDateRe.exec(section)) !== null) {
    pushOdometerRow(out, seen, m[1] ?? "", m[2] ?? "");
  }

  const mmYyyyRe = /(\d{1,2}\.\d{4})\.?\s*[---]?\s*([\d\s\u00a0]+)\s*km\b/gi;
  while ((m = mmYyyyRe.exec(section)) !== null) {
    pushOdometerRow(out, seen, m[1] ?? "", m[2] ?? "");
  }

  const dateOptionalCountryRe =
    /(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.?\s+(?:([^\d\n]{2,64}?)\s+)?([\d\s\u00a0,.]+)\s*(km|mi|miles|jūdž(?:es)?)\b/giu;
  while ((m = dateOptionalCountryRe.exec(section)) !== null) {
    const middle = (m[2] ?? "").trim();
    const tail = middle
      ? `${middle} ${m[3] ?? ""} ${m[4] ?? "km"}`
      : `${m[3] ?? ""} ${m[4] ?? "km"}`;
    pushOdometerRowFromTail(out, seen, m[1] ?? "", tail);
  }

  return sortAutoRecordsDescending(out);
}

function stripCvEssayTail(text: string): string {
  let t = text.trim();
  for (const stop of [/\s+Šim\s+transportl/i, /\s+Šī\s+transportl/i, /\s+Šis\s+transportl/i]) {
    const idx = t.search(stop);
    if (idx > 0) t = t.slice(0, idx).trim();
  }
  const firstClause = t.match(/^(.{2,200}?)\.\s+(?:Š|Taču|Spēkrats|Mēs)/i);
  if (firstClause?.[1]) return firstClause[1].trim();
  return t.replace(/[.:]+$/, "").trim();
}

function isCvEssayStart(rest: string): boolean {
  return /^(Šim|Šī|Šis)\s+transportl/i.test(rest) || /^(Taču|Spēkrats|Mēs)\b/i.test(rest);
}

function cleanTimelineDescription(raw: string): string {
  const t = raw
    .replace(/\s+/g, " ")
    .replace(/"carVertical"\s+secinājumi:?[\s\S]*/gi, "")
    .replace(/carVertical\s+secinājumi:?[\s\S]*/gi, "")
    .trim();

  const titles = [
    "Reģistrēts citā valstī",
    "Fiksēts novērtējums",
    "Mainītas īpašumtiesības",
    "Veikta tehniskā apskate",
    "Veikta apkope",
    "Noņemts no uzskaites",
    "Pirmā reģistrācija",
    "Reģistrēts",
    "Ražots",
  ].sort((a, b) => b.length - a.length);

  for (const title of titles) {
    if (!t.toLowerCase().startsWith(title.toLowerCase())) continue;
    const rest = t.slice(title.length).trim();
    if (!rest || isCvEssayStart(rest)) return title;
    const kept = stripCvEssayTail(rest);
    return kept ? `${title} ${kept}`.replace(/\s+/g, " ").trim() : title;
  }

  return stripCvEssayTail(t);
}

function splitTimelineCountryAndDescription(rest: string): { country: string; description: string } {
  const trimmed = rest.trim();
  const hit = matchLeadingCountryNameLv(trimmed);
  if (hit) {
    return { country: hit.country, description: hit.rest };
  }
  const iso3m = trimmed.match(/^([A-Za-z]{3})(?=\s|$)/);
  if (iso3m) {
    const iso = iso3ToIso2(iso3m[1]!) ?? countryLabelToIso2(iso3m[1]!);
    if (iso) {
      return {
        country: iso2ToLvDisplayName(iso),
        description: trimmed.slice(iso3m[0].length).trim(),
      };
    }
  }
  return { country: "", description: trimmed };
}

/** Transportlīdzekļa ierakstu laikposms - hronoloģiski ieraksti. */
export function parseCarverticalTimelineFromText(text: string): CarVerticalTimelineRow[] {
  const norm = normalizeCarVerticalPdfText(text);
  const section =
    extractSection(norm, /Transportl[\s\S]{0,40}?ierakstu\s+lai\s*kposms/i, [
      /\+44\s/,
      /Datu avoti/i,
      /Specifik[aā]cija/i,
      /Dro[sš][īi]ba/i,
      /Noder[īi]gi padomi/i,
    ]) || "";

  if (!section.trim()) return [];

  const fromLines = parseCarverticalTimelineFromLines(section);
  const fromChunks = parseCarverticalTimelineFromChunks(section);
  const merged = fromLines.length >= fromChunks.length ? fromLines : fromChunks;

  const seen = new Set<string>();
  const out: CarVerticalTimelineRow[] = [];
  for (const row of merged) {
    const key = `${row.date}|${row.country}|${row.description}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }

  return out.sort((a, b) => {
    const da = a.date.split(".").reverse().join("-");
    const db = b.date.split(".").reverse().join("-");
    return da.localeCompare(db);
  });
}

function parseCarverticalTimelineFromLines(section: string): CarVerticalTimelineRow[] {
  const lines = section
    .split(/\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const out: CarVerticalTimelineRow[] = [];
  let i = 0;
  while (i < lines.length) {
    const inline = lines[i]!.match(/^(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.\s*(.*)$/);
    const solo = lines[i]!.match(/^(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.?$/);
    const dateRaw = inline?.[1] ?? solo?.[1];
    if (!dateRaw) {
      i++;
      continue;
    }
    const date = normalizeCarVerticalDateToken(dateRaw);
    i++;
    if (!date) continue;

    let rest = inline?.[2]?.trim() ?? "";
    if (!rest && i < lines.length && !/^\d{1,2}(?:\.\d{1,2})?\.\d{4}/.test(lines[i]!)) {
      rest = lines[i]!;
      i++;
    }

    const { country, description: descTail } = splitTimelineCountryAndDescription(rest);
    const descParts = [descTail];
    while (i < lines.length) {
      const next = lines[i]!;
      if (/^\d{1,2}(?:\.\d{1,2})?\.\d{4}/.test(next)) break;
      if (/^\+?\d+$/.test(next)) break;
      descParts.push(next);
      i++;
    }

    const description = cleanTimelineDescription(descParts.filter(Boolean).join(" "));
    if (!description) continue;
    out.push({ date, country, description });
  }
  return out;
}

function parseCarverticalTimelineFromChunks(section: string): CarVerticalTimelineRow[] {
  const flattened = section.replace(/\s+/g, " ").trim();
  const eventChunks = flattened
    .split(/(?=\d{1,2}(?:\.\d{1,2})?\.\d{4}\.?\s)/)
    .map((c) => c.trim())
    .filter(Boolean);

  const out: CarVerticalTimelineRow[] = [];
  for (const chunk of eventChunks) {
    const m = chunk.match(/^(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.?\s*(.*)$/);
    if (!m) continue;
    const date = normalizeCarVerticalDateToken(m[1] ?? "");
    if (!date) continue;

    const { country, description: descTail } = splitTimelineCountryAndDescription(m[2] ?? "");
    const description = cleanTimelineDescription(descTail);
    if (!description) continue;
    out.push({ date, country, description });
  }
  return out;
}

function parseDamageDate(raw: string): string {
  const t = raw.trim().replace(/\.$/, "");
  const mm = t.match(/^(\d{1,2})\.(\d{4})$/);
  if (mm) return normalizeCarVerticalDateToken(t);
  const ddmm = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (ddmm) return normalizeCarVerticalDateToken(t);
  return normalizeCarVerticalDateToken(t);
}

function normalizeCarVerticalDamageText(text: string): string {
  let t = reattachLatvianPdfDiacritics(text);
  t = t.replace(/Priek\s+š\s+puse/gi, "Priekšpuse");
  t = t.replace(/iepriek\s+š/gi, "iepriekš");
  t = t.replace(/Dzesē\s+š\s+anas/gi, "Dzesēšanas");
  t = t.replace(/kondicionē\s+š\s+anas/gi, "kondicionēšanas");
  t = t.replace(/Š\s+veice/gi, "Šveice");
  t = t.replace(/deta\s+ļ\s+as/gi, "detaļas");
  return t;
}

function flattenDamageGroups(raw: string): string {
  const clipped = clipVendorDamageField(raw);
  return clipped
    .split(/\n/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 2 && !/^\d+$/.test(l))
    .join("; ")
    .replace(/\s+(Ārējās|Ārējais|Virsbūves|Dzesēšanas|Dabas|Stikli|Piekare|Dzinējs|Salons|Šasija|Elektro)/g, "; $1")
    .replace(/\s+/g, " ")
    .trim();
}

const NO_MARKED_PARTS_RE =
  /Fiks[eē]ti boj[āa]jumi\s*,?\s*taču nav atz[īi]m[eē]tas boj[āa]t[āa]s deta[ļl]as/i;

const DAMAGE_LEGEND_RE =
  /sadaļas skaidrojums|Ja transportlīdzeklim ir fiks[eē]ti boj[āa]jumi, tad remontdarbu/i;

function cleanCarVerticalDamagedSides(raw: string): string {
  const t = clipVendorDamageField(raw.replace(/\bA\b/g, " "));
  if (!t || NO_MARKED_PARTS_RE.test(t)) return "";
  return clipVendorDamageField(t.replace(NO_MARKED_PARTS_RE, ""));
}

/** `2501 € - 3000 €`, `501 € - 750 €`, `1 200 €`. */
const CV_LOSS_MONEY_RE =
  /\d[\d\s\u00a0\u202f]*(?:€|EUR)(?:\s*[---]\s*\d[\d\s\u00a0\u202f]*(?:€|EUR))?/i;

/** Teksts, kas seko pēc summas - tālāk vairs nav šī ieraksta vērtība. */
const CV_LOSS_STOP_RE =
  /Boj[āa]jumu\s*grupas?|Remonta\s+izmaksu|Tirgus|Dabas stih|Atruna|sada[ļl]as\s+skaidrojums|\d{1,2}\.\d{4}\./i;

/**
 * `Aptuvenā iepriekš gūto bojājumu vērtība` → summa. Meklējam ne-alkatīgi: `Tirgus vērtības …`
 * satur `vērtība` kā prefiksu, un alkatīga meklēšana pārlēca pāri īstajai summai.
 * Bloks var saturēt arī sadaļas skaidrojuma virsrakstu bez summas, tāpēc ejam cauri visiem virsrakstiem.
 */
function extractCarVerticalLossAmount(block: string): string {
  const headRe = /Aptuven[āa]\s+(?:iepriek[sš]|remonta)[\s\S]{0,80}?v[ēe]rt[īi]ba/gi;
  let head: RegExpExecArray | null;
  while ((head = headRe.exec(block)) !== null) {
    const from = head.index + head[0].length;
    const after = block.slice(from, from + 200);
    const stop = after.search(CV_LOSS_STOP_RE);
    const window = stop >= 0 ? after.slice(0, stop) : after;
    const money = window.match(CV_LOSS_MONEY_RE);
    if (money) return money[0].replace(/\s+/g, " ").trim();
    const plain = window.replace(/\s+/g, " ").trim();
    if (/\d/.test(plain)) return plain;
  }
  return "";
}

function extractCarVerticalVisualMapParts(block: string): string {
  const parts: string[] = [];
  const re =
    /((?:Kreis[āa]s|Lab[āa]s)\s+puses|Priekšpuses|Aizmugures|Jumta)\s+bojājumi\s*:\s*([^]+?)(?=(?:Kreis[āa]s|Lab[āa]s)\s+puses\s+bojājumi|Priekšpuses\s+bojājumi|Aizmugures\s+bojājumi|Jumta\s+bojājumi|Nov[eē]rt[eē]jums|Boj[āa]t[āa]|Aptuven|Fiks[eē]tie|$)/gi;
  for (const m of block.matchAll(re)) {
    const tag = (m[2] ?? "").replace(/\s+/g, " ").trim();
    if (tag.length > 1) parts.push(tag);
  }
  return parts.join(" ");
}

function extractCarVerticalSides(block: string): string {
  const sidesM = block.match(
    /Boj[āa]t[āa]s?\s+(?:puse|zonas?|deta[ļl]as)\s*([\s\S]{0,800}?)(?:Aptuven|Boj[āa]jumu\s*grupas?|Tirgus|Remonta\s+izmaksu|$)/i,
  );
  const fromHeading = cleanCarVerticalDamagedSides(sidesM?.[1] ?? "");
  if (fromHeading) return fromHeading;
  return cleanCarVerticalDamagedSides(extractCarVerticalVisualMapParts(block));
}

function extractCarVerticalGroups(block: string): string {
  const groupsM = block.match(
    /Boj[āa]jumu\s*grupas?\s*([\s\S]{0,800}?)(?:VIN\s*numurs|Ģenerē[sš]anas\s+datums|Derīguma\s+termiņ|sadaļas\s+skaidrojums|Dabas stih|Tirgus|Remonta\s+izmaksu|līdzīg[sz]\s+ierakst|(?:NEGADĪJUMU\s+VĒSTUR|BOJĀJUMU\s+VĒSTURES\s+KOPSAVILKUM)|Fiks[eē]tie\s+incidenti|\d{1,2}\.\d{1,2}\.\d{4}|\d{1,2}\.\d{4}|$)/i,
  );
  return flattenDamageGroups(groupsM?.[1] ?? "");
}

function parseDamageRowFromBlock(
  block: string,
  dateHint: string,
  countryHint: string,
): CarVerticalDamageDetailRow | null {
  if (DAMAGE_LEGEND_RE.test(block) && !/€|EUR/i.test(block.slice(0, 500))) return null;
  const lossAmount = extractCarVerticalLossAmount(block);
  const damagedSides = extractCarVerticalSides(block);
  const damageGroups = extractCarVerticalGroups(block);
  if (!lossAmount && !damagedSides && !damageGroups) return null;
  let date = dateHint;
  let country = countryHint;
  if (!date) {
    const headDate = block.match(/^(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.?/);
    date = headDate?.[1] ? parseDamageDate(headDate[1]) : "";
  }
  if (!country) {
    const afterDate = date
      ? block.slice(block.search(/\d{1,2}(?:\.\d{1,2})?\.\d{4}/), 120)
      : block.slice(0, 80);
    country = splitTimelineCountryAndDescription(afterDate.replace(/^\d{1,2}(?:\.\d{1,2})?\.\d{4}\.?\s*/, "")).country;
  }
  return { date, country, lossAmount, damagedSides, damageGroups };
}

/** MM.YYYY. Valsts tieši pirms Novērtējums - ne kājenes ģenerēšanas datums. */
function parseCarverticalDamageEventBlocks(norm: string): CarVerticalDamageDetailRow[] {
  const headRe =
    /(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.?\s*([A-Za-zĀČĒĢĪĶĻŅŠŪŽ][A-Za-zĀČĒĢĪĶĻŅŠŪŽ\s-]{0,40}?)\s*(?=Nov[eē]rt[eē]jums|Fiks[eē]tie\s+boj[āa]jumi)/gi;
  const heads: { index: number; date: string; country: string }[] = [];
  let hm: RegExpExecArray | null;
  while ((hm = headRe.exec(norm)) !== null) {
    const date = parseDamageDate(hm[1] ?? "");
    const country = splitTimelineCountryAndDescription((hm[2] ?? "").trim()).country || (hm[2] ?? "").trim();
    if (!date) continue;
    heads.push({ index: hm.index ?? 0, date, country });
  }
  const out: CarVerticalDamageDetailRow[] = [];
  for (let i = 0; i < heads.length; i++) {
    const head = heads[i]!;
    const from = head.index;
    const to = heads[i + 1]?.index ?? Math.min(norm.length, from + 3500);
    const block = norm.slice(from, to);
    if (DAMAGE_LEGEND_RE.test(block) && !extractCarVerticalLossAmount(block)) continue;
    const row = parseDamageRowFromBlock(block, head.date, head.country);
    if (row) out.push(row);
  }
  return out;
}

function pushDamageRecord(
  incidents: LtabIncidentRow[],
  damageDetails: CarVerticalDamageDetailRow[],
  row: CarVerticalDamageDetailRow,
): void {
  if (!row.lossAmount && !row.damagedSides && !row.damageGroups) return;
  const dup = damageDetails.some(
    (d) => d.date === row.date && d.lossAmount === row.lossAmount && d.country === row.country,
  );
  if (dup) return;
  if (row.lossAmount) incidents.push({ csngDate: row.date, lossAmount: row.lossAmount, incidentNo: row.country });
  damageDetails.push(row);
}

/** Bojājumu / novērtējumu ieraksti - Bojātās detaļas / zonas / grupas kā sadaļa, neatkarīgi no tā, kuras daļas tur ir. */
export function parseCarverticalDamagesFromText(text: string): {
  incidents: LtabIncidentRow[];
  damageDetails: CarVerticalDamageDetailRow[];
} {
  const norm = normalizeCarVerticalDamageText(normalizeCarVerticalPdfText(text));

  const hasExplicitDamage =
    (/Nov[eē]rt[eē]jums/i.test(norm) || /Fiks[eē]tie\s+boj[āa]jumi/i.test(norm)) &&
    (/Aptuven[āa]/i.test(norm) ||
      /Boj[āa]t[āa]\s+puse/i.test(norm) ||
      /Boj[āa]t[āa]s\s+(?:zonas|deta[ļl]as)/i.test(norm));

  if (
    /Nav atrasti boj[āa]jumu/i.test(norm) &&
    !/atrada[mā]?\s+\d+\s+ierakst/i.test(norm) &&
    !hasExplicitDamage
  ) {
    return { incidents: [], damageDetails: [] };
  }

  const incidents: LtabIncidentRow[] = [];
  const damageDetails: CarVerticalDamageDetailRow[] = [];

  const fromHeads = parseCarverticalDamageEventBlocks(norm);
  if (fromHeads.length > 0) {
    for (const row of fromHeads) pushDamageRecord(incidents, damageDetails, row);
    return { incidents, damageDetails };
  }

  // Fragmentēts pdf.js / RAW: Novērtējums bez „MM.YYYY. Valsts” galvenes.
  for (const m of norm.matchAll(/Nov[eē]rt[eē]jums|Fiks[eē]tie\s+boj[āa]jumi/gi)) {
    const headingAt = m.index ?? 0;
    const lookback = norm.slice(Math.max(0, headingAt - 80), headingAt);
    const nearDates = [...lookback.matchAll(/(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.?\s*/g)];
    const dateTok = nearDates[nearDates.length - 1];
    const start = dateTok?.index != null ? headingAt - lookback.length + dateTok.index : Math.max(0, headingAt - 80);
    const block = norm.slice(start, headingAt + 4000);
    if (
      !/Aptuven[āa]/i.test(block) &&
      !/Boj[āa]t[āa]s?\s+(?:puse|zonas|deta[ļl]as)/i.test(block)
    ) {
      continue;
    }
    if (DAMAGE_LEGEND_RE.test(block) && !extractCarVerticalLossAmount(block)) continue;
    const date = dateTok?.[1] ? parseDamageDate(dateTok[1]) : "";
    const afterDate = dateTok
      ? lookback.slice((dateTok.index ?? 0) + dateTok[0].length)
      : "";
    const { country } = splitTimelineCountryAndDescription(afterDate.trim());
    const row = parseDamageRowFromBlock(block, date, country);
    if (row) pushDamageRecord(incidents, damageDetails, row);
  }

  return { incidents, damageDetails };
}

function monthYearKey(date: string): string {
  const p = date.split(".");
  if (p.length !== 3) return date;
  return `${p[1]}.${p[2]}`;
}

/** Piešķir valsti odometra rindām pēc vēstures laikposma. */
export function inferOdometerCountriesFromTimeline(
  rows: AutoRecordsServiceRow[],
  timeline: CarVerticalTimelineRow[],
): AutoRecordsServiceRow[] {
  if (timeline.length === 0) return rows;

  const byMonthYear = new Map<string, string>();
  for (const ev of timeline) {
    if (!ev.country.trim()) continue;
    byMonthYear.set(monthYearKey(ev.date), ev.country.trim());
  }

  return rows.map((r) => {
    if (r.country.trim()) {
      return { ...r, country: sanitizeMileageCountryField(r.country) };
    }
    const c = byMonthYear.get(monthYearKey(r.date));
    return c ? { ...r, country: sanitizeMileageCountryField(c) } : r;
  });
}

/** Pilna CarVertical RAW / PDF teksta parsēšana. */
export function parseCarverticalPdfText(raw: string): CarVerticalParseResult {
  const norm = normalizeCarVerticalPdfText(raw);
  let serviceHistory = parseCarverticalOdometerFromText(norm);
  const timeline = parseCarverticalTimelineFromText(norm);
  serviceHistory = inferOdometerCountriesFromTimeline(serviceHistory, timeline);
  const { incidents, damageDetails } = parseCarverticalDamagesFromText(norm);

  return {
    serviceHistory: serviceHistory.map((r) => ({
      date: formatAutoRecordsDateForOutput(r.date),
      odometer: normalizeAutoRecordsOdometer(r.odometer) || r.odometer.replace(/\D/g, ""),
      country: sanitizeMileageCountryField(
        r.country.trim() === CSDD_MILEAGE_COUNTRY_UNKNOWN_LABEL ? "" : r.country.trim(),
      ),
    })),
    timeline,
    incidents,
    damageDetails,
  };
}
