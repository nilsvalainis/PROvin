/**
 * Eļļas maiņas intervālu komentārs no koda (Nils 29.12.2026: «te kaut kas ir nogājis greizi … Nav pirmā reize!!!»).
 *
 * Līdz šim tekstu rakstīja AI, bet kods tam pielika piebildes: viena doma bija trīs reizes un par vienu faktu bija trīs
 * dažādi skaitļi (12, 9 un 10). Visi šī lauka fakti ir aprēķināmi, tāpēc tekstu veido šablons (LV / EN / RU / DE):
 *  1) «Ražotāja intervāls: …» - TIKAI, ja pierādīts šim auto (Nils 01.01.2027); citādi rindas nav un teksts neko nevērtē;
 *  2) eļļas maiņu regularitāte - skaits, datumi, starpības, kur pārsniegts;
 *  3) periods pēc pēdējās maiņas - tikai, ja būtisks: VIENA atruna un VIENS teikums ar VIENU apmeklējumu skaitu.
 * Dublikāts vai otrs skaitlis nav iespējams pēc uzbūves. Tīrs fails, bez AI.
 */
import { aiExpertSourceCommentToRichHtml } from "@/lib/admin-rich-comment-html";
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { formatOemOilCaption, oilIntervalKmTolerance, type OemOilInterval } from "@/lib/oem-oil-interval";
import {
  buildOilIntervalSeriesForBlock,
  dealerOilIntervalSourceRows,
  oilBlockIsBev,
  oilExceededIntervalsForBlock,
  oilGenericDatesBeforeFirstChange,
  oilIntervalNotesWithRequiredNotes,
  oilTailSpanForBlock,
} from "@/lib/oil-change-interval-chart";
import {
  OIL_DEALER_GAP_KM,
  OIL_DEALER_GAP_MONTHS,
  oilFlexibleTimeNoteNeeded,
  type OilChangeIntervalPoint,
} from "@/lib/oil-change-intervals";
import {
  detectOilNoteLang,
  formatKmInt,
  formatNoteDate,
  lvSingular,
  OIL_NOT_SKIPPED_NOTE,
  oilGenericRecordsNote,
  oilNoRecordsSinceNote,
  oilPossibleChangeNote,
  ruForm,
  type OilNoteLang,
} from "@/lib/oil-interval-dealer-notes";

type Words = {
  regularity: string;
  afterLast: string;
  km: string;
  and: string;
  months: (n: number) => string;
  none: (from: string, to: string | null) => string;
  one: string;
  summary: (n: number) => string;
  between: (what: string) => string;
  /** Divas maiņas: «Starp tām ir …» + vērtējums vienā teikumā. */
  betweenOk: (what: string, byKm: boolean) => string;
  betweenNear: (what: string) => string;
  betweenOver: (what: string) => string;
  allOk: (byKm: boolean) => string;
  allNear: (maxKm: string) => string;
  /** Viens pārsniegts intervāls - tikai izmērs (datumi ir maiņu sarakstā un tabulā). */
  overOne: (what: string) => string;
  overMany: (k: number, longest: string) => string;
  gap: (from: string, to: string, what: string) => string;
  /** Laiks pirms pirmās redzamās maiņas / pēc pēdējā ieraksta - trūkst ierakstu, ne eļļas maiņu (01.01.2027). */
  missing: (before: boolean, after: boolean, one: boolean) => string;
  /** Pēc pēdējā dīlera ieraksta datu vairs nav (pirms kopīgās atrunas). */
  since: (date: string) => string;
  flexible: string;
  schedule: (all: boolean) => string;
  tail: (from: string, to: string, km: string | null, months: string | null) => string;
};

const LV_COUNT = ["", "viena", "divas", "trīs", "četras", "piecas", "sešas", "septiņas", "astoņas", "deviņas"];
const EN_COUNT = ["", "one", "two", "three"];
const DE_COUNT = ["", "einen", "zwei", "drei"];
const RU_COUNT = ["", "одна", "две", "три"];

const WORDS: Record<OilNoteLang, Words> = {
  lv: {
    regularity: "Eļļas maiņu regularitāte",
    afterLast: "Periods pēc pēdējās fiksētās eļļas maiņas",
    km: "km",
    and: "un",
    months: (n) => `${n} ${lvSingular(n) ? "mēnesis" : "mēneši"}`,
    none: (from, to) =>
      to
        ? `Mums pieejamajos dīlera datos no ${from} līdz ${to} dzinēja eļļas maiņa nav norādīta.`
        : `Mums pieejamajos dīlera datos ir viens ieraksts - ${from}, un tajā dzinēja eļļas maiņa nav norādīta.`,
    one: "Mums pieejamajos dīlera datos skaidri norādīta viena dzinēja eļļas maiņa. Ar vienu maiņu intervālu aprēķināt nevar.",
    summary: (n) => `Mums pieejamajos dīlera datos skaidri ${lvSingular(n) ? "norādīta" : "norādītas"} ${LV_COUNT[n] ?? n} dzinēja eļļas ${lvSingular(n) ? "maiņa" : "maiņas"}.`,
    between: (what) => `Starp tām ir ${what}.`,
    betweenOk: (what, byKm) => `Starp tām ir ${what}, kas ${byKm ? "pēc nobraukuma " : ""}iekļaujas ražotāja noteiktajā intervālā.`,
    betweenNear: (what) => `Starp tām ir ${what}, kas praktiski atbilst ražotāja noteiktajam intervālam.`,
    betweenOver: (what) => `Starp tām ir ${what}, kas pārsniedz ražotāja noteikto intervālu.`,
    allOk: (byKm) => `Visi intervāli starp eļļas maiņām ${byKm ? "pēc nobraukuma " : ""}iekļaujas ražotāja noteiktajā intervālā.`,
    allNear: (max) => `Visi intervāli starp eļļas maiņām praktiski atbilst ražotāja noteiktajam (lielākais - ${max} km).`,
    overOne: (what) => `Viens intervāls starp tām (${what}) pārsniedz ražotāja noteikto.`,
    overMany: (k, longest) => `Ražotāja noteikto pārsniedz ${k} ${lvSingular(k) ? "intervāls" : "intervāli"} starp tām, garākais - ${longest}.`,
    gap: (from, to, what) => `No ${from} līdz ${to} ir ${what}, un eļļas maiņa šajā laikā dīlera datos nav norādīta.`,
    missing: (b, a, one) => {
      const t = (one ? [b && "pirms tās", a && "pēc tās"] : [b && "pirms pirmās", a && "pēc pēdējās"]).filter(Boolean).join(" un ");
      return `Par laiku ${t}${one ? "" : " no tām"} eļļas maiņu ierakstu mums nav.`;
    },
    since: (d) => `Pēc ${d} ierakstu mums pieejamajos datos nav.`,
    flexible: "Automašīnai ir mainīgs apkopes intervāls, tāpēc laiks starp maiņām ir orientējošs.",
    schedule: (all) =>
      `${all ? "Šīs maiņas ir" : "Daļa šo maiņu ir"} ražotāja plānotās apkopes, kas pēc ražotāja programmas ietver motoreļļas un eļļas filtra maiņu.`,
    tail: (from, to, km, months) =>
      `No ${from} līdz pēdējam dīlera ierakstam ${to} ${[km ? `nobraukti ${km} km` : "", months ? (/mēnesis$/.test(months) ? `pagājis ${months}` : `pagājuši ${months}`) : ""].filter(Boolean).join(" un ")}, un eļļas maiņa šajā laikā dīlera datos vairs nav norādīta.`,
  },
  en: {
    regularity: "Oil change regularity",
    afterLast: "Period after the last recorded oil change",
    km: "km",
    and: "and",
    months: (n) => `${n} ${n === 1 ? "month" : "months"}`,
    none: (from, to) =>
      to
        ? `From ${from} to ${to}, no oil change is recorded in the dealer data.`
        : `The official dealer data contains one record - ${from}, and no oil change is recorded in the dealer data.`,
    one: "One engine oil change is clearly recorded in the dealer data available to us. An interval cannot be calculated from a single change.",
    summary: (n) => `In the dealer data available to us, ${EN_COUNT[n] ?? n} engine oil changes are clearly recorded.`,
    between: (what) => `There are ${what} between them.`,
    betweenOk: (what, byKm) => `There are ${what} between them, which is within the manufacturer interval${byKm ? " by mileage" : ""}.`,
    betweenNear: (what) => `There are ${what} between them, which practically matches the manufacturer interval.`,
    betweenOver: (what) => `There are ${what} between them, which exceeds the manufacturer interval.`,
    allOk: (byKm) => `All intervals between oil changes are within the manufacturer interval${byKm ? " by mileage" : ""}.`,
    allNear: (max) => `All intervals between oil changes practically match the manufacturer interval (the longest is ${max} km).`,
    overOne: (what) => `One interval between them (${what}) exceeds the manufacturer interval.`,
    overMany: (k, longest) => `${k} intervals between them exceed the manufacturer interval, the longest being ${longest}.`,
    gap: (from, to, what) => `From ${from} to ${to} there are ${what}, and no oil change is recorded in the dealer data for this time.`,
    missing: (b, a, one) => { const t = one ? [b && "before it", a && "after it"] : [b && "before the first", a && "after the last"]; const j = t.filter(Boolean).join(" and "); return `${j[0]!.toUpperCase()}${j.slice(1)}${one ? "" : " of them"}, no oil change is recorded in the dealer data.`; },
    since: (d) => `The data available to us contains no records after ${d}.`,
    flexible: "The car has a variable service interval, so the time between changes is indicative.",
    schedule: (all) =>
      `${all ? "These changes are" : "Some of these changes are"} scheduled manufacturer services, which include an engine oil and oil filter change under the manufacturer programme.`,
    tail: (from, to, km, months) =>
      `From ${from} to the last dealer record on ${to}, ${km ? `${km} km were driven${months ? ` over ${months}` : ""}` : `${months} passed`}, and no further oil change is recorded in the dealer data for this time.`,
  },
  ru: {
    regularity: "Регулярность замены масла",
    afterLast: "Период после последней зафиксированной замены масла",
    km: "км",
    and: "и",
    months: (n) => `${n} ${ruForm(n, "месяц", "месяца", "месяцев")}`,
    none: (from, to) =>
      to
        ? `С ${from} до ${to} замена масла за это время в данных дилера не указана.`
        : `В данных официального дилера одна запись - ${from}; замена масла за это время в данных дилера не указана.`,
    one: "В доступных нам данных дилера четко указана одна замена моторного масла. По одной замене интервал рассчитать нельзя.",
    summary: (n) => `В доступных нам данных дилера четко ${ruForm(n, "указана", "указаны", "указано")} ${RU_COUNT[n] ?? n} ${ruForm(n, "замена", "замены", "замен")} моторного масла.`,
    between: (what) => `Между ними ${what}.`,
    betweenOk: (what, byKm) => `Между ними ${what}, что ${byKm ? "по пробегу " : ""}укладывается в интервал производителя.`,
    betweenNear: (what) => `Между ними ${what}, что практически соответствует интервалу производителя.`,
    betweenOver: (what) => `Между ними ${what}, что превышает интервал производителя.`,
    allOk: (byKm) => `Все интервалы между заменами масла ${byKm ? "по пробегу " : ""}укладываются в интервал производителя.`,
    allNear: (max) => `Все интервалы между заменами масла практически соответствуют интервалу производителя (самый длинный - ${max} км).`,
    overOne: (what) => `Один интервал между ними (${what}) превышает интервал производителя.`,
    overMany: (k, longest) => `Число интервалов между ними, которые превышают интервал производителя: ${k}; самый длинный - ${longest}.`,
    gap: (from, to, what) => `С ${from} до ${to} - ${what}, и замена масла за это время в данных дилера не указана.`,
    missing: (b, a, one) => { const t = one ? [b && "до неё", a && "после неё"] : [b && "до первой", a && "после последней"]; const j = t.filter(Boolean).join(" и "); return `${j[0]!.toUpperCase()}${j.slice(1)}${one ? "" : " из них"} замена масла за это время в данных дилера не указана.`; },
    since: (d) => `После ${d} записей в доступных нам данных нет.`,
    flexible: "У автомобиля изменяемый интервал обслуживания, поэтому время между заменами ориентировочное.",
    schedule: (all) =>
      `${all ? "Эти замены -" : "Часть этих замен -"} плановые обслуживания производителя, которые по его программе включают замену моторного масла и масляного фильтра.`,
    tail: (from, to, km, months) =>
      `С ${from} до последней записи дилера ${to} ${km ? `пройдено ${km} км${months ? ` за ${months}` : ""}` : `прошло ${months}`}, и замена масла за это время в данных дилера больше не указана.`,
  },
  de: {
    regularity: "Regelmäßigkeit der Ölwechsel",
    afterLast: "Zeitraum nach dem letzten erfassten Ölwechsel",
    km: "km",
    and: "und",
    months: (n) => `${n} ${n === 1 ? "Monat" : "Monate"}`,
    none: (from, to) =>
      to
        ? `Vom ${from} bis zum ${to}: in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`
        : `Die Daten des offiziellen Händlers enthalten einen Eintrag - ${from}; in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`,
    one: "In den uns verfügbaren Händlerdaten ist ein Motorölwechsel eindeutig vermerkt. Aus einem einzelnen Wechsel lässt sich kein Intervall berechnen.",
    summary: (n) => `In den uns verfügbaren Händlerdaten sind ${DE_COUNT[n] ?? n} Motorölwechsel eindeutig vermerkt.`,
    between: (what) => `Dazwischen liegen ${what}.`,
    betweenOk: (what, byKm) => `Dazwischen liegen ${what}, das liegt ${byKm ? "nach Kilometern " : ""}im Herstellerintervall.`,
    betweenNear: (what) => `Dazwischen liegen ${what}, das entspricht praktisch dem Herstellerintervall.`,
    betweenOver: (what) => `Dazwischen liegen ${what}, das überschreitet das Herstellerintervall.`,
    allOk: (byKm) => `Alle Intervalle zwischen den Ölwechseln liegen ${byKm ? "nach Kilometern " : ""}im Herstellerintervall.`,
    allNear: (max) => `Alle Intervalle zwischen den Ölwechseln entsprechen praktisch dem Herstellerintervall (das längste: ${max} km).`,
    overOne: (what) => `Ein Intervall dazwischen (${what}) überschreitet das Herstellerintervall.`,
    overMany: (k, longest) => `${k} Intervalle dazwischen überschreiten das Herstellerintervall, das längste: ${longest}.`,
    gap: (from, to, what) => `Vom ${from} bis zum ${to} sind es ${what}, in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`,
    missing: (b, a, one) => { const t = one ? [b && "davor", a && "danach"] : [b && "vor dem ersten", a && "nach dem letzten"]; const j = t.filter(Boolean).join(" und "); return `${j[0]!.toUpperCase()}${j.slice(1)}${one ? "" : " davon"}: in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`; },
    since: (d) => `Nach dem ${d} enthalten die uns verfügbaren Daten keine Einträge.`,
    flexible: "Das Fahrzeug hat ein variables Serviceintervall, daher ist die Zeit zwischen den Wechseln nur ein Richtwert.",
    schedule: (all) =>
      `${all ? "Diese Wechsel sind" : "Ein Teil dieser Wechsel sind"} planmäßige Herstellerwartungen, die laut Herstellerprogramm einen Motoröl- und Ölfilterwechsel enthalten.`,
    tail: (from, to, km, months) =>
      `Vom ${from} bis zum letzten Händlereintrag am ${to} ${km ? `wurden ${km} km gefahren${months ? ` (${months})` : ""}` : `liegen ${months}`}, in den Händlerdaten ist in dieser Zeit kein weiterer Ölwechsel vermerkt.`,
  },
};

export type OilCommentOptions = {
  /** `null` / nav dots - valoda no dīlera darbu teksta (RAW produkts). */
  lang?: OilNoteLang | null;
  engineCode?: string | null;
  bev?: boolean;
  nowMs?: number;
};

function oemCaption(oem: OemOilInterval, code: string, cbs: boolean): string {
  const cap = formatOemOilCaption(oem);
  const extra = [code.trim(), cbs ? "CBS" : ""].filter(Boolean).join(", ");
  return extra ? `${cap.replace(/km\.$/, "km")} (${extra})` : cap;
}

/**
 * Pilns eļļas lauka teksts (vienkāršs teksts: rindkopas ar tukšu rindu, virsraksts savā rindā) vai `null`, ja šablons
 * neder: elektroauto vai dīlera datos nav neviena datēta ieraksta.
 */
export function buildOilCommentFromFacts(source: AutoRecordsBlockState, opts: OilCommentOptions = {}): string | null {
  if (opts.bev ?? oilBlockIsBev(source)) return null;
  const rows = dealerOilIntervalSourceRows(source).filter((r) => parseDotOrIsoDateToMs(r.date));
  if (rows.length === 0) return null;
  const lang = opts.lang ?? detectOilNoteLang(rows.map((r) => r.works).join("\n"));
  const w = WORDS[lang];

  const block = source;
  const series = buildOilIntervalSeriesForBlock({ ...block, ...(block.oilIntervalChart ? { oilIntervalChart: { ...block.oilIntervalChart, highlightOverOem: true } } : {}) });
  const oem = series.oem;
  const code = opts.engineCode ?? source.outvinReport?.vehicleInfo?.engineCode ?? "";
  const vin = source.outvinReport?.vehicleInfo?.vinCode || source.oneautoIngest?.lastFetchedVin || "";
  const caption = oem ? oemCaption(oem, code, /^(?:WBA|WBS|WBX|WBY|WMW)/i.test(vin)) : "";
  const intervals = oilExceededIntervalsForBlock(block, { claimText: "", nowMs: opts.nowMs });
  const tail = oilTailSpanForBlock(block);

  const at = (date: string, km: number | null): string => {
    const d = formatNoteDate(date);
    const k = km != null && km > 0 ? `${formatKmInt(km)} ${w.km}` : "";
    return d && k ? `${d} (${k})` : d || k;
  };
  const size = (km: number | null, months: number | null): string =>
    [km != null && km > 0 ? `${formatKmInt(km)} ${w.km}` : "", months != null && months > 0 ? w.months(months) : ""].filter(Boolean).join(` ${w.and} `);

  const pts = series.points;
  const steps = pts
    .map((p, i) => ({ p, prev: pts[i - 1] as OilChangeIntervalPoint | undefined }))
    .filter((s): s is { p: OilChangeIntervalPoint; prev: OilChangeIntervalPoint } => s.prev != null && size(s.p.intervalKm, s.p.intervalMonths) !== "");
  const isOver = (p: OilChangeIntervalPoint) => p.kind === "gap" || p.tone === "stretch" || p.periodTone === "stretch";
  const over = steps.filter((s) => isOver(s.p));
  const nearOver = oem != null && over.length === 0 && steps.some((s) => (s.p.intervalKm ?? 0) > oem.km);
  const flexibleTime = oilFlexibleTimeNoteNeeded(series);

  // --- Periods pēc pēdējās maiņas (pārsniegts vai, ja ražotāja intervāls nav zināms, acīmredzami garš) ---
  const tailExceeded = intervals.some((iv) => iv.afterLastChange) || (pts.length === 0 && intervals.some((iv) => !iv.noRecordsSince));
  const tailLong = oem == null && tail != null && ((tail.km ?? 0) > OIL_DEALER_GAP_KM || (tail.months ?? 0) > OIL_DEALER_GAP_MONTHS);
  const tailMatters = tail != null && (tailExceeded || tailLong);

  // 01.01.2027 (Nils, RS5): robs PIRMS pirmās redzamās eļļas maiņas (72 132 km) ir tāds pats iztrūkums kā starp maiņām.
  const firstKm = pts[0]?.km ?? null;
  const leadLimit = oem ? oem.km + oilIntervalKmTolerance(oem.km) : OIL_DEALER_GAP_KM;
  const leadKm = firstKm != null && firstKm > leadLimit ? firstKm : null;

  // --- Viena atruna un viens apmeklējumu skaits visam laukam ---
  const periods = [
    ...intervals.filter((iv) => !iv.noRecordsSince).map((iv) => iv.genericDates),
    ...(tailLong && tail ? [tail.genericDates] : []),
    leadKm != null ? oilGenericDatesBeforeFirstChange(source) : [],
  ].filter((d) => d.length > 0);
  const visitDates = [...new Set(periods.flat())].sort((a, b) => (parseDotOrIsoDateToMs(a) || 0) - (parseDotOrIsoDateToMs(b) || 0)).map((d) => formatNoteDate(d));
  const tailFromMs = tail ? parseDotOrIsoDateToMs(tail.fromDate) || 0 : 0;
  const possibleDates = [
    ...new Set([
      ...intervals.flatMap((iv) => iv.possibleDates ?? []),
      ...(tailLong ? (series.possiblePoints ?? []).filter((p) => (parseDotOrIsoDateToMs(p.date) || 0) > tailFromMs).map((p) => p.date) : []),
    ]),
  ];
  const notes = [
    OIL_NOT_SKIPPED_NOTE[lang],
    visitDates.length > 0 ? oilGenericRecordsNote(lang, visitDates) : "",
    possibleDates.length > 0 ? oilPossibleChangeNote(lang, possibleDates.map(formatNoteDate), 1) : "",
  ].filter(Boolean);

  const since = intervals.find((iv) => iv.noRecordsSince);
  const sinceSentence = since ? [w.since(formatNoteDate(since.fromDate))] : [];

  // --- Regularitāte ---
  const body: string[] = [];
  const first = pts[0];
  const last = pts.at(-1);
  const schedule = pts.filter((p) => p.scheduleBased).length;
  if (!first || !last) {
    const sorted = [...rows].sort((a, b) => (parseDotOrIsoDateToMs(a.date) || 0) - (parseDotOrIsoDateToMs(b.date) || 0));
    const km = Number((sorted[0]!.odometer ?? "").replace(/\D/g, "")) || null;
    body.push(w.none(at(sorted[0]!.date, km), tail ? at(tail.toDate, tail.toKm) : null), ...notes);
  } else if (pts.length === 1) {
    body.push(w.one);
    if (schedule > 0) body.push(w.schedule(true));
  } else {
    body.push(w.summary(pts.length));
    if (schedule > 0) body.push(w.schedule(schedule === pts.length));
    if (pts.length === 2 && steps.length === 1) {
      const what = size(steps[0]!.p.intervalKm, steps[0]!.p.intervalMonths);
      if (oem == null) {
        if (over.length === 0) body.push(w.between(what));
      } else {
        body.push(over.length > 0 ? w.betweenOver(what) : nearOver ? w.betweenNear(what) : w.betweenOk(what, flexibleTime));
      }
    } else if (steps.length > 0) {
      const kms = steps.map((s) => s.p.intervalKm).filter((n): n is number => n != null && n > 0);
      if (oem != null && over.length === 0) {
        body.push(nearOver ? w.allNear(formatKmInt(Math.max(...kms))) : w.allOk(flexibleTime));
      }
    }
    if (flexibleTime) body.push(w.flexible);
    if (oem != null && over.length > 0 && pts.length > 2) {
      const longest = [...over].sort((a, b) => (b.p.intervalKm ?? 0) - (a.p.intervalKm ?? 0) || (b.p.intervalMonths ?? 0) - (a.p.intervalMonths ?? 0))[0]!;
      const what = size(longest.p.intervalKm, longest.p.intervalMonths);
      body.push(over.length === 1 ? w.overOne(what) : w.overMany(over.length, what));
    }
    if (oem == null) {
      for (const s of over.slice(-1)) body.push(w.gap(at(s.prev.date, s.prev.km), at(s.p.date, s.p.km), size(s.p.intervalKm, s.p.intervalMonths)));
    }
  }
  // Nils 01.01.2027: īsi, datumi un km jau ir tabulā; teksts nedrīkst izskatīties tā, it kā eļļa ilgi nebūtu mainīta -
  // periodi bez ierakstiem ir vienā teikumā, uzreiz ar atrunu.
  const before = first != null && leadKm != null;
  const after = first != null && since != null && !tailMatters && (before || over.length > 0);
  if (before || after) body.push(w.missing(before, after, pts.length === 1));
  if (first && !tailMatters && (before || after || over.length > 0)) body.push(...notes);

  const paragraphs = [...(caption ? [caption] : []), `${w.regularity}\n${body.join(" ")}`];
  if (first && tail && tailMatters) {
    const kmIsReason = tail.km != null && (oem == null || tail.km > oem.km);
    const months = kmIsReason ? null : tail.months;
    const sentence = w.tail(
      formatNoteDate(tail.fromDate),
      at(tail.toDate, tail.toKm),
      tail.km != null ? formatKmInt(tail.km) : null,
      months != null && months > 0 ? w.months(months) : null,
    );
    paragraphs.push(`${w.afterLast}\n${[sentence, ...sinceSentence, ...notes].join(" ")}`);
  }
  const text = paragraphs.join("\n\n");
  // Atruna jau ir - otrreiz «var būt veiktas neatkarīgā servisā» neraksta.
  if (since && !text.includes(OIL_NOT_SKIPPED_NOTE[lang])) return `${text} ${oilNoRecordsSinceNote(lang, since.fromDate)}`;
  return text;
}

/**
 * Eļļas lauka teksts PDF vajadzībām. Saglabātam (vecam) tekstam, no kura nepierādīts ražotāja intervāls izņemts un pāri
 * nav palicis nekas saturīgs, lieto koda faktu tekstu - klients nepaliek ar tabulu bez paskaidrojuma.
 */
export function oilNotesForPdf(
  block: AutoRecordsBlockState,
  text: string,
  lang?: OilNoteLang | null,
  opts: { bev?: boolean; engineCode?: string | null; nowMs?: number } = {},
): string {
  const out = oilIntervalNotesWithRequiredNotes(block, text, lang, opts);
  if (!text.trim() || opts.bev || out === text) return out;
  const plain = out.replace(/<[^>]+>/g, " ").trim();
  // Saturīgs = vismaz viens pilns teikums ar skaitli (datums, km vai skaits).
  if (/\d[^.!?]*[.!?]/.test(plain)) return out;
  const facts = buildOilCommentFromFacts(block, { ...opts, lang: lang ?? detectOilNoteLang(text) });
  return facts ? aiExpertSourceCommentToRichHtml(facts) : out;
}
