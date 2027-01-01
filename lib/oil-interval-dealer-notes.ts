/**
 * Eļļas intervālu komentāra deterministiskās piebildes (Nils 26.11.2026).
 *
 * 1. Ja kāds dīlera solis starp eļļas maiņām pārsniedz ražotāja intervālu (km vai mēneši, arī
 *    „Datu iztrūkums”), komentārā VIENMĒR jābūt teikumam, ka tas nenozīmē, ka eļļas maiņa nav
 *    veikta - tā var būt veikta neatkarīgā servisā.
 * 2. Ja pārsniegtajā periodā ir dīlera apmeklējumi bez darbu saraksta („Apkope”, „Serviss”, „Apmeklējums”),
 *    pievieno VIENU teikumu ar VIENU skaitli (unikāli datumi), ka pēc tiem eļļas maiņu nevaram droši apliecināt.
 * 3. 29.12 (Nils): viena doma tekstā ir tikai vienreiz - `dedupeOilThoughts`.
 *
 * Teikumus pievieno tieši pēc rindkopas par pārsniegumu (vai sadaļas „Eļļas maiņu regularitāte”
 * beigās), vienā rindkopā, un nekad divreiz. Bez verdikta un bez ieteikumiem.
 *
 * Agrāk šo teikumu rakstīja AI pēc prompta („Apkope var būt ārpus dīlera…”), bet #1118 (22.11)
 * prompts kļuva „tikai fakti, nekādu ieteikumu” un aizliedza „visticamāk apkopts citur” - teikums
 * pazuda. Tagad tas ir kods, ne prompta lūgums.
 */

import {
  autoRecordsServiceWorkRowIsPrintable,
  normalizeAutoRecordsServiceWorkRow,
  type AutoRecordsServiceWorkRow,
} from "@/lib/auto-records-service-works";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import {
  foldOilWorkText,
  isEngineOilChangeWork,
  type OilChangeIntervalPoint,
  type OilChangeIntervalSeries,
} from "@/lib/oil-change-intervals";

export type OilNoteLang = "lv" | "en" | "ru" | "de";

export const OIL_NOT_SKIPPED_NOTE: Record<OilNoteLang, string> = {
  lv: "Tas nenozīmē, ka eļļas maiņa nav veikta - apkope, iespējams, nav ievadīta starptautiskajā sistēmā, no kuras iegūstam datus.",
  en: "This does not mean the oil change was not done - the service may not have been entered in the international system we get the data from.",
  ru: "Это не означает, что замена масла не проводилась - обслуживание могли не внести в международную систему, из которой мы получаем данные.",
  de: "Das bedeutet nicht, dass kein Ölwechsel durchgeführt wurde - die Wartung wurde möglicherweise nicht in das internationale System eingetragen, aus dem wir die Daten beziehen.",
};

/** #1286 formulējums (26.11) - atpazīst un aizvieto, lai pēc pārģenerēšanas nekas nedublējas. */
const OIL_NOT_SKIPPED_NOTE_V1: readonly string[] = [
  // 26.11.2026 - 01.01.2027 redakcija (Nils 01.01: «starptautiska sistema no kuras mes iegustam datus»).
  "Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā, kas datus oficiālajā dīlera sistēmā neievada.",
  "This does not mean the oil change was not done - it may have been done at an independent workshop that does not enter data into the official dealer system.",
  "Это не означает, что замена масла не проводилась - её могли выполнить в независимом сервисе, который не вносит данные в официальную дилерскую систему.",
  "Das bedeutet nicht, dass kein Ölwechsel durchgeführt wurde - er kann in einer freien Werkstatt erfolgt sein, die keine Daten in das offizielle Händlersystem einträgt.",
  "Tas nenozīmē, ka eļļas maiņa nav veikta - tā var būt veikta neatkarīgā servisā, kas datus dīlera sistēmai nenodod.",
  "This does not mean the oil change was not done - it may have been done at an independent workshop that does not pass data to the dealer system.",
  "Это не означает, что замена масла не проводилась - она могла быть выполнена в независимом сервисе, который не передаёт данные в дилерскую систему.",
  "Das bedeutet nicht, dass kein Ölwechsel durchgeführt wurde - er kann in einer freien Werkstatt erfolgt sein, die keine Daten an das Händlersystem übermittelt.",
];

/** Datumus rādām pilnus, ja to ir maz (teikums paliek īss); citādi kompakti (`compactOilNoteDates`). */
export const OIL_GENERIC_DATES_MAX = 4;
/** Mēneša precizitātē - ne vairāk; citādi gadu diapazoni. */
const OIL_COMPACT_MONTHS_MAX = 8;

function noteDateParts(d: string): { y: number; m: number } | null {
  const t = (d ?? "").trim();
  let x = /^(\d{4})-(\d{2})/.exec(t);
  if (x) return { y: Number(x[1]), m: Number(x[2]) };
  x = /^\d{1,2}\.(\d{1,2})\.(\d{4})$/.exec(t);
  if (x) return { y: Number(x[2]), m: Number(x[1]) };
  x = /^(\d{1,2})\.(\d{4})$/.exec(t);
  if (x) return { y: Number(x[2]), m: Number(x[1]) };
  x = /^(\d{4})$/.exec(t);
  if (x) return { y: Number(x[1]), m: 0 };
  return null;
}

/**
 * 17.12 (5. kārta): > 4 ierakstiem - datumi kompakti, nevis tikai skaits: «05.2016, 11.2016, 03.2017 …» (≤ 8 mēneši),
 * citādi gadu diapazoni «2016-2019, 2021». Nezināms formāts - "" (paliek tikai skaits).
 */
export function compactOilNoteDates(dates: readonly string[]): string {
  const parts = dates.map(noteDateParts);
  if (parts.some((p) => !p)) return "";
  const ps = parts as { y: number; m: number }[];
  const months = [...new Set(ps.filter((p) => p.m > 0).map((p) => `${String(p.m).padStart(2, "0")}.${p.y}`))];
  if (ps.every((p) => p.m > 0) && months.length <= OIL_COMPACT_MONTHS_MAX) {
    return months
      .sort((a, b) => Number(a.slice(3)) * 12 + Number(a.slice(0, 2)) - (Number(b.slice(3)) * 12 + Number(b.slice(0, 2))))
      .join(", ");
  }
  const years = [...new Set(ps.map((p) => p.y))].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < years.length; ) {
    let j = i;
    while (j + 1 < years.length && years[j + 1] === years[j]! + 1) j++;
    ranges.push(i === j ? String(years[i]) : `${years[i]}-${years[j]}`);
    i = j + 1;
  }
  return ranges.join(", ");
}

function oilNoteDateList(dates: readonly string[]): string {
  if (dates.length <= OIL_GENERIC_DATES_MAX) return ` (${dates.join(", ")})`;
  const c = compactOilNoteDates(dates);
  return c ? ` (${c})` : "";
}

export type OilExceededInterval = {
  fromDate: string;
  toDate: string;
  /** Dīlera ieraksti bez darbu apraksta šajā periodā (datumi, hronoloģiski). */
  genericDates: string[];
  /** Iespējamās (nepierādītās) eļļas maiņas šajā periodā - eļļas filtra korpuss (Nils 27.11). */
  possibleDates?: string[];
  /**
   * Periods pēc pēdējās fiksētās eļļas maiņas līdz pēdējam dīlera ierakstam (S4 (4)), ne intervāls
   * starp maiņām. Skaitļi deterministiskajam pārsnieguma teikumam (Nils 27.11).
   */
  afterLastChange?: OilAfterLastChangeSpan;
  /**
   * 01.12 (A1): pēc pēdējā dīlera ieraksta līdz šodienai ierakstu nav ilgāk par ražotāja intervālu (mēneši).
   * Tad piebilde par iespējamām apkopēm ārpus oficiālā servisa (`fromDate` = pēdējā ieraksta datums).
   */
  noRecordsSince?: boolean;
};

/** 01.12 (A1): garš periods bez dīlera ierakstiem līdz šodienai - apkopes var būt ārpus oficiālā servisa. */
export function oilNoRecordsSinceNote(lang: OilNoteLang, lastDate: string): string {
  const d = formatNoteDate(lastDate);
  switch (lang) {
    case "en":
      return `There are no records in the official dealer system after the last dealer record (${d}) - services and oil changes during this time may have been done but not entered in the international system we get the data from.`;
    case "ru":
      return `После последней записи дилера (${d}) в доступных нам данных записей нет - обслуживание и замены масла за это время могли проводиться, но не быть внесены в международную систему, из которой мы получаем данные.`;
    case "de":
      return `Nach dem letzten Händlereintrag (${d}) gibt es in den uns verfügbaren Daten keine Einträge - Wartungen und Ölwechsel in dieser Zeit können erfolgt, aber nicht in das internationale System eingetragen worden sein, aus dem wir die Daten beziehen.`;
    default:
      return `Pēc pēdējā dīlera ieraksta (${d}) mums pieejamajos datos ierakstu nav - apkopes un eļļas maiņas šajā laikā, iespējams, ir veiktas, bet nav ievadītas starptautiskajā sistēmā, no kuras iegūstam datus.`;
  }
}

const NO_RECORDS_SINCE_SENTENCE_RE =
  /(?:Pēc\s+pēdējā\s+dīlera\s+ieraksta|There\s+are\s+no\s+records\s+in\s+the\s+official\s+dealer\s+system\s+after\s+the\s+last\s+dealer\s+record|После\s+последней\s+записи\s+дилера|Nach\s+dem\s+letzten\s+Händlereintrag)\s*\(/giu;

export function oilNoRecordsSinceNotePresent(text: string): boolean {
  return new RegExp(NO_RECORDS_SINCE_SENTENCE_RE.source, "iu").test(plainForCheck(text));
}

export type OilAfterLastChangeSpan = {
  fromKm: number | null;
  toKm: number | null;
  /** Nobraukts kopš pēdējās maiņas (km). */
  km: number | null;
  /** Pagājušie mēneši kopš pēdējās maiņas. */
  months: number | null;
};

export function lvSingular(n: number): boolean {
  return n % 10 === 1 && n % 100 !== 11;
}

export function ruForm(n: number, one: string, few: string, many: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function formatKmInt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function formatNoteDate(d: string): string {
  const t = (d ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : t;
}

/**
 * Pārsnieguma teikums periodam pēc pēdējās fiksētās eļļas maiņas (Nils 27.11): AI raksta «visi
 * intervāli iekļaujas» (tas attiecas uz intervāliem starp maiņām), bet pārsniegts ir periods pēc
 * pēdējās maiņas - to nosauc skaidri, pirms piebildēm. Skaitļi no datiem.
 */
export function oilAfterLastChangeNote(
  lang: OilNoteLang,
  iv: Pick<OilExceededInterval, "fromDate" | "toDate" | "afterLastChange">,
): string | null {
  const span = iv.afterLastChange;
  if (!span || !iv.fromDate || !iv.toDate) return null;
  const km = span.km != null && span.km > 0 ? span.km : null;
  const months = span.months != null && span.months > 0 ? span.months : null;
  if (km == null && months == null) return null;
  const unit = lang === "ru" ? "км" : "km";
  const at = (date: string, k: number | null) => `${formatNoteDate(date)}${k != null && k > 0 ? `, ${formatKmInt(k)} ${unit}` : ""}`;
  const from = at(iv.fromDate, span.fromKm);
  const to = at(iv.toDate, span.toKm);
  const kmS = km != null ? `${formatKmInt(km)} ${unit}` : "";
  switch (lang) {
    case "en": {
      const mS = months != null ? `${months} ${months === 1 ? "month" : "months"}` : "";
      const what = km != null && months != null ? `${kmS} were driven over ${mS}` : km != null ? `${kmS} were driven` : `${mS} passed`;
      return `Since the last recorded oil change (${from}) up to the last dealer record (${to}), ${what} - this exceeds the manufacturer interval.`;
    }
    case "ru": {
      const mS = months != null ? `${months} ${ruForm(months, "месяц", "месяца", "месяцев")}` : "";
      const what =
        km != null && months != null
          ? `пройдено ${kmS} за ${mS}`
          : km != null
            ? `пройдено ${kmS}`
            : `${ruForm(months!, "прошёл", "прошло", "прошло")} ${mS}`;
      return `С последней зафиксированной замены масла (${from}) до последней записи дилера (${to}) ${what} - это превышает интервал производителя.`;
    }
    case "de": {
      const mS = months != null ? `${months} ${months === 1 ? "Monat" : "Monaten"}` : "";
      const mNom = months != null ? `${months} ${months === 1 ? "Monat" : "Monate"}` : "";
      const what =
        km != null && months != null
          ? `wurden in ${mS} ${kmS} gefahren`
          : km != null
            ? `wurden ${kmS} gefahren`
            : `${months === 1 ? "ist" : "sind"} ${mNom} vergangen`;
      return `Seit dem letzten erfassten Ölwechsel (${from}) bis zum letzten Händlereintrag (${to}) ${what} - das überschreitet das Herstellerintervall.`;
    }
    default: {
      const mS = months != null ? (lvSingular(months) ? `pagājis ${months} mēnesis` : `pagājuši ${months} mēneši`) : "";
      const kmPart = km != null ? `nobraukti ${kmS}` : "";
      const what = [kmPart, mS].filter(Boolean).join(" un ");
      return `Kopš pēdējās fiksētās eļļas maiņas (${from}) līdz pēdējam dīlera ierakstam (${to}) ${what} - tas pārsniedz ražotāja intervālu.`;
    }
  }
}

/** Mūsu pārsnieguma teikuma sākums (4 valodas) - atpazīšanai un izņemšanai pirms atkārtotas ievietošanas. */
const AFTER_LAST_CHANGE_SENTENCE_RE =
  /(?:Kopš\s+pēdējās\s+fiksētās\s+eļļas\s+maiņas|Since\s+the\s+last\s+recorded\s+oil\s+change|С\s+последней\s+зафиксированной\s+замены\s+масла|Seit\s+dem\s+letzten\s+erfassten\s+Ölwechsel)\s*\(/giu;

export function oilAfterLastChangeNotePresent(text: string): boolean {
  return new RegExp(AFTER_LAST_CHANGE_SENTENCE_RE.source, "iu").test(plainForCheck(text));
}

/**
 * 3. piebilde (Nils 27.11, S8: «fiksējam, bet kā pilnībā nepierādītu»): pārsniegtajā periodā ir eļļas
 * filtra korpusa maiņa bez skaidras eļļas maiņas. VIENS teikums visiem periodiem kopā.
 */
export function oilPossibleChangeNote(lang: OilNoteLang, dates: readonly string[], periodCount = 1): string {
  const n = dates.length;
  // Datumi iekavās, ja to ir maz; citādi skaits ar vārdu («5 eļļas filtra korpusa maiņas»), ne «(5)» (Nils 27.11).
  const listed = n <= OIL_GENERIC_DATES_MAX;
  const dl = oilNoteDateList(dates);
  const many = periodCount > 1;
  switch (lang) {
    case "en": {
      const one = n === 1;
      const noun = one ? "an oil filter housing replacement" : listed ? "oil filter housing replacements" : `${n} oil filter housing replacements`;
      return `${many ? "In these periods" : "In this period"} there ${one ? "is" : "are"} also ${noun}${dl} - an oil change may also have been done, but this is not proven.`;
    }
    case "ru": {
      const noun = listed
        ? n === 1 ? "замена корпуса масляного фильтра" : "замены корпуса масляного фильтра"
        : `${n} ${ruForm(n, "замена", "замены", "замен")} корпуса масляного фильтра`;
      return `${many ? "В эти периоды" : "В этот период"} есть также ${noun}${dl} - возможно, было заменено и масло, но это не доказано.`;
    }
    case "de": {
      const noun = listed
        ? n === 1 ? "einen Austausch des Ölfiltergehäuses" : "Austausche des Ölfiltergehäuses"
        : `${n} Austausche des Ölfiltergehäuses`;
      return `${many ? "In diesen Zeiträumen" : "In diesem Zeitraum"} gibt es auch ${noun}${dl} - möglicherweise wurde auch ein Ölwechsel durchgeführt, das ist aber nicht belegt.`;
    }
    default: {
      const one = listed ? n === 1 : lvSingular(n);
      const noun = `${listed ? "" : `${n} `}${one ? "eļļas filtra korpusa maiņa" : "eļļas filtra korpusa maiņas"}`;
      return `${many ? "Šajos periodos" : "Šajā periodā"} ir arī ${noun}${dl} - iespējams, veikta arī eļļas maiņa, bet tas nav pierādīts.`;
    }
  }
}

/**
 * 2. piebilde: VIENS teikums visiem pārsniegtajiem periodiem kopā (Nils 26.11, #1291), bezpersoniski (27.11).
 * 29.12 (Nils: «skaidrojums nesaprotams», «te kaut kas ir nogājis greizi»): saprotams teikums ar vienu skaitli -
 * cik apmeklējumu (unikālu datumu); datumus nosauc tikai, ja to ir maz. Agrākos formulējumus («bez detalizēta darbu
 * apraksta … teorētiski var liecināt») atpazīst un aizstāj.
 * `periodCount` - cik pārsniegto periodu ir ar šādiem apmeklējumiem (1 -> «šajā periodā»).
 */
export function oilGenericRecordsNote(lang: OilNoteLang, dates: readonly string[], periodCount = 1): string {
  const n = dates.length;
  const listed = n <= OIL_GENERIC_DATES_MAX;
  const dl = listed ? ` (${dates.join(", ")})` : "";
  const many = periodCount > 1;
  const one = n === 1;
  // 01.01.2027 (Nils): pēc šādiem ierakstiem eļļas maiņu nevaram droši apliecināt (Nila formulējums, ar «mēs»). Ja datumi nosaukti, periodu nepiemin.
  switch (lang) {
    case "en":
      return `In addition, ${listed ? "" : `in ${many ? "these periods" : "this period"} `}there ${one ? "is one dealer record" : `are ${n} dealer records`} without a list of work${dl}, and we cannot reliably confirm an oil change from ${one ? "it" : "them"}.`;
    case "ru":
      return `Кроме того, ${listed ? "в данных дилера" : many ? "за эти периоды" : "за этот период"} есть ${one ? "одна запись" : `${n} ${ruForm(n, "запись", "записи", "записей")}`} без перечня работ${dl}, и по ${one ? "ней" : "ним"} мы не можем с уверенностью подтвердить замену масла.`;
    case "de":
      return `Außerdem gibt es ${listed ? "" : `in ${many ? "diesen Zeiträumen" : "diesem Zeitraum"} `}${one ? "einen Händlereintrag" : `${n} Händlereinträge`} ohne Arbeitsliste${dl}, anhand ${one ? "dessen" : "derer"} wir einen Ölwechsel nicht sicher bestätigen können.`;
    default:
      return `Turklāt ${listed ? "dīlera datos" : many ? "šajos periodos" : "šajā periodā"} ir ${one ? "viens ieraksts" : `${n} ${listed ? "" : "dīlera "}${lvSingular(n) ? "ieraksts" : "ieraksti"}`} bez darbu saraksta${dl}, un pēc ${one ? "tā" : "tiem"} mēs nevaram droši apliecināt eļļas maiņu.`;
  }
}

/**
 * Vispārīgs dīlera ieraksts bez darbu saraksta: tikai vārdi „apkope / serviss / apmeklējums”
 * (un to EN/DE/RU atbilsmes), bez detaļām. Eļļas maiņa (arī Mercedes „Apkope A/B”) šeit neietilpst.
 */
const GENERIC_RECORD_WORDS = new Set([
  "apkope", "apkopes", "apkopi", "serviss", "servisa", "servisu", "apmeklejums", "apmeklejuma",
  "vizite", "ieraksts", "tehniska", "tehniskā", "karteja", "planota", "periodiska", "regulara",
  "darbi", "veikta", "veikti",
  // 01.01.2027 (RS5): «Servisa piezīme» («Workshop remark») - saturs nav zināms.
  "piezime", "piezimes", "remark", "remarks", "note", "notes", "bemerkung", "hinweis", "notiz", "примечание", "заметка",
  // BF 27.11 (S4 (3)): plānotās apkopes veids bez detaļām («SERVICE MAJOR» -> «Lielā apkope»).
  "liela", "lielā", "maza", "mazā", "starpposma", "pilna", "pamata", "ikgadeja", "gada",
  "major", "minor", "intermediate", "interim", "full", "basic", "small", "big", "large", "annual",
  "grosse", "kleine", "jahres", "zwischen",
  "большое", "малое", "полное", "промежуточное",
  "service", "servicing", "maintenance", "visit", "workshop", "inspection", "routine", "regular",
  "scheduled", "periodic", "general", "check", "work", "done",
  "wartung", "inspektion", "werkstattbesuch", "besuch", "kundendienst", "durchgefuhrt",
  "обслуживание", "техобслуживание", "техническое", "то", "визит", "сервис", "плановое", "посещение",
]);

export function isGenericDealerRecordWork(works: string): boolean {
  const raw = (works ?? "").trim();
  if (!raw) return false;
  if (isEngineOilChangeWork(raw)) return false;
  const folded = foldOilWorkText(raw)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!folded) return false;
  const words = folded.split(" ");
  if (words.length > 4) return false;
  return words.every((w) => GENERIC_RECORD_WORDS.has(w));
}

function pointOverOem(p: OilChangeIntervalPoint): boolean {
  if (p.kind === "gap") return true;
  return p.kind === "observed" && (p.tone === "stretch" || p.periodTone === "stretch");
}

/**
 * Pārsniegtie intervāli (dīlera solis > OEM km vai mēneši, vai datu iztrūkums) ar vispārīgajiem
 * ierakstiem, kas ir STARP abām eļļas maiņām. `series` jābūt bez `highlightOverOem` izslēgšanas.
 */
export function findExceededOilIntervals(
  series: OilChangeIntervalSeries,
  sourceRows: readonly AutoRecordsServiceWorkRow[],
): OilExceededInterval[] {
  const generic = (sourceRows ?? [])
    .map(normalizeAutoRecordsServiceWorkRow)
    .filter((r) => autoRecordsServiceWorkRowIsPrintable(r) && isGenericDealerRecordWork(r.works))
    .map((r) => ({ date: r.date.trim(), ms: parseDotOrIsoDateToMs(r.date) || 0 }))
    .filter((r) => r.ms > 0)
    .sort((a, b) => a.ms - b.ms);
  const out: OilExceededInterval[] = [];
  for (let i = 1; i < series.points.length; i++) {
    const p = series.points[i]!;
    if (!pointOverOem(p)) continue;
    const prev = series.points[i - 1]!;
    const fromMs = parseDotOrIsoDateToMs(prev.date) || 0;
    const toMs = parseDotOrIsoDateToMs(p.date) || 0;
    const seen = new Set<string>();
    const genericDates: string[] = [];
    if (fromMs && toMs) {
      for (const g of generic) {
        if (g.ms <= fromMs || g.ms >= toMs || seen.has(g.date)) continue;
        seen.add(g.date);
        genericDates.push(g.date);
      }
    }
    out.push({ fromDate: prev.date, toDate: p.date, genericDates });
  }
  return out;
}

/** Jau ir 1. piebilde (jebkurā no 4 valodām, arī AI vai operatora formulējumā). */
const NOT_SKIPPED_PRESENT_RE = [
  /(?:nenozīmē|nenozime|nepierāda|neapliecina|neliecina|ne(?:\s+ir)?\s+pierādījums|nav\s+pierādījums)[^.!?]{0,140}?(?:eļļ|apkop)[^.!?]{0,80}?(?:nav\s|netika|netiek|izlaist|nav$)/iu,
  /(?:does\s+not\s+mean|doesn['’]t\s+mean|is\s+not\s+proof|does\s+not\s+prove|no\s+proof)[^.!?]{0,140}?(?:oil|service)[^.!?]{0,80}?(?:not|skipped|missed|wasn)/iu,
  /(?:не\s+означает|не\s+доказывает|не\s+является\s+доказательством)[^.!?]{0,140}?(?:масл|обслуж|замен)/iu,
  /(?:bedeutet\s+nicht|beweist\s+nicht|kein\s+Beweis)[^.!?]{0,140}?(?:Öl|Wartung|Service|Inspektion)/iu,
];
/** Tajā pašā teikumā jābūt arī neatkarīgajam servisam - citādi piebilde nav pilna (Nils 26.11). */
const INDEPENDENT_SERVICE_RE =
  /starptautiskaj\p{L}*\s+sistēm|international\s+system|международн\p{L}*\s+систем|internationale\s+System|neatkarīg|citā\s+servis|cit(?:ur|os)\s+servis|ārpus\s+(?:oficiālā\s+)?dīler|independent|elsewhere|outside\s+(?:the\s+)?(?:official\s+)?dealer|независим|друг(?:ом|ой)\s+(?:сервис|мастерск)|вне\s+дилер|freien\s+Werkstatt|unabhängig|anderswo|außerhalb/iu;

const GENERIC_PRESENT_RE =
  /bez\s+darbu\s+sarakst\p{L}*|without\s+a\s+list\s+of\s+work|без\s+перечня\s+работ|ohne\s+Arbeitsliste|bez\s+detalizēt\p{L}*\s+darb\p{L}*\s+aprakst\p{L}*|without\s+(?:a\s+)?detailed\s+(?:description\s+of\s+work|work\s+description)|без\s+(?:подробного|детального)\s+описания\s+работ|ohne\s+(?:detaillierte|genaue)\s+Arbeitsbeschreibung/iu;

function plainForCheck(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Salīdzināšanai: bez tagiem, mazie burti, tikai burti / cipari (atstarpes, defises, pieturzīmes nav svarīgas). */
function normalizeForNoteCompare(text: string): string {
  return plainForCheck(text).toLocaleLowerCase("lv-LV").replace(/[^\p{L}\p{N}]+/gu, "");
}

function canonicalNotSkippedNotes(): string[] {
  return [...Object.values(OIL_NOT_SKIPPED_NOTE), ...OIL_NOT_SKIPPED_NOTE_V1].map(normalizeForNoteCompare);
}

/**
 * 17.12 (BMW X3 PDF: piebilde divreiz): AI uzrakstīts «Tas nenozīmē, ka eļļas maiņa nav veikta» (bez
 * «neatkarīgā servisa») nebija «pilna» piebilde, tāpēc sargs pielika kanonisko vēl vienu reizi.
 * Atrod AI līdzvērtīgo teikumu (bez neatkarīgā servisa prasības), lai to aizvietotu, nevis dublētu.
 */
const LOOSE_NOT_SKIPPED_RE = [
  /(?:nenozīmē|neapliecina|neliecina),?\s+ka\s+[^.!?]{0,60}?eļļ(?:as\s+maiņ\p{L}*|a)\s+(?:nav|netika)\s+(?:veikt|main)/iu,
  /(?:does\s+not|doesn['’]t)\s+mean\s+(?:that\s+)?[^.!?]{0,60}?oil\s+change[^.!?]{0,30}?not\s+(?:done|performed)/iu,
  /не\s+означает,?\s+что\s+[^.!?]{0,60}?замен\p{L}*\s+масла\s+не\s+проводил/iu,
  /bedeutet\s+nicht,?\s+dass\s+[^.!?]{0,60}?Ölwechsel[^.!?]{0,30}?nicht\s+durchgeführt/iu,
];

export function findLooseNotSkippedSentence(text: string): { start: number; end: number } | null {
  for (const re of LOOSE_NOT_SKIPPED_RE) {
    const m = new RegExp(re.source, "iu").exec(text);
    if (!m) continue;
    const start = sentenceStartBefore(text, m.index);
    const end = sentenceEndAfter(text, m.index + m[0].length);
    return { start, end };
  }
  return null;
}

export function oilNotSkippedNotePresent(text: string): boolean {
  const norm = normalizeForNoteCompare(text);
  if (canonicalNotSkippedNotes().some((c) => norm.includes(c))) return true;
  const plain = plainForCheck(text);
  return NOT_SKIPPED_PRESENT_RE.some((re) => {
    const m = new RegExp(re.source, "giu");
    for (const hit of plain.matchAll(m)) {
      const from = Math.max(plain.lastIndexOf(". ", hit.index ?? 0), plain.lastIndexOf("\n", hit.index ?? 0), 0);
      const endDot = plain.slice((hit.index ?? 0) + hit[0].length).search(/[.!?](?=\s|$)/u);
      const to = endDot < 0 ? plain.length : (hit.index ?? 0) + hit[0].length + endDot;
      if (INDEPENDENT_SERVICE_RE.test(plain.slice(from, to + 1))) return true;
    }
    return false;
  });
}

export function oilGenericRecordsNotePresent(text: string): boolean {
  return GENERIC_PRESENT_RE.test(plainForCheck(text));
}

/** 3. piebilde (jebkurā valodā): eļļas filtra korpuss + «nav pierādīts». */
const POSSIBLE_PRESENT_RE =
  /eļļas\s+filtra\s+korpus\p{L}*(?:[^.!?]|[.!?](?!\s)){0,120}?nav\s+pierādīt\p{L}*|oil\s+filter\s+housing(?:[^.!?]|[.!?](?!\s)){0,120}?not\s+proven|корпус\p{L}*\s+масляного\s+фильтра(?:[^.!?]|[.!?](?!\s)){0,120}?не\s+доказано|Ölfiltergehäuse\p{L}*(?:[^.!?]|[.!?](?!\s)){0,120}?nicht\s+belegt/iu;

export function oilPossibleChangeNotePresent(text: string): boolean {
  return POSSIBLE_PRESENT_RE.test(plainForCheck(text));
}

/** Apgalvojošs pārsnieguma vārds (ne «ne-pārsniedz»): LV / EN / RU / DE. */
const EXCEED_CLAIM_RE =
  /(?<![\p{L}])(?:pārsniedz\p{L}*|pārsniedza|pārsniegt\p{L}*|pārsniegum\p{L}*|exceed(?:s|ed|ing)?|превыша\p{L}*|превысил\p{L}*|überschreit\p{L}*|überschritt\p{L}*)(?![\p{L}])/giu;
/** Noliegums tieši pirms (līdz 3 vārdiem) vai «… nav» tieši pēc. */
const EXCEED_NEG_BEFORE_RE =
  /(?:^|[^\p{L}])(?:nav|netika|netiek|nebija|neviens|nevienā|nevienu|nekad|bez|not|never|no|none|without|doesn['’]t|didn['’]t|isn['’]t|wasn['’]t|не|нет|ни|nicht|kein\p{L}*|nie)(?:\s+\p{L}+){0,3}\s*$/iu;
const EXCEED_NEG_AFTER_RE = /^\s*(?:\p{L}+\s+){0,1}(?:nav|nebija|netika|nav\s+fiksēt\p{L}*)(?![\p{L}])/iu;

/**
 * Vai komentārs apgalvo, ka kāds intervāls pārsniedz ražotāja intervālu (BF 27.11, S4 (1)).
 * Noliegumi («nepārsniedz», «nav pārsniegts», «does not exceed», «pārsniegumu nav») - nē.
 */
export function oilTextClaimsExceeded(text: string): boolean {
  const plain = plainForCheck(text ?? "").replace(/&nbsp;/g, " ");
  for (const sentence of plain.split(/(?<=[.!?])\s+|\n+/u)) {
    for (const m of sentence.matchAll(new RegExp(EXCEED_CLAIM_RE.source, "giu"))) {
      const at = m.index ?? 0;
      if (EXCEED_NEG_BEFORE_RE.test(sentence.slice(0, at))) continue;
      if (EXCEED_NEG_AFTER_RE.test(sentence.slice(at + m[0].length))) continue;
      return true;
    }
  }
  return false;
}

/** Rindkopa, kas runā par pārsniegumu (ņem pēdējo). */
const EXCEED_RE =
  /pārsniedz|pārsniegum|pārsniegt|garāks\s+par\s+ražotāja|virs\s+(?:ražotāja\s+)?intervāla|datu\s+iztrūkum|exceed|longer\s+than\s+the\s+manufacturer|above\s+the\s+(?:manufacturer\s+)?interval|data\s+gap|превыша|дольше|пробел\s+в\s+данных|überschreit|überschritt|länger\s+als|Datenlücke/iu;

const REGULARITY_HEADING_RE =
  /eļļas\s+maiņu\s+regularitāte|oil\s+change\s+regularity|регулярность\s+замены\s+масла|regelmäßigkeit\s+der\s+ölwechsel/iu;

/** Rindkopu atdalītājs: tukša rinda, `<br><br>`, `</p>`. */
const PARA_BREAK_RE = /(?:\s|&nbsp;)*(?:\n[ \t]*\n|<br\s*\/?>(?:\s|&nbsp;)*<br\s*\/?>|<\/p>)/giu;

function paragraphEndAfter(text: string, from: number): number {
  PARA_BREAK_RE.lastIndex = from;
  const m = PARA_BREAK_RE.exec(text);
  return m ? m.index : text.length;
}

function trimInsertPoint(text: string, at: number): number {
  let i = at;
  for (;;) {
    const before = text.slice(0, i);
    const m = /(?:\s|&nbsp;)+$/u.exec(before);
    if (!m || m[0].length === 0) return i;
    i -= m[0].length;
  }
}

function escapeHtmlText(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Valoda no paša teksta (ja izsaucējs to nezina, piem. „source” valoda). */
export function detectOilNoteLang(text: string): OilNoteLang {
  const plain = plainForCheck(text);
  if (/[а-яё]/iu.test(plain)) return "ru";
  if (/[āčēģīķļņšūž]/iu.test(plain)) return "lv";
  if (/[äöüß]|\b(?:und|der|die|das|nicht|Ölwechsel|Herstellerintervall)\b/u.test(plain)) return "de";
  return "en";
}

/**
 * Teikuma beigas: punkts, aiz kura rindas beigas / HTML / lielais burts, vai (pēc burta) cipars. «2018. gada 13.
 * februārī» un «02.02.2011» teikumu nedala (29.12: citādi izgriežot teikumu paliek «Pēdējā maiņa veikta 2018.»).
 */
const SENTENCE_GAP = "(?:\\s|&nbsp;)";
const SENTENCE_NEXT = `[\\p{Lu}„"«(]`;
const SENTENCE_END_RE = new RegExp(
  `[.!?](?=$|\\n|<|${SENTENCE_GAP}*(?:$|\\n|<)|${SENTENCE_GAP}+${SENTENCE_NEXT})|(?<=[\\p{L})])[.!?](?=${SENTENCE_GAP}+\\d)`,
  "gu",
);
const SENTENCE_START_RE = new RegExp(
  `[.!?]${SENTENCE_GAP}+(?=${SENTENCE_NEXT}|<)|(?<=[\\p{L})])[.!?]${SENTENCE_GAP}+(?=\\d)|<br\\s*\\/?>|<p[^>]*>|<\\/p>|<\\/?strong>|\\n`,
  "giu",
);
/** Teikuma sākums pirms indeksa: iepriekšējā teikuma beigas, `<br>`, `<p>`, jauna rinda vai sākums. */
function sentenceStartBefore(text: string, at: number): number {
  let start = 0;
  for (const m of text.matchAll(SENTENCE_START_RE)) {
    const end = (m.index ?? 0) + m[0].length;
    if (end > at) break;
    start = end;
  }
  return start;
}

function sentenceEndAfter(text: string, at: number): number {
  SENTENCE_END_RE.lastIndex = at;
  const m = SENTENCE_END_RE.exec(text);
  return m ? m.index + 1 : text.length;
}

/** Atsevišķs 1. piebildes teikums (kanoniskais, vecais vai tulkots) - sākas ar piebildes frāzi. */
const NOT_SKIPPED_SENTENCE_START_RE =
  /(?:Tas\s+nenozīmē|Tas\s+nepierāda|This\s+does\s+not\s+mean|This\s+doesn['’]t\s+mean|Это\s+не\s+означает|Das\s+bedeutet\s+nicht|Dies\s+bedeutet\s+nicht)\b/giu;

/**
 * Izņem jau ievietotās piebildes (abos formulējumos, arī tulkotas un atkārtotas pie katra perioda),
 * lai tās ieliktu no jauna VIENREIZ. Paša AI teikuma daļu („…, bet nenozīmē, ka…”) neaiztiek.
 */
export function stripInsertedOilNotes(text: string): string {
  let out = text;
  for (const exact of [...Object.values(OIL_NOT_SKIPPED_NOTE), ...OIL_NOT_SKIPPED_NOTE_V1]) {
    out = out.split(exact).join("");
  }
  const cut = (re: RegExp, fromMarker: boolean) => {
    for (let guard = 0; guard < 50; guard++) {
      re.lastIndex = 0;
      const m = re.exec(out);
      if (!m) return;
      const start = fromMarker ? sentenceStartBefore(out, m.index) : m.index;
      if (!fromMarker && start !== sentenceStartBefore(out, m.index)) {
        // Frāze ir teikuma vidū - tā ir paša teksta daļa, ne piebilde.
        return;
      }
      const end = sentenceEndAfter(out, m.index + m[0].length);
      out = out.slice(0, start) + out.slice(end);
    }
  };
  cut(new RegExp(GENERIC_PRESENT_RE.source, "iu"), true);
  cut(new RegExp(POSSIBLE_PRESENT_RE.source, "iu"), true);
  cut(NOT_SKIPPED_SENTENCE_START_RE, false);
  cut(new RegExp(AFTER_LAST_CHANGE_SENTENCE_RE.source, "giu"), false);
  cut(new RegExp(NO_RECORDS_SINCE_SENTENCE_RE.source, "giu"), false);
  return out
    .replace(/[ \t]{2,}/g, " ")
    .replace(/(?:&nbsp;|[ \t])+(<br\s*\/?>)/gi, "$1")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/(?:<br\s*\/?>(?:\s|&nbsp;)*){3,}/gi, "<br><br>")
    .replace(/\n[ \t]*(?:\n[ \t]*){2,}/g, "\n\n")
    .replace(/(?:\s|&nbsp;|<br\s*\/?>)+$/gi, "");
}

/**
 * 25.12: AI pārfrāzēts 1. piebildes teikums, kas sākas teikuma sākumā («Dati neapliecina, ka eļļas maiņa nav
 * veikta - …», «Tas nenozīmē, ka eļļa nav mainīta», «Ieraksta trūkums nepierāda, ka …»).
 */
const PARAPHRASED_NOT_SKIPPED_START_RE =
  /(?:(?:Šie\s+|Visi\s+)?[Dd]ati|[Ii]eraksta?\s+trūkums|[Ii]erakstu\s+trūkums|[Tt]as|[Tt]ā)\s+(?:nenozīmē|neapliecina|nepierāda|neliecina),?\s+ka\s+[^.!?]{0,80}?(?:eļļ|apkop)/gu;

/**
 * Izņem visus AI pārfrāzētos 1. piebildes teikumus (tikai ja tie sākas teikuma sākumā), lai kanonisko
 * piebildi ieliktu VIENREIZ tieši aiz pārsnieguma teikuma (29.12). Izsauc tikai tad, ja piebilde tāpat tiks pievienota.
 */
export function stripParaphrasedNotSkippedNotes(text: string): string {
  let out = text;
  for (let guard = 0; guard < 50; guard++) {
    const re = new RegExp(PARAPHRASED_NOT_SKIPPED_START_RE.source, "gu");
    let found = false;
    for (const m of out.matchAll(re)) {
      const at = m.index ?? 0;
      if (sentenceStartBefore(out, at) !== at) continue;
      out = out.slice(0, at) + out.slice(sentenceEndAfter(out, at + m[0].length));
      found = true;
      break;
    }
    if (!found) break;
  }
  return out;
}

/** Vai EXCEED_RE atradums ir apgalvojums (ne «nepārsniedz», «nav pārsniegts», «does not exceed»). */
function exceedHitIsAffirmative(text: string, at: number, len: number): boolean {
  if (at > 0 && /\p{L}/u.test(text[at - 1]!)) return false; // «ne|pārsniedz», «über…» vārda vidū
  const sStart = sentenceStartBefore(text, at);
  const prefix = plainForCheck(text.slice(sStart, at));
  if (EXCEED_NEG_BEFORE_RE.test(prefix)) return false;
  const after = plainForCheck(text.slice(at + len, sentenceEndAfter(text, at + len)));
  return !EXCEED_NEG_AFTER_RE.test(after);
}

/** Pēdējā APGALVOJOŠĀ pārsnieguma vārda pozīcija (vai -1). Noliegumi enkuru nedod (Nils 27.11). */
function lastAffirmativeExceedAt(text: string, from = 0): number {
  let at = -1;
  for (const m of text.matchAll(new RegExp(EXCEED_RE.source, "giu"))) {
    const i = m.index ?? 0;
    if (i < from) continue;
    if (exceedHitIsAffirmative(text, i, m[0].length)) at = i;
  }
  return at;
}

/** Rindkopa / virsraksts par pēdējo ierakstu vai pēdējo eļļas maiņu (4 valodas). */
const LAST_RECORD_RE =
  /(?:pēdēj\p{L}*|last|latest|последн\p{L}*|letzte\p{L}*)\s+(?:\p{L}+\s+){0,2}?(?:ieraksts|ieraksta|ierakstam|eļļas\s+maiņa|entry|record|oil\s+change|запись|записи|замена\s+масла|eintrag|ölwechsel)/giu;
/** Teikums tieši par periodu pēc pēdējās maiņas. */
const SINCE_LAST_RE =
  /kopš\s+pēdēj|pēc\s+pēdēj|since\s+the\s+last|after\s+the\s+last|с\s+(?:момента\s+)?последн|после\s+последн|seit\s+dem\s+letzten|nach\s+dem\s+letzten/iu;

/** Periods bez fiksētas eļļas maiņas, nosaukts neitrāli (koda šablons `oil-comment-template` un Nila etalons). */
const OIL_PERIOD_STATED_RE =
  /eļļas\s+maiņa\s+šajā\s+laikā\s+(?:\p{L}+\s+){0,3}?nav\s+norādīt|no\s+(?:further\s+)?oil\s+change\s+is\s+recorded\s+in\s+the\s+dealer\s+data|замена\s+масла\s+за\s+это\s+время\s+в\s+данных\s+дилера\s+(?:больше\s+)?не\s+указана|in\s+den\s+Händlerdaten\s+ist\s+in\s+dieser\s+Zeit\s+kein\s+(?:weiterer\s+)?Ölwechsel\s+vermerkt|eļļas\s+maiņa\s+nav\s+norādīta/iu;

/** Rindkopu sākumi (0 un katra atdalītāja beigas). */
function paragraphStarts(text: string): number[] {
  const out = [0];
  for (const m of text.matchAll(new RegExp(PARA_BREAK_RE.source, "giu"))) out.push((m.index ?? 0) + m[0].length);
  return out;
}

function paragraphStartBefore(text: string, at: number): number {
  let start = 0;
  for (const p of paragraphStarts(text)) if (p <= at) start = p;
  return start;
}

/**
 * Periods pēc pēdējās maiņas: (a) kur teksts to jau nosauc kā pārsniegumu (pozīcija), (b) rindkopa
 * par pēdējo ierakstu (pēdējā tāda), citādi pēdējā rindkopa.
 */
function locateAfterLastChange(text: string): { namedAt: number; paragraphAt: number } {
  let lastRecordAt = -1;
  for (const m of text.matchAll(new RegExp(LAST_RECORD_RE.source, "giu"))) lastRecordAt = m.index ?? lastRecordAt;
  const paragraphAt = lastRecordAt >= 0 ? paragraphStartBefore(text, lastRecordAt) : paragraphStartBefore(text, Math.max(0, text.length - 1));
  let namedAt = -1;
  for (const m of text.matchAll(new RegExp(EXCEED_RE.source, "giu"))) {
    const i = m.index ?? 0;
    if (!exceedHitIsAffirmative(text, i, m[0].length)) continue;
    const sentence = text.slice(sentenceStartBefore(text, i), sentenceEndAfter(text, i + m[0].length));
    if (i >= paragraphAt || SINCE_LAST_RE.test(plainForCheck(sentence))) namedAt = i;
  }
  // 29.12: periods jau nosaukts bez vārda «pārsniedz» («nobraukti 188 444 km, un eļļas maiņa šajā laikā … nav norādīta»).
  const stated = OIL_PERIOD_STATED_RE.exec(text);
  if (stated && stated.index > namedAt) namedAt = stated.index;
  return { namedAt, paragraphAt };
}

/**
 * Teikuma beigas eļļas piezīmju ievietošanai: punkts, aiz kura nāk lielais burts / rindas vai rindkopas beigas / tags.
 * («2019. gada 28. oktobra» nav teikuma beigas - aiz punkta mazais burts vai cipars.)
 */
const INLINE_SENTENCE_END_RE = /[.!?](?=(?:\s|&nbsp;)+[\p{Lu}„"«(]|(?:[ \t]|&nbsp;)*(?:$|\n|<))/gu;

function inlineSentenceEndAfter(text: string, at: number): number {
  INLINE_SENTENCE_END_RE.lastIndex = at;
  const m = INLINE_SENTENCE_END_RE.exec(text);
  return m ? m.index + 1 : text.length;
}

/** Turpinājums par to pašu intervālu («Šis intervāls ir 50 227 km un 39 mēneši.») - piebilde nāk pēc tā. */
const SAME_INTERVAL_CONTINUATION_RE =
  /^(?:\s|&nbsp;)*(?:Šis|Šī|Šie|Tas|Tā|Tie|This|That|Этот|Это|Dieser|Das)\s+(?:intervāl\p{L}*|period\p{L}*|posm\p{L}*|starpīb\p{L}*|ir|interval|period|gap|is|интервал|период|Intervall|Zeitraum|ist)(?!\p{L})/iu;

/**
 * 29.12 (Nils: «FlashMax to bieži ieliek nepareizā vietā, izskatās mākslīgi»): ievietošanas vieta TIEŠI aiz teikuma
 * ar pārsniegto intervālu (tā paša intervāla turpinājuma teikumi paliek pirms piebildes), tajā pašā rindkopā /
 * saraksta punktā - ne rindkopas vai lauka beigās, ne atsevišķā rindā.
 */
function oilNoteInsertAfterSentence(text: string, anchor: number): number {
  let end = inlineSentenceEndAfter(text, anchor);
  const paraEnd = paragraphEndAfter(text, anchor);
  for (let guard = 0; guard < 3; guard++) {
    const rest = text.slice(end, paraEnd);
    if (/^(?:[ \t]|&nbsp;)*(?:\n|<br)/iu.test(rest) || !SAME_INTERVAL_CONTINUATION_RE.test(rest)) break;
    const next = inlineSentenceEndAfter(text, end + 1);
    if (next > paraEnd) break;
    end = next;
  }
  return Math.min(end, paraEnd);
}

/**
 * Pievieno piebildes eļļas komentāram VIENREIZ. 29.12 (Nils): «Tas nenozīmē …» stāv tieši aiz teikuma, kurā minēts
 * pārsniegtais intervāls (kā tā paša teikuma turpinājums - nākamais teikums tajā pašā rindkopā / punktā), ne rindkopas
 * vai lauka beigās un ne atsevišķā rindā. Ja pārsnieguma teikuma nav - sadaļas „Eļļas maiņu regularitāte” rindkopas
 * beigās (tajā pašā rindkopā); ja nav arī tās - lauka beigās. Nemaina tekstu, ja pārsniegumu nav.
 * Strādā gan ar HTML (`<br><br>`), gan ar vienkāršu tekstu (tukša rinda).
 *
 * Nils 27.11: enkurs ir tikai APGALVOTS pārsniegums («neviens nepārsniedz» nav enkurs). Ja pārsniegts
 * ir periods pēc pēdējās eļļas maiņas, piebildes iet pēc rindkopas par pēdējo ierakstu; ja teksts šo
 * periodu kā pārsniegumu nenosauc, pirms piebildēm nāk deterministisks teikums ar skaitļiem
 * («Kopš pēdējās fiksētās eļļas maiņas (…) līdz pēdējam dīlera ierakstam (…) nobraukti … - tas
 * pārsniedz ražotāja intervālu.»), lai «Šajā periodā» attiektos uz konkrētu periodu.
 */
export function ensureOilIntervalNotes(
  text: string,
  intervals: readonly OilExceededInterval[],
  lang: OilNoteLang,
): string {
  const original = text ?? "";
  if (!original.trim() || intervals.length === 0) return original;
  if (oilNotesSettled(original, intervals)) return original;
  return dedupeOilThoughts(insertOilIntervalNotes(original, intervals, lang));
}

function insertOilIntervalNotes(original: string, intervals: readonly OilExceededInterval[], lang: OilNoteLang): string {
  let src = stripInsertedOilNotes(original);
  const sentences: string[] = [];

  const tail = intervals.find((iv) => iv.afterLastChange);
  const tailLoc = tail ? locateAfterLastChange(src) : null;
  if (tail && tailLoc && tailLoc.namedAt < 0) {
    const s = oilAfterLastChangeNote(lang, tail);
    if (s) sentences.push(s);
  }

  const sinceLast = intervals.find((iv) => iv.noRecordsSince && iv.fromDate);
  const exceeded = intervals.filter((iv) => !iv.noRecordsSince);
  // „Tas nenozīmē…” attiecas uz pārsniegumu - bez pārsnieguma (tikai garš periods bez ierakstiem) to neliek.
  if (exceeded.length > 0) src = stripParaphrasedNotSkippedNotes(src);
  if (exceeded.length > 0 && !oilNotSkippedNotePresent(src)) {
    const loose = findLooseNotSkippedSentence(src);
    // AI jau uzrakstīja līdzvērtīgu (nepilnu) teikumu - izņem to un pievieno kanonisko VIENREIZ parastajā vietā.
    if (loose) src = (src.slice(0, loose.start) + src.slice(loose.end)).replace(/[ \t]{2,}/g, " ");
    sentences.push(OIL_NOT_SKIPPED_NOTE[lang]);
  }
  // 17.12 (5. kārta, Vivaro): «Pēc pēdējā dīlera ieraksta … var būt veiktas neatkarīgā servisā» semantiski dublē
  // «Tas nenozīmē …» - ja pārsniegums ir (un tātad «Tas nenozīmē …»), otro piebildi neliek.
  if (
    sinceLast &&
    exceeded.length === 0 &&
    !oilNoRecordsSinceNotePresent(src) &&
    !oilNotSkippedNotePresent(src) &&
    !findLooseNotSkippedSentence(src)
  ) {
    sentences.push(oilNoRecordsSinceNote(lang, sinceLast.fromDate));
  }
  const withGeneric = intervals.filter((iv) => iv.genericDates.length > 0);
  if (withGeneric.length > 0 && !oilGenericRecordsNotePresent(src)) {
    const dates = [...new Set(withGeneric.flatMap((iv) => iv.genericDates))];
    sentences.push(oilGenericRecordsNote(lang, dates, withGeneric.length));
  }
  const withPossible = intervals.filter((iv) => (iv.possibleDates?.length ?? 0) > 0);
  if (withPossible.length > 0 && !oilPossibleChangeNotePresent(src)) {
    const dates = [...new Set(withPossible.flatMap((iv) => iv.possibleDates ?? []))];
    sentences.push(oilPossibleChangeNote(lang, dates, withPossible.length));
  }
  if (sentences.length === 0) {
    const norm = (t: string) => t.replace(/\s|&nbsp;|<br\s*\/?>/gi, "");
    return norm(src) === norm(original) ? original : src;
  }

  const isHtml = /<br\s*\/?>|<\/?(?:p|strong|b|div)\b/i.test(src);
  const addition = isHtml ? escapeHtmlText(sentences.join(" ")) : sentences.join(" ");
  const sep = isHtml ? "<br><br>" : "\n\n";

  let anchor = lastAffirmativeExceedAt(src);
  let paragraphTail = false;
  if (tailLoc) {
    // Pārsniegtais periods ir pēdējais hronoloģiski - piebildes pēc tā teikuma (vai tās rindkopas beigās, ja teksts
    // periodu nenosauc un pirms piebildes nāk koda teikums ar skaitļiem).
    const tailAnchor = tailLoc.namedAt >= 0 ? tailLoc.namedAt : tailLoc.paragraphAt;
    if (tailAnchor > anchor) {
      anchor = tailAnchor;
      paragraphTail = tailLoc.namedAt < 0;
    }
  }
  if (anchor < 0) {
    const heading = REGULARITY_HEADING_RE.exec(src);
    if (heading) {
      anchor = heading.index + heading[0].length;
      paragraphTail = true;
    }
  }
  if (anchor < 0) return `${src}${sep}${addition}`;
  const end = trimInsertPoint(src, paragraphTail ? paragraphEndAfter(src, anchor) : oilNoteInsertAfterSentence(src, anchor));
  const before = src.slice(0, end);
  // Virsraksts bez teksta («<strong>…</strong>» rindas beigās) - piebilde nākamajā rindā zem tā, ne aiz virsraksta.
  const joiner = /(?:<\/strong>|<\/b>)$/i.test(before) ? (isHtml ? "<br>" : "\n") : " ";
  return `${before}${joiner}${addition}${src.slice(end)}`;
}

/** LV «solis» locījumi -> «intervāls» tajā pašā locījumā (abi vīriešu dzimtē, saskaņojums nemainās). */
const LV_STEP_TO_INTERVAL: Record<string, string> = {
  solis: "intervāls",
  soļa: "intervāla",
  solim: "intervālam",
  soli: "intervālu",
  solī: "intervālā",
  soļi: "intervāli",
  soļu: "intervālu",
  soļiem: "intervāliem",
  soļus: "intervālus",
  soļos: "intervālos",
};

const LV_STEP_RE = /(?<!\p{L})(?:(nobraukuma|Nobraukuma)\s+)?(solis|soļa|solim|soli|solī|soļi|soļu|soļiem|soļus|soļos|Solis|Soļa|Solim|Soli|Solī|Soļi|Soļu|Soļiem|Soļus|Soļos)(?!\p{L})/gu;

/**
 * Nils 26.11 (#1291): eļļas tekstos «solis / soļi / soļu diapazons / nobraukuma solis» neizklausās labi -
 * vienmēr «intervāls / intervāli (starp eļļas maiņām)». Deterministisks labojums AI un rediģētam tekstam.
 */
export function replaceOilStepWordingLv(text: string): string {
  return (text ?? "").replace(LV_STEP_RE, (_m, prefix: string | undefined, word: string) => {
    const lower = word.toLowerCase();
    const repl = LV_STEP_TO_INTERVAL[lower] ?? word;
    const capital = (prefix ? prefix[0] === "N" : word[0] !== lower[0]);
    return capital ? repl[0]!.toUpperCase() + repl.slice(1) : repl;
  });
}

/**
 * 29.12 (Nils): atruna «Tas nenozīmē, ka eļļas maiņa nav veikta …» nepareizā vietā - atsevišķā rindkopā / rindā vai
 * tālu no teikuma ar pārsniegto intervālu (iepriekšējos 2 teikumos tajā pašā rindkopā nav apgalvota pārsnieguma).
 * Tikai brīdinājumam pirms PDF (ar roku labotu tekstu nepārraksta). Atgriež atrunas teikumu vai `null`.
 */
export function findMisplacedOilNotSkippedNote(text: string): string | null {
  const plain = plainForCheck(text ?? "");
  for (const note of [...Object.values(OIL_NOT_SKIPPED_NOTE), ...OIL_NOT_SKIPPED_NOTE_V1]) {
    const at = plain.indexOf(note);
    if (at < 0) continue;
    const head = plain.slice(0, at);
    const lineStart = Math.max(head.lastIndexOf("\n") + 1, 0);
    const sameLine = head.slice(lineStart).trim();
    // Atsevišķa rinda / rindkopa (vai saraksta punkts, kas sākas ar atrunu).
    if (!sameLine || /^[-•*]\s*$/u.test(sameLine)) return note;
    const prev = splitIntoSentencesLoose(sameLine).slice(-2).join(" ");
    if (!oilTextClaimsExceeded(prev) && !OIL_PERIOD_STATED_RE.test(prev)) return note;
    return null;
  }
  return null;
}

function splitIntoSentencesLoose(t: string): string[] {
  return t
    .split(/(?<=[.!?])\s+(?=[\p{Lu}„"«(])/u)
    .map((x) => x.trim())
    .filter(Boolean);
}

// -------------------------------------------------------------------------------------------
// 29.12 (Nils: «Nav pirmā reize!!!»): viena doma eļļas tekstā = viens teikums, viens skaitlis
// -------------------------------------------------------------------------------------------

/** 1. doma: «tas nenozīmē / nav apstiprinājums, ka eļļas maiņa nav veikta» - jebkurā formulējumā, arī virsrakstā. */
const NOT_SKIPPED_THOUGHT_RE = new RegExp(
  [
    String.raw`(?:nenozīmē|neapliecina|nepierāda|neliecina|(?:nav|ne)\s+(?:\p{L}+\s+)?(?:apstiprinājums|pierādījums|apliecinājums|apgalvojums)|nevar\s+(?:apgalvot|secināt))[^\n<]{0,60}?\s(?:eļļ|maiņ|apkop)[^\n<]{0,50}?(?<!\p{L})(?:nav|netika|izlaist)`,
    String.raw`(?:does\s+not|doesn['’]t)\s+(?:mean|prove|confirm)[^\n<]{0,80}?oil[^\n<]{0,40}?\snot(?!\p{L})|not\s+(?:proof|confirmation)[^\n<]{0,60}?oil[^\n<]{0,40}?\snot(?!\p{L})`,
    String.raw`не\s+(?:означает|доказывает|подтверждает|является)[^\n<]{0,80}?масл[^\n<]{0,40}?\sне(?!\p{L})`,
    String.raw`(?:bedeutet|beweist|bestätigt)\s+nicht[^\n<]{0,60}?\skein[^\n<]{0,20}?Öl|(?:bedeutet|beweist|bestätigt)\s+nicht[^\n<]{0,60}?Öl[^\n<]{0,60}?nicht`,
  ].join("|"),
  "iu",
);
/** 2. doma: apmeklējumi / apkopes bez darbu saraksta (apraksta, atšifrējuma) - jebkurā formulējumā. */
const VISITS_NO_LIST_THOUGHT_RE =
  /(?:apkop|ierakst|apmeklējum|vizīt)\p{L}*[^\n<]{0,70}?(?<!\p{L})(?:bez|nav\s+norādīts)\s+(?:\p{L}+\s+){0,2}?(?:darbu\s+(?:aprakst|atšifr|sarakst|satur|uzskait)|atšifrēt\p{L}*\s+darb)\p{L}*|(?:visit|record|service|entr)\p{L}*[^\n<]{0,40}?without\s+(?:a\s+)?(?:list\s+of\s+work|detailed\s+(?:description\s+of\s+work|work\s+description))|(?:визит|запис|обслуживани)\p{L}*[^\n<]{0,40}?без\s+(?:перечня|(?:подробного|детального)\s+описания)\s+работ|(?:besuch|eintr[aä]g|wartung)\p{L}*[^\n<]{0,40}?ohne\s+(?:Arbeitsliste|(?:detaillierte|genaue)\s+Arbeitsbeschreibung)/iu;

/** Citas maiņas (kārbas eļļa, siksna, šķidrumi) ir cits fakts - tās ar dzinēja eļļu nejauc. */
const OTHER_CHANGE_RE = /kārb|transmisij|haldex|reduktor|diferenciāl|siksn|ķēd|šķidrum|svec|gearbox|transmission|belt|chain|fluid|короб|ремн|цеп|жидкост|Getriebe|riemen|kette|flüssigkeit/iu;
const isNotSkippedThought = (s: string) => NOT_SKIPPED_THOUGHT_RE.test(s) && !OTHER_CHANGE_RE.test(s);
const isVisitsThought = (s: string) => VISITS_NO_LIST_THOUGHT_RE.test(s) && !OTHER_CHANGE_RE.test(s);

type ThoughtSpan = { start: number; end: number; text: string; heading: boolean };

const BLOCK_TOKEN_RE = /<br\s*\/?>|<\/?(?:p|div|li|ul|ol)(?:\s[^>]*)?>|\n/giu;

/** Teikumi (un virsrakstu rindas) ar pozīcijām oriģinālajā tekstā; HTML un vienkāršam tekstam. */
function oilSentenceSpans(text: string): ThoughtSpan[] {
  const out: ThoughtSpan[] = [];
  let lineStart = 0;
  const pushLine = (from: number, to: number) => {
    const line = text.slice(from, to);
    const plainLine = plainForCheck(line).trim();
    if (!plainLine) return;
    if (!/[.!?:]$/u.test(plainLine) && plainLine.split(/\s+/).length <= 14) {
      out.push({ start: from, end: to, text: plainLine, heading: true });
      return;
    }
    let at = 0;
    while (at < line.length) {
      const end = Math.min(sentenceEndAfter(line, at), line.length);
      const t = plainForCheck(line.slice(at, end)).trim();
      if (t) out.push({ start: from + at, end: from + end, text: t, heading: false });
      at = Math.max(end, at + 1);
    }
  };
  for (const m of text.matchAll(BLOCK_TOKEN_RE)) {
    pushLine(lineStart, m.index ?? 0);
    lineStart = (m.index ?? 0) + m[0].length;
  }
  pushLine(lineStart, text.length);
  return out;
}

const COUNT_WORDS_LV: Record<string, number> = {
  viens: 1, viena: 1, divi: 2, divas: 2, trīs: 3, četri: 4, četras: 4, pieci: 5, piecas: 5, seši: 6, sešas: 6,
  septiņi: 7, septiņas: 7, astoņi: 8, astoņas: 8, deviņi: 9, deviņas: 9, desmit: 10, vienpadsmit: 11, divpadsmit: 12,
};
const VISIT_COUNT_RE = new RegExp(
  String.raw`(?<![\d.\p{L}])(\d{1,3}|${Object.keys(COUNT_WORDS_LV).join("|")}|one|один|одна|einen)\s+(?:\p{L}+\s+){0,3}?(?:apkop|ierakst|apmeklējum|vizīt|(?:dealer\s+)?(?:visit|record)|визит|запис|Händler)`,
  "iu",
);

function visitCountOf(sentence: string): number | null {
  const m = VISIT_COUNT_RE.exec(sentence);
  if (!m) return null;
  const t = m[1]!.toLowerCase();
  if (/^\d+$/.test(t)) return Number(t);
  return COUNT_WORDS_LV[t] ?? 1;
}

export type OilThoughtScan = {
  /** «Tas nenozīmē, ka eļļas maiņa nav veikta» doma - teikumi un virsraksti. */
  notSkipped: string[];
  /** Apmeklējumi bez darbu saraksta - teikumi. */
  visits: string[];
  /** Skaitļi šajos teikumos (vienam faktam jābūt vienam skaitlim). */
  visitCounts: number[];
};

export function scanOilThoughts(text: string): OilThoughtScan {
  const spans = oilSentenceSpans(text ?? "");
  const visits = spans.filter((s) => isVisitsThought(s.text)).map((s) => s.text);
  return {
    notSkipped: spans.filter((s) => isNotSkippedThought(s.text)).map((s) => s.text),
    visits,
    visitCounts: visits.map(visitCountOf).filter((n): n is number => n != null),
  };
}

/** Kas eļļas tekstā atkārtojas vai nesakrīt pats ar sevi (vai `null`). Brīdinājumiem un ēnu vārtiem. */
export function findOilThoughtProblem(text: string): { reason: string; sentence: string } | null {
  const scan = scanOilThoughts(text);
  const counts = [...new Set(scan.visitCounts)];
  if (counts.length > 1) {
    return { reason: `apmeklējumiem bez darbu saraksta ir dažādi skaitļi (${counts.join(", ")})`, sentence: scan.visits.at(-1) ?? "" };
  }
  if (scan.notSkipped.length > 1) {
    return { reason: `atruna «eļļas maiņa nav veikta» ir ${scan.notSkipped.length} reizes`, sentence: scan.notSkipped.at(-1)! };
  }
  if (scan.visits.length > 1) {
    return { reason: `apmeklējumi bez darbu saraksta minēti ${scan.visits.length} reizes`, sentence: scan.visits.at(-1)! };
  }
  return null;
}

function factTokens(s: string): string[] {
  const flat = s.replace(/\([^)]*\)/g, " ").replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, "$1");
  return flat.match(/\d{1,2}\.\d{1,2}\.\d{4}|\d{4,}/g) ?? [];
}

/**
 * Drošības tīkls AI tekstiem (eļļas lauks, riski, kopsavilkums): no vienas domas atkārtojumiem paliek viens teikums -
 * kanoniskais, ja tāds ir, citādi pirmais. Izņem tikai drošus: virsrakstu, teikumu, kas ir tikai šī doma, vai
 * apmeklējumu teikumu, kura datumi / km ir arī citur tekstā. Pārējo atstāj - par to brīdina `findOilThoughtProblem`.
 * `keep` - ar roku rakstīts teksts: tā teikumus neizņem.
 */
export function dedupeOilThoughts(text: string, keep = ""): string {
  if (!text) return text;
  const spans = oilSentenceSpans(text);
  const a = spans.filter((s) => isNotSkippedThought(s.text));
  const b = spans.filter((s) => isVisitsThought(s.text));
  if (a.length < 2 && b.length < 2) return text;
  const canon = canonicalNotSkippedNotes();
  const isCanonA = (s: ThoughtSpan) => canon.includes(normalizeForNoteCompare(s.text));
  const keepPlain = plainForCheck(keep);
  const manual = (s: ThoughtSpan) => Boolean(keepPlain) && keepPlain.includes(s.text);
  const drop = new Set<ThoughtSpan>();
  if (a.length > 1) {
    const stay = a.find(manual) ?? a.find(isCanonA) ?? a.find((s) => !s.heading) ?? a[0]!;
    for (const s of a) {
      if (s === stay || manual(s)) continue;
      const at = NOT_SKIPPED_THOUGHT_RE.exec(s.text)?.index ?? 0;
      // «…, bet nenozīmē, ka …» ir cita fakta teikums - to neizņem.
      if (s.heading || (s.text.slice(0, at).trim().split(/\s+/).length <= 3 && factTokens(s.text).length === 0)) drop.add(s);
    }
  }
  if (b.length > 1) {
    const stay = b.find(manual) ?? b.find((s) => GENERIC_PRESENT_RE.test(s.text) && /(?:droši\s+apliecināt|cannot\s+reliably\s+confirm|не\s+можем\s+с\s+уверенностью|nicht\s+sicher\s+bestätigen|varēja\s+būt\s+mainīta|may\s+have\s+been\s+changed|могли\s+заменить|gewechselt\s+worden)/iu.test(s.text)) ?? b[0]!;
    for (const s of b) {
      if (s === stay || manual(s) || drop.has(s)) continue;
      const rest = plainForCheck(text).replace(s.text, " ").replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, "$1");
      if (factTokens(s.text).every((t) => rest.includes(t))) drop.add(s);
    }
  }
  if (drop.size === 0) return text;
  // Virsraksts, zem kura pēc izņemšanas nekas nepaliek, arī pazūd.
  for (let i = 0; i < spans.length; i++) {
    if (!spans[i]!.heading || drop.has(spans[i]!)) continue;
    let j = i + 1;
    while (j < spans.length && !spans[j]!.heading) j++;
    if (j > i + 1 && spans.slice(i + 1, j).every((s) => drop.has(s))) drop.add(spans[i]!);
  }
  let out = text;
  for (const s of [...drop].sort((x, y) => y.start - x.start)) out = out.slice(0, s.start) + out.slice(s.end);
  return out
    .replace(/<strong>(?:\s|&nbsp;)*<\/strong>/gi, "")
    .replace(/<p[^>]*>(?:\s|&nbsp;)*<\/p>/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+(?=\n|$)/g, "")
    .replace(/(<br\s*\/?>)(?:\s|&nbsp;)+/gi, "$1")
    .replace(/(?:\s|&nbsp;)+(<br\s*\/?>)/gi, "$1")
    .replace(/(<br\s*\/?>)(?:<br\s*\/?>){2,}/gi, "$1$1")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/(?:\s|<br\s*\/?>)+$/gi, "")
    .replace(/^(?:\s|<br\s*\/?>)+/gi, "");
}

/** Unikālie apmeklējumi bez darbu saraksta visos pārsniegtajos periodos - viens skaitlis tekstam, piebildei un vārtiem. */
export function oilGenericVisitDates(intervals: readonly OilExceededInterval[]): string[] {
  return [...new Set(intervals.flatMap((iv) => iv.genericDates))];
}

/**
 * Vai teksts jau ir kārtībā: atruna tieši vienreiz un pareizā vietā, periods pēc pēdējās maiņas nosaukts, apmeklējumi bez
 * darbu saraksta vienreiz ar datu skaitli. Tad (koda šablons vai ar roku labots teksts) PDF renderēšana to nemaina.
 */
function oilNotesSettled(text: string, intervals: readonly OilExceededInterval[]): boolean {
  const scan = scanOilThoughts(text);
  const since = intervals.find((iv) => iv.noRecordsSince);
  if (since && intervals.every((iv) => iv.noRecordsSince) && scan.notSkipped.length === 0) {
    return NO_RECORDS_FIRST_RE.test(plainForCheck(text)) && plainForCheck(text).includes(`(${formatNoteDate(since.fromDate)})`);
  }
  if (scan.notSkipped.length !== 1 || !OIL_NOT_SKIPPED_CURRENT.some((c) => plainForCheck(text).includes(c))) return false;
  if (findMisplacedOilNotSkippedNote(text) != null) return false;
  if (intervals.some((iv) => iv.afterLastChange) && locateAfterLastChange(text).namedAt < 0) return false;
  const dates = oilGenericVisitDates(intervals);
  if (dates.length > 0) {
    if (scan.visits.length !== 1 || !/bez\s+darbu\s+sarakst|without\s+a\s+list|без\s+перечня|ohne\s+Arbeitsliste/iu.test(scan.visits[0]!)) return false;
    const n = scan.visitCounts[0] ?? 0;
    // Ražotāja intervāls nav zināms: teksts drīkst skaitīt arī periodu pēc pēdējās maiņas, ko `intervals` nevērtē.
    // Šablons skaita arī ierakstus pirms pirmās redzamās maiņas (`lead`), ko `intervals` nevērtē.
    const exact = intervals.some((iv) => iv.afterLastChange) && !OIL_LEAD_STATED_RE.test(plainForCheck(text));
    if (exact ? n !== dates.length : n < dates.length) return false;
  } else if (scan.visits.length > 1) return false;
  return !intervals.some((iv) => (iv.possibleDates?.length ?? 0) > 0) || oilPossibleChangeNotePresent(text);
}

/** Koda šablona teikums par nobraukumu līdz pirmajai redzamajai eļļas maiņai. */
const OIL_LEAD_STATED_RE =
  /līdz\s+pirmajai\s+redzamajai\s+eļļas\s+maiņai|before\s+the\s+first\s+visible\s+oil\s+change|до\s+первой\s+видимой\s+замены|bis\s+zum\s+ersten\s+sichtbaren\s+Ölwechsel/iu;
const NO_RECORDS_FIRST_RE = new RegExp(NO_RECORDS_SINCE_SENTENCE_RE.source, "iu");
const OIL_NOT_SKIPPED_CURRENT: readonly string[] = Object.values(OIL_NOT_SKIPPED_NOTE);
