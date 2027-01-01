/**
 * OFICIĀLĀ DĪLERA DATI PDF: kopsavilkuma josla, vizīšu birkas, „Periods bez ierakstiem” marķieri
 * un lielo darbu karte. Tikai fakti, bez verdikta un bez EUR.
 */
import { pdfBigcardClass, pdfBigcardIconHtml, type PdfBigcardIcon } from "@/lib/pdf-bigcard";
import {
  extractDealerFactsFromServiceWorks,
  type DealerFact,
  type DealerFacts,
} from "@/lib/admin-ai-dealer-facts";
import {
  dealerAccidentZoneDetail,
  dealerAssemblyReplacedDetail,
  dealerMajorWorkCategory,
  isMajorAssemblyRepairWork,
  MAJOR_ASSEMBLY_SPECS,
  majorAssemblyLabel,
  type DealerMajorWorkCategory,
  type DealerMajorWorkHit,
} from "@/lib/dealer-major-works";
import {
  applyDealerMajorWorkOverrides,
  type DealerMajorWorkOverride,
} from "@/lib/dealer-major-works-overrides";
import {
  translateClientReportNone,
  translateClientReportStatic,
  translateClientReportYesNo,
  type ClientReportLang,
} from "@/lib/client-report-i18n";
import {
  formatServiceWorkOdometer,
  serviceVisitDatesAreClose,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import {
  findDealerOdometerOutliers,
  monthsSinceLastDealerRecord,
} from "@/lib/dealer-odometer-checks";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import {
  dealerInfoOnlyKind,
  dealerLastInfoRecordNote,
  withoutDealerInfoOnlyRows,
  type DealerInfoOnlyKind,
} from "@/lib/service-term-meanings";
import { formatDealerGapMonths } from "@/lib/dealer-gap-format";
import { OIL_DEALER_GAP_KM, OIL_DEALER_GAP_MONTHS } from "@/lib/oil-change-intervals";
import { stripPartNumbersFromWorkLine } from "@/lib/service-works-lines";
import {
  KEY_READ_HISTORY_LABEL,
  looksLikeCbsKeyReadWorks,
} from "@/lib/vendor-service-history";

export {
  classifyDealerVisitKind,
  classifyDealerVisitKinds,
  classifyDealerWorkLine,
  dealerVisitKindLabel,
  isDealerVisitWithoutDetails,
  type DealerVisitKind,
  type DealerVisitKinds,
} from "@/lib/dealer-visit-kind";

export { formatDealerGapMonths } from "@/lib/dealer-gap-format";

export const DEALER_PDF_GAP_KM = OIL_DEALER_GAP_KM;
export const DEALER_PDF_GAP_MONTHS = OIL_DEALER_GAP_MONTHS;


export type DealerVisitGap = {
  months: number | null;
  km: number | null;
};

export type { DealerMajorWorkHit };

export type DealerVisitSummary = {
  visitCount: number;
  firstDate: string;
  lastDate: string;
  lastKm: string;
  longestGap: DealerVisitGap | null;
  /**
   * Pēdējais dīlera ieraksts (arī informatīvs: atslēgas nolasīšana, dīlera piezīme) - auto bija pie dīlera,
   * odometrs nolasīts (03.12). `lastDate` / `lastKm` ir pēdējā SERVISA vizīte.
   */
  firstRecordDate: string;
  lastRecordDate: string;
  lastRecordKm: string;
  /** Ja pēdējais ieraksts ir informatīvs un vēlāks par pēdējo vizīti - tā veids; citādi null. */
  lastRecordInfoKind: DealerInfoOnlyKind | null;
  /** Informatīvie ieraksti garākā pārtraukuma iekšienē (starp vizītēm) - AI kontekstam. */
  longestGapInfoRecords: { date: string; kind: DealerInfoOnlyKind }[];
  /** Mēneši no pēdējā dīlera ieraksta (arī informatīvā) līdz atskaites dienai. */
  monthsSinceLast: number | null;
  campaignsDone: boolean;
  majorWorks: DealerMajorWorkHit[];
};


function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseKm(odometer: string): number | null {
  const digits = odometer.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function monthsBetween(fromMs: number, toMs: number): number | null {
  if (!fromMs || !toMs || toMs < fromMs) return null;
  const days = (toMs - fromMs) / (24 * 60 * 60 * 1000);
  if (days < 20) return null;
  return Math.round(days / 30.437);
}

function groupDigits(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function chronoRows(rows: readonly AutoRecordsServiceWorkRow[]): AutoRecordsServiceWorkRow[] {
  return [...rows].sort((a, b) => {
    const ta = parseDotOrIsoDateToMs(a.date);
    const tb = parseDotOrIsoDateToMs(b.date);
    if (ta !== tb) return ta - tb;
    return (parseKm(a.odometer) ?? 0) - (parseKm(b.odometer) ?? 0);
  });
}


export function isDealerPdfKeyReadRow(row: AutoRecordsServiceWorkRow): boolean {
  return looksLikeCbsKeyReadWorks(row.works ?? "") || /^key\s*read(\s*history)?$/i.test(row.works.trim());
}

export function isDealerPdfEmptyMileageRow(row: AutoRecordsServiceWorkRow): boolean {
  const works = (row.works ?? "").replace(/\s+/g, " ").trim();
  const location = (row.location ?? "").trim();
  return !works && !location && Boolean(row.date.trim() || row.odometer.trim());
}

/** Dīlera-only: rāda arī Key Read un km-tikai punktus. Kombinētā produktā slēpj. */
export function filterDealerPdfVisitRows(
  rows: readonly AutoRecordsServiceWorkRow[],
  condenseRecords: boolean,
): AutoRecordsServiceWorkRow[] {
  if (!condenseRecords) return [...rows];
  return rows.filter((row) => !isDealerPdfKeyReadRow(row) && !isDealerPdfEmptyMileageRow(row));
}

/** Opel / GM ražotāja kampaņas kods darba rindā: «13-R-055», «15-C-038», «13-P-058». */
const GM_CAMPAIGN_CODE_RE = /(?<![\w-])\d{2}-[A-Z]-\d{3}(?![\w-])/;

export function dealerPdfWorkLines(raw: string, opts?: { hideKeyReadLines?: boolean }): string[] {
  return raw
    .split(/\n+/)
    .map((line) => stripPartNumbersFromWorkLine(line))
    // Pēc koda izņemšanas («E150048 - Starpdzesētāja …») rindas sākumā nepaliek defise.
    .map((line) => line.trim().replace(/^[-:;,]\s+/, ""))
    .filter((line) => {
      if (!line) return false;
      if (opts?.hideKeyReadLines) {
        if (/^key\s*read(\s*history)?$/i.test(line)) return false;
        if (line.toLowerCase() === KEY_READ_HISTORY_LABEL.toLowerCase()) return false;
      }
      return true;
    });
}

export function isDealerServiceGap(gap: DealerVisitGap | null | undefined): boolean {
  if (!gap) return false;
  if (gap.km != null && gap.km > DEALER_PDF_GAP_KM) return true;
  if (gap.months != null && gap.months > DEALER_PDF_GAP_MONTHS) return true;
  return false;
}

export function visitGapBetween(
  older: AutoRecordsServiceWorkRow,
  newer: AutoRecordsServiceWorkRow,
  opts?: { ignoreKm?: boolean },
): DealerVisitGap | null {
  const fromMs = parseDotOrIsoDateToMs(older.date);
  const toMs = parseDotOrIsoDateToMs(newer.date);
  // Izlecošs odometra rādījums (pārrakstīšanās) robu kilometros neskaitās - paliek tikai laiks.
  const fromKm = opts?.ignoreKm ? null : parseKm(older.odometer);
  const toKm = opts?.ignoreKm ? null : parseKm(newer.odometer);
  const months = fromMs && toMs ? monthsBetween(fromMs, toMs) : null;
  const km = fromKm != null && toKm != null && toKm > fromKm ? toKm - fromKm : null;
  if (months == null && km == null) return null;
  return { months, km };
}

/**
 * Robs starp divām secīgām vizītēm; ja kādai no tām odometrs izkrīt no secības
 * (sk. `findDealerOdometerOutliers`), km daļu neņem.
 */
export function dealerVisitGapResolver(
  rows: readonly AutoRecordsServiceWorkRow[],
): (older: AutoRecordsServiceWorkRow, newer: AutoRecordsServiceWorkRow) => DealerVisitGap | null {
  const outliers = findDealerOdometerOutliers(rows);
  return (older, newer) =>
    visitGapBetween(older, newer, { ignoreKm: outliers.has(older) || outliers.has(newer) });
}

/**
 * Garākais pārtraukums - pēc faktiskā laika, nevis noapaļotiem mēnešiem (27.12: 11,5 un 11,9 mēn. abi kļūst par 12,
 * un uzvarēja īsākais ar vairāk km). Km izšķir tikai pie vienāda laika. Rādītie km ir tā paša posma.
 */
function longestGapWithEnds(
  rows: readonly AutoRecordsServiceWorkRow[],
): { gap: DealerVisitGap; from: AutoRecordsServiceWorkRow; to: AutoRecordsServiceWorkRow } | null {
  const chrono = chronoRows(rows);
  const gapBetween = dealerVisitGapResolver(chrono);
  let best: { gap: DealerVisitGap; from: AutoRecordsServiceWorkRow; to: AutoRecordsServiceWorkRow } | null = null;
  let bestMs = 0;
  for (let i = 1; i < chrono.length; i++) {
    const from = chrono[i - 1]!;
    const to = chrono[i]!;
    const gap = gapBetween(from, to);
    if (!gap) continue;
    const km = gap.km ?? 0;
    if ((gap.months ?? 0) === 0 && km === 0) continue;
    const ms = gap.months == null ? 0 : parseDotOrIsoDateToMs(to.date) - parseDotOrIsoDateToMs(from.date);
    if (!best || ms > bestMs || (ms === bestMs && km > (best.gap.km ?? 0))) {
      best = { gap, from, to };
      bestMs = ms;
    }
  }
  return best;
}

function factKmLabel(fact: DealerFact): string {
  if (fact.odometerKm == null) return "";
  return `${groupDigits(fact.odometerKm)} km`;
}

/**
 * Atpazīšanas teksts ar saglabātām rindām: oriģināls (`works`) + LV rindas. Saplūdinātos
 * `worksOriginal` / `worksLv` lieto tikai, ja rindu versijas nav (vecie fakti).
 */
function factSearchText(fact: DealerFact): string {
  if (fact.worksLvLines != null) {
    return [...new Set([fact.works, fact.worksLvLines].filter(Boolean))].join("\n");
  }
  return [fact.works, fact.worksOriginal, fact.worksLv].filter(Boolean).join("\n");
}

function automaticMajorWorkHits(facts: DealerFacts): DealerMajorWorkHit[] {
  const out: DealerMajorWorkHit[] = [];
  for (const spec of MAJOR_ASSEMBLY_SPECS) {
    const matches = facts.rows.filter((fact) => isMajorAssemblyRepairWork(factSearchText(fact), spec.id));
    if (matches.length === 0) continue;
    const toHit = (fact: DealerFact): DealerMajorWorkHit => ({
      id: spec.id,
      label: spec.label,
      factId: fact.id,
      date: fact.date,
      km: factKmLabel(fact),
    });
    // Negadījumi: katrs atsevišķi (katrs ir svarīgs).
    if (dealerMajorWorkCategory(spec.id) === "accident") {
      out.push(...matches.map(toHit));
      continue;
    }
    // Mehāniskais mezgls: PĒDĒJĀ reize (pircējam svarīgākā) un cik reižu fiksēts kopā.
    const last = matches[matches.length - 1]!;
    out.push({
      ...toHit(last),
      ...(matches.length > 1
        ? { count: matches.length, earlierFactIds: matches.slice(0, -1).map((f) => f.id) }
        : {}),
    });
  }
  return out;
}

/**
 * Operatora labojums, kas saglabāts agrākai tā paša mezgla reizei (kad rādīja pirmo reizi),
 * paliek spēkā arī tagad, kad automātiskais trāpījums ir pēdējā reize.
 */
function overridesForLatestHits(
  automatic: readonly DealerMajorWorkHit[],
  overrides: readonly DealerMajorWorkOverride[] | null | undefined,
): readonly DealerMajorWorkOverride[] | null | undefined {
  if (!overrides || overrides.length === 0) return overrides;
  const keys = new Set(overrides.map((o) => o.key));
  const extra: DealerMajorWorkOverride[] = [];
  for (const hit of automatic) {
    const ownKey = `${hit.id}@${hit.factId}`;
    if (keys.has(ownKey)) continue;
    for (const earlier of hit.earlierFactIds ?? []) {
      const ov = overrides.find((o) => o.key === `${hit.id}@${earlier}`);
      if (!ov) continue;
      // Datums / km / D-ID no vecās reizes nedrīkst pārrakstīt pēdējo reizi.
      extra.push({
        key: ownKey,
        action: ov.action,
        ...(ov.assemblyId ? { assemblyId: ov.assemblyId } : {}),
        ...(ov.label ? { label: ov.label } : {}),
      });
      break;
    }
  }
  return extra.length > 0 ? [...overrides, ...extra] : overrides;
}

export function collectDealerMajorWorkHits(
  facts: DealerFacts,
  overrides?: readonly DealerMajorWorkOverride[] | null,
): DealerMajorWorkHit[] {
  const automatic = automaticMajorWorkHits(facts);
  return applyDealerMajorWorkOverrides(automatic, overridesForLatestHits(automatic, overrides));
}

export function buildDealerVisitSummary(
  rows: readonly AutoRecordsServiceWorkRow[],
  facts?: DealerFacts | null,
  overrides?: readonly DealerMajorWorkOverride[] | null,
  nowMs: number = Date.now(),
): DealerVisitSummary | null {
  // 02.12: pasūtījuma melnrakstā pēc noklusējuma ir viena tukša servisa rinda - to neskaita kā vizīti
  // (citādi «nav datu» PDF rādīja «Vizītes 1» bez datuma un ieraksta).
  rows = rows.filter(
    (r) => Boolean(String(r.date ?? "").trim() || String(r.odometer ?? "").trim() || String(r.works ?? "").trim()),
  );
  if (rows.length === 0) return null;
  const resolvedFacts = facts ?? extractDealerFactsFromServiceWorks(rows);
  // 03.12 (servisa terminu vārdnīca): pirmspārdošanas sagatavošana, dīlera piezīme, atslēgas nolasījums,
  // programmatūras biļetens NAV servisa vizītes - neskaita vizītēs, periodos un «pēdējā vizīte».
  // Kampaņas / lielie mezgli - no visiem ierakstiem. Ja ir tikai informatīvie - rāda tos (nav tukšuma).
  // Pēdējais dīlera ieraksts un svaigums - no VISIEM ierakstiem (auto tomēr bija pie dīlera, koordinators 03.12).
  const visits = withoutDealerInfoOnlyRows(rows);
  const counted = visits.length > 0 ? visits : rows;
  const chrono = chronoRows(counted);
  const first = chrono[0]!;
  const last = chrono[chrono.length - 1]!;
  const all = chronoRows(rows);
  const lastRecord = all[all.length - 1]!;
  const lastRecordLater =
    lastRecord !== last &&
    (parseDotOrIsoDateToMs(lastRecord.date) > parseDotOrIsoDateToMs(last.date) ||
      (parseKm(lastRecord.odometer) ?? 0) > (parseKm(last.odometer) ?? 0));
  // Pārtraukums starp apkopēm; ja pēc pēdējās vizītes ir vēlāks informatīvs ieraksts (atslēgas nolasīšana
  // 2026, pēdējā apkope 2012), arī tas periods ir «bez apkopēm» - to salīdzina kā vēl vienu posmu.
  const lg = longestGapWithEnds(lastRecordLater && visits.length > 0 ? [...chrono, lastRecord] : chrono);
  const longestGapInfoRecords: { date: string; kind: DealerInfoOnlyKind }[] = [];
  if (lg) {
    const fromMs = parseDotOrIsoDateToMs(lg.from.date);
    const toMs = parseDotOrIsoDateToMs(lg.to.date);
    for (const r of all) {
      const kind = dealerInfoOnlyKind(r.works ?? "");
      const ms = parseDotOrIsoDateToMs(r.date);
      if (kind && ms && fromMs && toMs && ms > fromMs && (ms < toMs || r === lg.to)) {
        longestGapInfoRecords.push({ date: r.date.trim(), kind });
      }
    }
  }
  return {
    visitCount: visits.length,
    firstDate: first.date.trim(),
    lastDate: last.date.trim(),
    lastKm: formatServiceWorkOdometer(last.odometer),
    firstRecordDate: all[0]!.date.trim(),
    lastRecordDate: lastRecord.date.trim(),
    lastRecordKm: formatServiceWorkOdometer(lastRecord.odometer),
    lastRecordInfoKind: lastRecordLater ? dealerInfoOnlyKind(lastRecord.works ?? "") : null,
    longestGap: lg?.gap ?? null,
    longestGapInfoRecords,
    monthsSinceLast: monthsSinceLastDealerRecord(all, nowMs),
    // Kampaņa var būt viena no vairākiem vizītes darbiem (Opel «13-R-055» 02.01.2027) - tad vizītes veids nav «campaign».
    campaignsDone:
      resolvedFacts.rows.some((r) => r.kind === "campaign") || rows.some((r) => GM_CAMPAIGN_CODE_RE.test(r.works ?? "")),
    majorWorks: collectDealerMajorWorkHits(resolvedFacts, overrides),
  };
}

/**
 * Pēdējais dīlera ieraksts ir informatīvs un vēlāks par pēdējo vizīti (piem. atslēgas nolasīšana 2026,
 * pēdējā apkope 2012): pelēka rinda zem kopsavilkuma - auto pie dīlera bija, bet apkope nav fiksēta.
 */
function lastRecordNoteHtml(summary: DealerVisitSummary, lang: ClientReportLang): string {
  if (!summary.lastRecordInfoKind || !summary.lastRecordDate) return "";
  const text = dealerLastInfoRecordNote(summary.lastRecordInfoKind, summary.lastRecordDate, lang);
  return `<p class="pdf-svc-empty">${escapeHtml(text)}</p>`;
}

/** „15 mēneši, 51 933 km” - periods bez ierakstiem. */
export function formatDealerGapValue(gap: DealerVisitGap, lang: ClientReportLang = "lv"): string {
  const parts: string[] = [];
  if (gap.months != null) parts.push(formatDealerGapMonths(gap.months, lang));
  if (gap.km != null) parts.push(`${groupDigits(gap.km)} km`);
  return parts.join(", ");
}

const SHORT_DURATION_UNITS: Record<ClientReportLang, { y: string; m: string }> = {
  lv: { y: "g.", m: "mēn." },
  en: { y: "yr", m: "mo" },
  ru: { y: "г.", m: "мес." },
  de: { y: "J.", m: "Mon." },
};

/** Kartītes galvenā vērtība īsi (Nils 04.12): «6 g. 1 mēn.», «6 yr 1 mo», «6 г. 1 мес.», «6 J. 1 Mon.». */
export function formatShortMonthsDuration(months: number, lang: ClientReportLang = "lv"): string {
  const u = SHORT_DURATION_UNITS[lang] ?? SHORT_DURATION_UNITS.lv;
  const total = Math.max(0, Math.round(months));
  const y = Math.floor(total / 12);
  const m = total % 12;
  if (y === 0) return `${m} ${u.m}`;
  return m === 0 ? `${y} ${u.y}` : `${y} ${u.y} ${m} ${u.m}`;
}

/** Etiķete laika joslā un kopsavilkumā („robs” ir žargons - Nils 23.11). */
export const DEALER_GAP_LABEL = "Periods bez ierakstiem";
/** Kartītes etiķete īsa, lai neplīst 2 rindās (Nils 27.11: garais teksts lauza kartīti). */
export const DEALER_LONGEST_GAP_LABEL = "Garākais pārtraukums";

export function buildDealerVisitSummaryHtml(
  rows: readonly AutoRecordsServiceWorkRow[],
  facts?: DealerFacts | null,
  lang: ClientReportLang = "lv",
  overrides?: readonly DealerMajorWorkOverride[] | null,
  nowMs: number = Date.now(),
): string {
  const summary = buildDealerVisitSummary(rows, facts, overrides, nowMs);
  if (!summary) return "";
  const t = (lv: string) => translateClientReportStatic(lv, lang);
  const none = translateClientReportNone(lang);
  const gap = summary.longestGap;
  // 04.12 (Nils): «6 gadi 1 mēnesis, 40 865 km» lauza kartīti - viena rinda īsā formā «6 g. 1 mēn. · 40 865 km»
  // (nedaudz mazāks fonts tieši šai vērtībai, bez otrās rindas).
  const gapText = gap
    ? [gap.months != null ? formatShortMonthsDuration(gap.months, lang) : "", gap.km != null ? `${groupDigits(gap.km)} km` : ""]
        .filter(Boolean)
        .join(" · ") || none
    : none;
  // Kampaņas: „Jā” tikai, ja dīlera ierakstos ir kampaņa. Ja nav - tas ir datu trūkums, nevis
  // apliecinājums, ka kampaņu nav bijis (Nils 22.11: nemelot „Nē”), tāpēc „Nav datu” neitrāli pelēkā (Nils 03.12: datu trūkums nav risks).
  const campaigns = summary.campaignsDone
    ? translateClientReportYesNo(true, lang)
    : translateClientReportStatic("Nav datu", lang);
  // 17.12 (Nils): «Lielie mezgli» kartītes nav - tie paši darbi ir atsevišķajā blokā «Lielie darbi».
  const cells: { k: string; v: string; sub?: string; missing?: boolean; compact?: boolean }[] = [
    { k: t("Vizītes"), v: String(summary.visitCount) },
    { k: t("Pirmā vizīte"), v: summary.firstDate || none },
    { k: t("Pēdējā vizīte"), v: summary.lastDate || none },
    // Odometrs no pēdējā dīlera ieraksta (arī atslēgas nolasīšanas) - reāls rādījums.
    { k: t("Pēdējais dīlera km"), v: summary.lastRecordKm || summary.lastKm || none },
    { k: t(DEALER_LONGEST_GAP_LABEL), v: gapText, compact: gapText.length > 14 },
    {
      k: t("Kopš pēdējā ieraksta"),
      v: summary.monthsSinceLast != null ? `${summary.monthsSinceLast} ${t("mēn.")}` : none,
    },
    { k: t("Kampaņas veiktas"), v: campaigns, missing: !summary.campaignsDone },
  ];
  // 18.12 (Nils): servisa kopsavilkums - CSDD stila kartītes ar līniju ikonu (kopīgā .pdf-bigcard).
  const icons: PdfBigcardIcon[] = ["svc", "cal", "cal", "odo", "cal", "cal", "recall"];
  return `<div class="pdf-svc-summary pdf-svc-summary--cards" role="region" aria-label="${escapeHtml(t("Dīlera kopsavilkums"))}">
    ${cells
      .map(
        (c, i) =>
          `<div class="pdf-svc-summary__cell ${pdfBigcardClass("ok")}${c.missing ? " pdf-svc-summary__cell--nodata" : ""}">${pdfBigcardIconHtml(icons[i] ?? "list")}<span class="pdf-bigcard__lab">${escapeHtml(c.k)}</span><b${c.compact ? ' class="pdf-svc-summary__v--compact"' : ""}>${escapeHtml(c.v)}</b>${c.sub ? `<i class="pdf-svc-summary__sub">${escapeHtml(c.sub)}</i>` : ""}</div>`,
      )
      .join("")}
  </div>${lastRecordNoteHtml(summary, lang)}`;
}

/** Apvienotās kartiņas vārdi, kas NAV STATIC_TRANSLATIONS atslēgas (sweep neaizvieto «vizīte» citos tekstos). */
const VISIT_SINGULAR: Record<ClientReportLang, string> = { lv: "vizīte", en: "visit", ru: "визит", de: "Besuch" };

function dealerDatesMatch(a: string, b: string): boolean {
  const x = a.trim();
  const y = b.trim();
  if (!x || !y) return false;
  if (x === y) return true;
  const mx = parseDotOrIsoDateToMs(x);
  const my = parseDotOrIsoDateToMs(y);
  return Boolean(mx && my && mx === my);
}

/**
 * Nils 09.12 (makets #p3 A): dīlera vizīšu kopsavilkums APVIENOTS ar nobraukuma kartiņu zem grafika.
 * Kreisi sākuma km + datums («pirmā vizīte»), labi beigu km + datums («pēdējā vizīte»), vidū līnija ar
 * «N vizītes · M rādījumi»; zem līnijas 4 fakti. Dublikāti (pirmā/pēdējā vizīte, pēdējais dīlera km) nav kā atsevišķi lauki.
 * Atdod "", ja vizīšu datu nav (tad vāks rāda parasto kartiņu).
 */
export function buildDealerVisitSummaryCardHtml(
  rows: readonly AutoRecordsServiceWorkRow[],
  span: { firstKm: string; lastKm: string; firstDate: string; lastDate: string; readingsLabel: string },
  facts?: DealerFacts | null,
  lang: ClientReportLang = "lv",
  overrides?: readonly DealerMajorWorkOverride[] | null,
  nowMs: number = Date.now(),
): string {
  const summary = buildDealerVisitSummary(rows, facts, overrides, nowMs);
  if (!summary || (!span.firstKm && !span.lastKm)) return "";
  const t = (lv: string) => translateClientReportStatic(lv, lang);
  const none = translateClientReportNone(lang);
  const gap = summary.longestGap;
  const gapText = gap
    ? [gap.months != null ? formatShortMonthsDuration(gap.months, lang) : "", gap.km != null ? `${groupDigits(gap.km)} km` : ""]
        .filter(Boolean)
        .join(" · ") || none
    : none;
  const campaigns = summary.campaignsDone
    ? translateClientReportYesNo(true, lang)
    : translateClientReportStatic("Nav datu", lang);
  const visits = `${summary.visitCount} ${summary.visitCount === 1 ? VISIT_SINGULAR[lang] ?? VISIT_SINGULAR.lv : t("vizītes")}`;
  const firstTag = dealerDatesMatch(span.firstDate, summary.firstDate) ? t("pirmā vizīte") : t("pirmais ieraksts");
  const lastTag = dealerDatesMatch(span.lastDate, summary.lastDate) ? t("pēdējā vizīte") : t("pēdējais ieraksts");
  const facts3: { k: string; v: string; sub?: string; nd?: boolean; compact?: boolean }[] = [
    { k: t(DEALER_LONGEST_GAP_LABEL), v: gapText, nd: !gap || gapText === none, compact: gapText.length > 14 },
    {
      k: t("Kopš pēdējā ieraksta"),
      v: summary.monthsSinceLast != null ? `${summary.monthsSinceLast} ${t("mēn.")}` : none,
      nd: summary.monthsSinceLast == null,
    },
    { k: t("Kampaņas veiktas"), v: campaigns, nd: !summary.campaignsDone },
  ];
  const point = (km: string, meta: string, end: boolean) =>
    km
      ? `<div class="pdf-dsum__pt${end ? " pdf-dsum__pt--end" : ""}"><b>${escapeHtml(km)}</b><i>${escapeHtml(meta)}</i></div>`
      : `<div class="pdf-dsum__pt${end ? " pdf-dsum__pt--end" : ""}"></div>`;
  const metaFirst = [span.firstDate, firstTag].filter(Boolean).join(" · ");
  const metaLast = [span.lastDate, lastTag].filter(Boolean).join(" · ");
  const midText = [visits, span.readingsLabel].filter(Boolean).join(" · ");
  return `<div class="pdf-dsum" role="region" aria-label="${escapeHtml(t("Dīlera kopsavilkums"))}">
    <div class="pdf-dsum__row">${point(span.firstKm, metaFirst, false)}<div class="pdf-dsum__mid"><span>${escapeHtml(midText)}</span></div>${point(span.lastKm, metaLast, true)}</div>
    <div class="pdf-dsum__facts">${facts3
      .map(
        (c) =>
          `<div class="pdf-dsum__fact${c.nd ? " pdf-dsum__fact--nd" : ""}"><span>${escapeHtml(c.k)}</span><b${c.compact ? ' class="pdf-dsum__v--compact"' : ""}>${escapeHtml(c.v)}</b>${c.sub ? `<i class="pdf-svc-summary__sub">${escapeHtml(c.sub)}</i>` : ""}</div>`,
      )
      .join("")}</div>
  </div>${lastRecordNoteHtml(summary, lang)}`;
}

export function buildDealerMajorWorksHtml(
  facts: DealerFacts,
  lang: ClientReportLang = "lv",
  overrides?: readonly DealerMajorWorkOverride[] | null,
): string {
  const hits = collectDealerMajorWorkHits(facts, overrides);
  if (hits.length === 0) return "";
  const t = (lv: string) => translateClientReportStatic(lv, lang);
  const items = hits
    .map((w) => {
      // „2×” = mezgls dīlera datos fiksēts vairākas reizes; datums un km ir pēdējā reize.
      const meta = [w.date, w.km, w.count && w.count > 1 ? `${w.count}×` : ""].filter(Boolean).join(" · ");
      const cat = dealerMajorWorkCategory(w.id);
      return `<li class="pdf-svc-major__item pdf-svc-major__item--${cat}"><b>${escapeHtml(t(w.label))}</b><span class="pdf-svc-major__meta">${escapeHtml(meta)}</span></li>`;
    })
    .join("");
  return `<aside class="pdf-svc-major">
    <p class="pdf-subhead">${escapeHtml(t("Lielie darbi"))}</p>
    <ul class="pdf-svc-major__list">${items}</ul>
  </aside>`;
}

/** Servisa vizītes rindas izcēlums: tie paši Lielie darbi (ar operatora labojumiem). */
export type DealerVisitMajorMark = {
  id: string;
  label: string;
  category: DealerMajorWorkCategory;
  /** Īsa precizācija LV no ieraksta („priekšā labajā pusē”, „nomainīta”); "" = tikai kategorija. */
  detail: string;
};

/** Īsā galvenes etiķete vizītē (pilnā kategorija paliek Lielajos darbos). */
export const DEALER_ACCIDENT_CHIP_LABEL = "Bojājuma remonts";

function visitMarkDetail(category: DealerMajorWorkCategory, id: string, works: string): string {
  return category === "accident" ? dealerAccidentZoneDetail(works) : dealerAssemblyReplacedDetail(works, id);
}

type MajorHitAnchor = {
  hit: DealerMajorWorkHit;
  date: string;
  km: number | null;
};

function majorHitAnchors(hits: readonly DealerMajorWorkHit[], facts: DealerFacts): MajorHitAnchor[] {
  const byId = new Map(facts.rows.map((f) => [f.id, f]));
  return hits.map((hit) => {
    const fact = byId.get(hit.factId);
    if (fact) return { hit, date: fact.date.trim(), km: fact.odometerKm };
    // Operatora pievienots ieraksts bez dīlera rindas: piesaiste pēc datuma / km.
    return { hit, date: hit.date.trim(), km: parseKm(hit.km) };
  });
}

function anchorMatchesRow(anchor: MajorHitAnchor, row: AutoRecordsServiceWorkRow): boolean {
  const rowKm = parseKm(row.odometer);
  const rowDate = row.date.trim();
  if (anchor.km != null && rowKm != null) {
    // Vienāds km = tā pati vizīte tikai, ja arī datumi ir tuvu (sk. `serviceVisitDatesAreClose`).
    if (anchor.km === rowKm) {
      if (!anchor.date || !rowDate) return true;
      return serviceVisitDatesAreClose(
        { date: anchor.date, location: "" },
        { date: rowDate, location: "" },
      );
    }
    // Tas pats datums, tuvs km (vienas dienas vizītes apvienotas).
    if (anchor.date && anchor.date === rowDate) return Math.abs(anchor.km - rowKm) <= 1000;
    return false;
  }
  return Boolean(anchor.date) && anchor.date === rowDate;
}

/**
 * Katrai servisa vizītei atdod tās Lielo darbu atzīmes.
 * Ievēro operatora slēptos / pievienotos ierakstus (tie paši trāpījumi kā kopsavilkumā).
 */
export function dealerVisitMajorMarker(
  facts: DealerFacts,
  overrides?: readonly DealerMajorWorkOverride[] | null,
): (row: AutoRecordsServiceWorkRow) => DealerVisitMajorMark[] {
  const anchors = majorHitAnchors(collectDealerMajorWorkHits(facts, overrides), facts);
  return (row) => {
    if (anchors.length === 0) return [];
    const out: DealerVisitMajorMark[] = [];
    const seen = new Set<string>();
    for (const a of anchors) {
      if (!anchorMatchesRow(a, row)) continue;
      const key = `${a.hit.id}|${a.hit.label}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const category = dealerMajorWorkCategory(a.hit.id);
      const label =
        category === "accident" && a.hit.label === majorAssemblyLabel("accident_repair")
          ? DEALER_ACCIDENT_CHIP_LABEL
          : a.hit.label;
      out.push({ id: a.hit.id, label, category, detail: visitMarkDetail(category, a.hit.id, row.works) });
    }
    // Negadījums pirmais - tas ir svarīgākais akcents.
    return out.sort((x, y) => (x.category === y.category ? 0 : x.category === "accident" ? -1 : 1));
  };
}

export function buildDealerGapMarkerHtml(gap: DealerVisitGap, lang: ClientReportLang = "lv"): string {
  const t = (lv: string) => translateClientReportStatic(lv, lang);
  return `<div class="pdf-svc-gap" role="note">
    <span class="pdf-svc-gap__tag">${escapeHtml(t(DEALER_GAP_LABEL))}:</span>
    <span class="pdf-svc-gap__val">${escapeHtml(formatDealerGapValue(gap, lang))}</span>
  </div>`;
}

export function dealerFactIdForRow(
  row: AutoRecordsServiceWorkRow,
  facts: DealerFacts,
): string {
  const date = row.date.trim();
  const km = parseKm(row.odometer);
  const hit = facts.rows.find((f) => f.date === date && (km == null || f.odometerKm === km));
  return hit?.id ?? "";
}
