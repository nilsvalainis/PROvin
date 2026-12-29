/**
 * OFICIĀLĀ DĪLERA DATI → „SERVISA UN REMONTU VĒSTURE” strukturētās rindas:
 * datums + odometrs + veiktie darbi (rediģējamas kā nobraukuma / negadījumu tabulas).
 *
 * Brīvā teksta lauks „Servisa vēsture” (`serviceHistoryNotes`) paliek kā rezerve avotiem,
 * kuriem nav automātiski nolasāma formāta.
 */

import {
  formatAutoRecordsDateForOutput,
  normalizeAutoRecordsOdometer,
} from "@/lib/auto-records-paste-parse";
import {
  capitalizeServiceField,
  formatServiceWorksLines,
  looksLikeNarrativeServiceWorkLine,
  mergeOverlappingServiceWorkLines,
} from "@/lib/service-works-lines";
import { isVendorServiceCategoryLine } from "@/lib/vendor-service-history";
import { oneautoWorksNeedLvTranslation } from "@/lib/dealer-works-language";
import { dropFutureDatedRows, isImpossibleFutureDate } from "@/lib/future-date-guard";

export type AutoRecordsServiceWorkRow = {
  /** DD.MM.YYYY (ja zināms tikai mēnesis — diena „01”). */
  date: string;
  /** Odometrs cipariem; tukšs, ja ierakstā nav. */
  odometer: string;
  /** Servisa punkts, kur darbi veikti, piem. „Niederlassung Bonn BMW AG, Bonn”. */
  location: string;
  /** Veiktie darbi, piem. „Regulārā apkope: eļļas maiņa, salona gaisa filtrs”. */
  works: string;
};

/** Darbu saraksts var būt garš (dīlera apkopes pozīcijas) — atļaujam plašu tekstu. */
export const AUTO_RECORDS_SERVICE_WORKS_MAX_LEN = 8_000;
export const AUTO_RECORDS_SERVICE_WORKS_LOCATION_MAX_LEN = 200;
export const AUTO_RECORDS_SERVICE_WORKS_MAX_ROWS = 300;

export const PROVIN_SERVICE_WORKS_TABLE_TITLE = "SERVISA UN REMONTU VĒSTURE";
export const PROVIN_SERVICE_WORKS_TABLE_DOM_KIND = "servisa_vesture";
export const PROVIN_SERVICE_WORKS_TABLE_FIELD = {
  datums: "servisa_vesture_datums",
  odometrsKm: "servisa_vesture_odometrs",
  vieta: "servisa_vesture_vieta",
  darbi: "servisa_vesture_darbi",
} as const;

/** Vietas kolonnas etiķete tabulās, plain-text izvadā un klienta PDF. */
export const SERVICE_WORKS_LOCATION_LABEL = "Vieta";

export function emptyAutoRecordsServiceWorkRow(): AutoRecordsServiceWorkRow {
  return { date: "", odometer: "", location: "", works: "" };
}

export function autoRecordsServiceWorkRowHasData(r: AutoRecordsServiceWorkRow): boolean {
  return Boolean(r.date.trim() || r.odometer.trim() || r.location.trim() || r.works.trim());
}

/** PDF / klienta atskaitei — rinda ar datumu/odometru un vietu vai darbiem. */
export function autoRecordsServiceWorkRowIsPrintable(r: AutoRecordsServiceWorkRow): boolean {
  return Boolean((r.works.trim() || r.location.trim()) && (r.date.trim() || r.odometer.trim()));
}

const DEALER_ID_LABEL_RE = /^(d[īi]lera?\s+id|dealer\s+id)$/i;

/** Servisa punkta pazīmes, kas nedrīkst palikt „Veiktie darbi” kolonnā. */
const SERVICE_WORK_LOCATION_HINT_RE =
  /\b(gmbh|s\.r\.o\.|srl|ltd\.?|llc|inc\.?|autohaus|autosalon|niederlassung|werkstatt|workshop|einsatzleitzentrale|mobiler\s+service|d[īi]lera?\s+id|dealer(?:\s+id)?)\b/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Vai teksts izskatās pēc dīlera / darbnīcas, nevis pēc darbu kategorijas. */
export function looksLikeServiceWorkLocation(text: string): boolean {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 4 || t.length > AUTO_RECORDS_SERVICE_WORKS_LOCATION_MAX_LEN) return false;
  if (isVendorServiceCategoryLine(t)) return false;
  if (SERVICE_WORK_LOCATION_HINT_RE.test(t)) return true;
  if (/^.+,\s*\p{Lu}[\p{L}'\-]{1,40}$/u.test(t) && !/apkope|remont/i.test(t)) return true;
  return false;
}

/**
 * AI / vecākas rindas bieži saliek servisa punktu darbu tekstā:
 * „B&K Deutschland GmbH, Osnabrück: detalizēts darbu saraksts…”.
 * Atgriež punktu „Vieta” kolonnai un pārējo — darbiem.
 */
export function peelEmbeddedServiceWorkLocation(
  location: string,
  works: string,
): { location: string; works: string } {
  const place = location.replace(/\s+/g, " ").trim();
  let detail = works.replace(/[ \t]+/g, " ").replace(/\u00a0/g, " ").trim();

  if (place) {
    const prefix = new RegExp(`^${escapeRegExp(place)}\\s*:\\s*`, "i");
    if (prefix.test(detail)) detail = detail.replace(prefix, "").trim();
    return { location: place, works: detail };
  }

  if (!detail.includes(":")) return { location: place, works: detail };

  for (let i = 0; i < detail.length; i++) {
    if (detail[i] !== ":") continue;
    const left = detail.slice(0, i).trim();
    const right = detail.slice(i + 1).trim();
    if (!left) continue;
    if (isVendorServiceCategoryLine(left)) break;
    if (DEALER_ID_LABEL_RE.test(left)) continue;
    if (!looksLikeServiceWorkLocation(left)) continue;
    return { location: left, works: right };
  }

  return { location: place, works: detail };
}

export function normalizeAutoRecordsServiceWorkRow(
  r: AutoRecordsServiceWorkRow,
): AutoRecordsServiceWorkRow {
  const peeled = peelEmbeddedServiceWorkLocation(r.location, r.works);
  return {
    date: formatAutoRecordsDateForOutput(r.date) || r.date.trim().slice(0, 40),
    odometer: normalizeAutoRecordsOdometer(r.odometer).slice(0, 40),
    location: capitalizeServiceField(peeled.location).slice(0, AUTO_RECORDS_SERVICE_WORKS_LOCATION_MAX_LEN),
    works: formatServiceWorksLines(peeled.works).slice(0, AUTO_RECORDS_SERVICE_WORKS_MAX_LEN),
  };
}

function dateSortKey(date: string): number {
  const m = date.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return 0;
  return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
}

/** Jaunākais augšā; vienā datumā — lielāks odometrs augšā; tukšas rindas beigās. */
export function sortAutoRecordsServiceWorkRows(
  rows: AutoRecordsServiceWorkRow[],
): AutoRecordsServiceWorkRow[] {
  return [...rows].sort((a, b) => {
    const ka = dateSortKey(a.date);
    const kb = dateSortKey(b.date);
    if (ka !== kb) {
      if (ka === 0) return 1;
      if (kb === 0) return -1;
      return kb - ka;
    }
    const na = Number.parseInt(a.odometer.replace(/\D/g, ""), 10) || 0;
    const nb = Number.parseInt(b.odometer.replace(/\D/g, ""), 10) || 0;
    return nb - na;
  });
}

/** Nezināma forma (localStorage / API) → derīgas rindas ar vismaz vienu tukšu ievades rindu. */
export function normalizeAutoRecordsServiceWorkRows(raw: unknown): AutoRecordsServiceWorkRow[] {
  const list = Array.isArray(raw) ? raw : [];
  const rows: AutoRecordsServiceWorkRow[] = [];
  for (const item of list.slice(0, AUTO_RECORDS_SERVICE_WORKS_MAX_ROWS)) {
    if (!item || typeof item !== "object") continue;
    const x = item as Record<string, unknown>;
    const row = normalizeAutoRecordsServiceWorkRow({
      date: String(x.date ?? ""),
      odometer: String(x.odometer ?? ""),
      location: String(x.location ?? ""),
      works: String(x.works ?? ""),
    });
    if (!autoRecordsServiceWorkRowHasData(row)) continue;
    rows.push(row);
  }
  const sorted = mergeAutoRecordsServiceWorksByOdometer(dedupeRows(rows));
  return sorted.length > 0 ? sorted : [emptyAutoRecordsServiceWorkRow()];
}

function serviceWorkOdometerDigits(r: AutoRecordsServiceWorkRow): string {
  return r.odometer.replace(/\D/g, "");
}

function rowKey(r: AutoRecordsServiceWorkRow): string {
  return `${r.date.trim()}|${serviceWorkOdometerDigits(r)}`;
}

function parseServiceWorkDateParts(date: string): { d: number; m: number; y: number } | null {
  const m = date.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return null;
  return { d: Number(m[1]), m: Number(m[2]), y: Number(m[3]) };
}

/** Vienā mēnesī priekšroka reālai dienai pret OneAuto „01.MM.YYYY”; citādi jaunākais. */
function preferServiceWorkDate(a: string, b: string): string {
  const pa = parseServiceWorkDateParts(a);
  const pb = parseServiceWorkDateParts(b);
  if (!pa) return pb ? b : a.trim();
  if (!pb) return a.trim();
  if (pa.y === pb.y && pa.m === pb.m) {
    if (pa.d === 1 && pb.d > 1) return b.trim();
    if (pb.d === 1 && pa.d > 1) return a.trim();
  }
  return dateSortKey(a) >= dateSortKey(b) ? a.trim() : b.trim();
}

function preferServiceWorkLocation(a: string, b: string): string {
  const ta = a.replace(/\s+/g, " ").trim();
  const tb = b.replace(/\s+/g, " ").trim();
  if (!ta) return tb;
  if (!tb) return ta;
  const locA = looksLikeServiceWorkLocation(ta);
  const locB = looksLikeServiceWorkLocation(tb);
  if (locA && !locB) return ta;
  if (locB && !locA) return tb;
  return ta.length >= tb.length ? ta : tb;
}

/** OneAuto / API saraksts: vismaz 2 īsas rindas. AutoDNA rindkopa paliek vienā gabalā. */
export function looksLikeServiceWorksList(raw: string): boolean {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return false;
  const short = lines.filter((l) => l.length <= 180).length;
  return short >= Math.ceil(lines.length * 0.6);
}

/** AutoDNA / Copilot rindkopa: viens garš teksts ar teikumu robežām. */
export function looksLikeServiceWorksNarrative(raw: string): boolean {
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t || looksLikeServiceWorksList(raw)) return false;
  return looksLikeNarrativeServiceWorkLine(t);
}

function mergeServiceWorksPreferringApiList(group: AutoRecordsServiceWorkRow[]): string {
  const formatted = formatServiceWorksLines(group.map((r) => r.works).join("\n"));
  if (group.length <= 1) return formatted;
  return mergeOverlappingServiceWorkLines(
    formatted.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean),
  )
    .map(capitalizeServiceField)
    .join("\n");
}

function mergeServiceWorkGroup(group: AutoRecordsServiceWorkRow[]): AutoRecordsServiceWorkRow {
  let date = "";
  let location = "";
  let odometer = "";
  for (const r of group) {
    date = date ? preferServiceWorkDate(date, r.date) : r.date.trim();
    location = preferServiceWorkLocation(location, r.location);
    if (!odometer) odometer = r.odometer;
  }
  return {
    date: formatAutoRecordsDateForOutput(date) || date.slice(0, 40),
    odometer: normalizeAutoRecordsOdometer(odometer).slice(0, 40),
    location: capitalizeServiceField(location).slice(0, AUTO_RECORDS_SERVICE_WORKS_LOCATION_MAX_LEN),
    works: mergeServiceWorksPreferringApiList(group).slice(0, AUTO_RECORDS_SERVICE_WORKS_MAX_LEN),
  };
}

/** Dīlera vizītes tajā pašā dienā ar odometru ±150 km ir viens apmeklējums. */
export const DEALER_VISIT_SAME_DATE_MAX_KM_DIFF = 150;

function parseServiceWorkKm(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mergeDealerVisitsSameDateNearOdometer(
  rows: AutoRecordsServiceWorkRow[],
): AutoRecordsServiceWorkRow[] {
  const byDate = new Map<string, AutoRecordsServiceWorkRow[]>();
  const undated: AutoRecordsServiceWorkRow[] = [];
  for (const r of rows) {
    const key = r.date.trim();
    if (!key) {
      undated.push(r);
      continue;
    }
    const list = byDate.get(key) ?? [];
    list.push(r);
    byDate.set(key, list);
  }
  const out: AutoRecordsServiceWorkRow[] = [...undated];
  for (const group of byDate.values()) {
    const leftover = [...group];
    while (leftover.length > 0) {
      const first = leftover.shift()!;
      const kmA = parseServiceWorkKm(first.odometer);
      const pack = [first];
      for (let i = leftover.length - 1; i >= 0; i--) {
        const other = leftover[i]!;
        const kmB = parseServiceWorkKm(other.odometer);
        if (kmA == null || kmB == null) continue;
        if (Math.abs(kmA - kmB) <= DEALER_VISIT_SAME_DATE_MAX_KM_DIFF) {
          pack.push(other);
          leftover.splice(i, 1);
        }
      }
      out.push(pack.length === 1 ? first : mergeServiceWorkGroup(pack));
    }
  }
  return sortAutoRecordsServiceWorkRows(out);
}

/** Vienāds km + datumi līdz šim dienu skaitam (un tas pats serviss) = viena vizīte. */
export const SERVICE_VISIT_SAME_KM_MAX_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

function foldServiceLocation(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Tukša vieta der jebkurai; citādi nosaukumiem jāsakrīt (vai vienam jāietver otrs). */
function serviceLocationsCompatible(a: string, b: string): boolean {
  const fa = foldServiceLocation(a);
  const fb = foldServiceLocation(b);
  if (!fa || !fb || fa === fb) return true;
  if (fa.includes(fb) || fb.includes(fa)) return true;
  const head = (v: string) => v.split(" ").slice(0, 2).join(" ");
  return head(fa).length >= 5 && head(fa) === head(fb);
}

/**
 * Vai divi ieraksti ar vienādu nobraukumu ir viena un tā pati vizīte.
 * Tā pati diena, mēneša precizitātes datums („01.MM.YYYY” pret reālu dienu tajā pašā mēnesī)
 * vai līdz 7 dienām tajā pašā servisā. Citādi tās ir atsevišķas vizītes ar saviem datumiem
 * (piem. WBAUY11040F054037: 23.05.2013 un 01.10.2015 ar 8 514 km).
 * Ja kādam ierakstam datuma nav, atšķirt nevar - paliek viena vizīte.
 */
export function serviceVisitDatesAreClose(
  a: Pick<AutoRecordsServiceWorkRow, "date" | "location">,
  b: Pick<AutoRecordsServiceWorkRow, "date" | "location">,
): boolean {
  const pa = parseServiceWorkDateParts(a.date);
  const pb = parseServiceWorkDateParts(b.date);
  if (!pa || !pb) return true;
  if (pa.y === pb.y && pa.m === pb.m) {
    if (pa.d === pb.d) return true;
    if (pa.d === 1 || pb.d === 1) return true;
  }
  const days = Math.abs(dateSortKey(a.date) - dateSortKey(b.date)) / DAY_MS;
  if (days > SERVICE_VISIT_SAME_KM_MAX_DAYS) return false;
  return serviceLocationsCompatible(a.location, b.location);
}

/** Vienāds nobraukums UN tuvi datumi (sk. `serviceVisitDatesAreClose`). */
export function serviceWorkRowsAreSameVisit(
  a: AutoRecordsServiceWorkRow,
  b: AutoRecordsServiceWorkRow,
): boolean {
  const km = serviceWorkOdometerDigits(a);
  if (!km || km !== serviceWorkOdometerDigits(b)) return false;
  return serviceVisitDatesAreClose(a, b);
}

/** Viena nobraukuma rindas sadala vizītēs pēc datumu tuvuma. */
function clusterSameKmRowsByDate(group: AutoRecordsServiceWorkRow[]): AutoRecordsServiceWorkRow[][] {
  const clusters: AutoRecordsServiceWorkRow[][] = [];
  const ordered = [...group].sort((x, y) => dateSortKey(x.date) - dateSortKey(y.date));
  for (const row of ordered) {
    const hit = clusters.find((c) => c.some((other) => serviceVisitDatesAreClose(other, row)));
    if (hit) hit.push(row);
    else clusters.push([row]);
  }
  return clusters;
}

/**
 * Ieraksti ar vienādu nobraukumu → viena rinda TIKAI, ja datumi ir tuvu (tā pati vizīte).
 * Vienāds km ar lielu datumu starpību paliek atsevišķās vizītēs ar saviem datumiem.
 * Tukšs odometrs nesaista (neapvieno visus bez km).
 */
export function mergeAutoRecordsServiceWorksByOdometer(
  rows: AutoRecordsServiceWorkRow[],
): AutoRecordsServiceWorkRow[] {
  const emptyKm: AutoRecordsServiceWorkRow[] = [];
  const byKm = new Map<string, AutoRecordsServiceWorkRow[]>();
  // Datums nākotnē nav fakts (Nils 23.11.2026): šādu vizīti neglabā, nerāda un nerēķina.
  for (const r of dropFutureDatedRows(rows)) {
    const km = serviceWorkOdometerDigits(r);
    if (!km) {
      emptyKm.push(r);
      continue;
    }
    const group = byKm.get(km) ?? [];
    group.push(r);
    byKm.set(km, group);
  }
  const merged = [...byKm.values()].flatMap((group) =>
    group.length === 1
      ? [group[0]!]
      : clusterSameKmRowsByDate(group).map((c) => (c.length === 1 ? c[0]! : mergeServiceWorkGroup(c))),
  );
  return mergeDealerVisitsSameDateNearOdometer(sortAutoRecordsServiceWorkRows([...merged, ...emptyKm]));
}

function dedupeRows(rows: AutoRecordsServiceWorkRow[]): AutoRecordsServiceWorkRow[] {
  const seen = new Set<string>();
  const out: AutoRecordsServiceWorkRow[] = [];
  for (const r of rows) {
    const key = `${rowKey(r)}|${r.location.trim().toLowerCase()}|${r.works.trim().toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/**
 * Copilot rindas pievienošana: aizpilda tukšo slotu vai pieliek klāt.
 * Ja datums+odometrs jau ir tabulā, rindu neaiztiek (operatora labojumi paliek).
 */
export function mergeAutoRecordsServiceWorkRow(
  existing: AutoRecordsServiceWorkRow[],
  incoming: AutoRecordsServiceWorkRow,
): AutoRecordsServiceWorkRow[] {
  const row = normalizeAutoRecordsServiceWorkRow(incoming);
  if (!autoRecordsServiceWorkRowHasData(row)) return existing;
  if (isImpossibleFutureDate(row.date)) return dropFutureDatedRows(existing);

  let withData = dropFutureDatedRows(existing.filter(autoRecordsServiceWorkRowHasData));
  const key = rowKey(row);
  const km = serviceWorkOdometerDigits(row);
  if (!oneautoWorksNeedLvTranslation(row.works)) {
    // Svaigs LV tulkojums aizstāj tās pašas vizītes svešvalodas tekstu, citādi atkārtota ielāde paliek vāciski.
    const isStaleForeign = (r: AutoRecordsServiceWorkRow) =>
      (rowKey(r) === key || serviceWorkRowsAreSameVisit(r, row)) &&
      oneautoWorksNeedLvTranslation(r.works);
    const stale = withData.filter(isStaleForeign);
    if (stale.length > 0) {
      const keptLocation = row.location.trim() || stale.find((r) => r.location.trim())?.location || "";
      withData = withData.filter((r) => !isStaleForeign(r));
      return mergeAutoRecordsServiceWorkRow(withData, { ...row, location: keptLocation });
    }
  } else {
    // Netulkota rinda (piem. vecā oneauto bloka fold) nedrīkst atgriezt vācisko tekstu jau pārtulkotā vizītē.
    const isSameVisitLv = (r: AutoRecordsServiceWorkRow) =>
      (rowKey(r) === key || serviceWorkRowsAreSameVisit(r, row)) &&
      !oneautoWorksNeedLvTranslation(r.works);
    if (withData.some(isSameVisitLv)) {
      if (!row.location.trim()) return existing;
      return withData.map((r) => (isSameVisitLv(r) && !r.location.trim() ? { ...r, location: row.location } : r));
    }
  }
  if (withData.some((r) => rowKey(r) === key)) {
    const incomingNarr =
      looksLikeServiceWorksNarrative(incoming.works) ||
      looksLikeNarrativeServiceWorkLine(incoming.works.replace(/\s+/g, " "));
    const filled = withData.map((r) => {
      if (rowKey(r) !== key) return r;
      const location = !r.location.trim() && row.location.trim() ? row.location : r.location;
      const existNarr = looksLikeServiceWorksNarrative(r.works);
      const works =
        existNarr && !incomingNarr
          ? row.works
          : formatServiceWorksLines(r.works);
      return { ...r, location, works: works.slice(0, AUTO_RECORDS_SERVICE_WORKS_MAX_LEN) };
    });
    return sortAutoRecordsServiceWorkRows(filled.length > 0 ? filled : [row]);
  }
  if (km) {
    // Tikai tā pati vizīte (vienāds km + tuvi datumi); vecāka vizīte ar to pašu km paliek savā rindā.
    const sameKm = withData.filter((r) => serviceWorkRowsAreSameVisit(r, row));
    if (sameKm.length > 0) {
      const others = withData.filter((r) => !sameKm.includes(r));
      return sortAutoRecordsServiceWorkRows([...others, mergeServiceWorkGroup([...sameKm, row])]);
    }
  }
  if (withData.length >= AUTO_RECORDS_SERVICE_WORKS_MAX_ROWS) return existing;
  return sortAutoRecordsServiceWorkRows([...withData, row]);
}

/**
 * Vairāku rindu ielāde vienā gājienā (OneAuto / CheckThisReg / CARFAX / ielīmējums).
 * 27.12 (Multivan): divi OEM notikumi ar vienu datumu + km - pirmais aizpildīja rindu, otrā darbus
 * («Servisa piezīme») `mergeAutoRecordsServiceWorkRow` izmeta, jo «rinda jau ir» (operatora aizsardzība).
 * Tāpēc vienas ielādes rindas ar vienādu datumu + km vispirms apvieno vienā (darbi kopā), tad sapludina
 * ar esošo tabulu - esošā (arī operatora labotā) rinda paliek kā līdz šim.
 */
export function mergeAutoRecordsServiceWorkRows(
  existing: AutoRecordsServiceWorkRow[],
  incoming: readonly AutoRecordsServiceWorkRow[],
): AutoRecordsServiceWorkRow[] {
  const groups: AutoRecordsServiceWorkRow[][] = [];
  const byKey = new Map<string, AutoRecordsServiceWorkRow[]>();
  for (const raw of incoming) {
    const row = normalizeAutoRecordsServiceWorkRow(raw);
    if (!autoRecordsServiceWorkRowHasData(row)) continue;
    const key = row.date.trim() && serviceWorkOdometerDigits(row) ? rowKey(row) : "";
    const hit = key ? byKey.get(key) : undefined;
    if (hit) {
      hit.push(row);
      continue;
    }
    const group = [row];
    groups.push(group);
    if (key) byKey.set(key, group);
  }
  let rows = existing;
  for (const group of groups) {
    rows = mergeAutoRecordsServiceWorkRow(rows, group.length === 1 ? group[0]! : mergeServiceWorkGroup(group));
  }
  return rows;
}

const SERVICE_TEXT_LINE_RE = /^(\d{1,2}(?:\.\d{1,2})?\.\d{4})\.?\s*\|(.*)$/;

const LOCATION_PART_RE = new RegExp(`^(?:${SERVICE_WORKS_LOCATION_LABEL}|vieta)\\s*:\\s*(.+)$`, "i");

/**
 * Teksta rindas („01.12.2023 | 47 521 km | Regulārā apkope: eļļas maiņa | Vieta: BMW Bonn”)
 * → tabulas rindas. Ļauj pārnest esošo brīvā teksta lauku uz strukturēto tabulu.
 */
export function parseAutoRecordsServiceWorkLines(text: string): AutoRecordsServiceWorkRow[] {
  const rows: AutoRecordsServiceWorkRow[] = [];
  for (const raw of text.replace(/\u00a0/g, " ").split(/\r?\n/)) {
    const line = raw.trim();
    const m = line.match(SERVICE_TEXT_LINE_RE);
    if (!m) continue;
    const rest = m[2] ?? "";
    const parts = rest.split("|").map((p) => p.trim());
    const kmPart = parts[0] ?? "";
    const isKm = /^[\d\s]+(km)?$/i.test(kmPart) && /\d/.test(kmPart);
    const odometer = isKm ? normalizeAutoRecordsOdometer(kmPart) : "";
    const detailParts = isKm ? parts.slice(1) : parts;
    let location = "";
    const workParts: string[] = [];
    for (const part of detailParts) {
      const hit = part.match(LOCATION_PART_RE);
      if (hit && !location) location = (hit[1] ?? "").trim();
      else workParts.push(part);
    }
    const works = workParts.join(" | ").trim();
    if (!works) continue;
    rows.push(normalizeAutoRecordsServiceWorkRow({ date: m[1]!, odometer, location, works }));
  }
  return mergeAutoRecordsServiceWorksByOdometer(dedupeRows(rows));
}

const DEALER_NARRATIVE_LINE_RE =
  /^(\d{1,2})\.(\d{4})\.\s*\(([\d\s.,]+)\s*km\s*[| ]\s*[^)]*?\)\s*[:;.]?\s*(.*)$/i;

/**
 * Dīlera servisa narratīvs („02.2026. (278 484 km | Vācija): Veikta regulārā apkope…”)
 * → tabulas rindas ar veiktajiem darbiem. Nobraukuma tabula šo aprakstu neglabā.
 */
export function parseDealerNarrativeServiceWorks(raw: string): AutoRecordsServiceWorkRow[] {
  const text = raw.replace(/\u00a0/g, " ").replace(/\r\n?/g, "\n");
  const rows: AutoRecordsServiceWorkRow[] = [];
  for (const line of text.split("\n")) {
    const s = line.trim().replace(/[;\s]+$/g, "");
    if (!s) continue;
    const m = DEALER_NARRATIVE_LINE_RE.exec(s);
    if (!m) continue;
    const month = Number.parseInt(m[1] ?? "", 10);
    const year = Number.parseInt(m[2] ?? "", 10);
    if (month < 1 || month > 12 || year < 1980 || year > 2100) continue;
    const works = (m[4] ?? "").trim();
    if (!works) continue;
    rows.push(
      normalizeAutoRecordsServiceWorkRow({
        date: `01.${String(month).padStart(2, "0")}.${year}`,
        odometer: m[3] ?? "",
        location: "",
        works,
      }),
    );
  }
  return mergeAutoRecordsServiceWorksByOdometer(dedupeRows(rows));
}

function groupDigits(value: string): string {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Odometrs tabulā / PDF: „47 521 km”. */
export function formatServiceWorkOdometer(odometer: string): string {
  const digits = odometer.replace(/\D/g, "");
  // 17.12 (Nils): «0 km» (piem. dīlera «Piegāde» bez rādījuma) nav nobraukums - km birku nerāda.
  if (!digits || /^0+$/.test(digits)) return "";
  return `${groupDigits(digits)} km`;
}

/** Odometra lauks aizpildīts, bet tas ir 0 (nav reāls rādījums) - PDF rāda «km nav norādīts». */
export function serviceWorkOdometerIsZero(odometer: string): boolean {
  const digits = (odometer ?? "").replace(/\D/g, "");
  return digits.length > 0 && /^0+$/.test(digits);
}

/** Teksta izvads (AI konteksts, plain-text eksports). */
export function autoRecordsServiceWorkRowsToPlainText(rows: AutoRecordsServiceWorkRow[]): string {
  return sortAutoRecordsServiceWorkRows(rows.filter(autoRecordsServiceWorkRowIsPrintable))
    .map((r) =>
      [
        r.date,
        formatServiceWorkOdometer(r.odometer),
        r.works.replace(/\n+/g, "; "),
        r.location.trim() ? `${SERVICE_WORKS_LOCATION_LABEL}: ${r.location.trim()}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
    )
    .join("\n");
}
