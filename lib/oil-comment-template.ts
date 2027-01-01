/**
 * Eļļas maiņas intervālu komentārs no koda (Nils 29.12.2026: «te kaut kas ir nogājis greizi … Nav pirmā reize!!!»).
 *
 * Līdz šim tekstu rakstīja AI, bet kods tam pielika piebildes: viena doma bija trīs reizes un par vienu faktu bija trīs
 * dažādi skaitļi (12, 9 un 10). Visi šī lauka fakti ir aprēķināmi, tāpēc tekstu veido šablons (LV / EN / RU / DE):
 *  1) «Ražotāja intervāls: …» (tikai, ja droši zināms);
 *  2) eļļas maiņu regularitāte - skaits, datumi, starpības, kur pārsniegts;
 *  3) periods pēc pēdējās maiņas - tikai, ja būtisks: VIENA atruna un VIENS teikums ar VIENU apmeklējumu skaitu.
 * Dublikāts vai otrs skaitlis nav iespējams pēc uzbūves. Tīrs fails, bez AI.
 */
import type { AutoRecordsBlockState } from "@/lib/admin-source-blocks";
import { parseDotOrIsoDateToMs } from "@/lib/clean-date-str";
import { formatOemOilCaption, oilIntervalKmTolerance, type OemOilInterval } from "@/lib/oem-oil-interval";
import {
  buildOilIntervalSeriesForBlock,
  dealerOilIntervalSourceRows,
  OEM_UNKNOWN_CAPTION_LV,
  oilBlockIsBev,
  oilExceededIntervalsForBlock,
  oilOemUnknownForBlock,
  oilTailSpanForBlock,
  resolveOilIntervalOemWithSource,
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
  isGenericDealerRecordWork,
  lvSingular,
  OIL_NOT_SKIPPED_NOTE,
  oilGenericRecordsNote,
  oilNoRecordsSinceNote,
  oilPossibleChangeNote,
  ruForm,
  type OilNoteLang,
} from "@/lib/oil-interval-dealer-notes";

/** Līdz tik maiņām nosauc katru ar datumu un km; vairāk - kopsavilkums (saraksts jau ir PDF tabulā). */
const LISTED_CHANGES_MAX = 3;
/** Tik pārsniegtos intervālus nosauc ar datumiem; vairāk - skaits un garākais. */
const LISTED_EXCEEDED_MAX = 2;

type Words = {
  regularity: string;
  afterLast: string;
  km: string;
  and: string;
  months: (n: number) => string;
  /** «no 12 līdz 41 mēnesim». */
  range: (km: string | null, months: [number, number] | null) => string;
  none: (from: string, to: string | null) => string;
  one: (at: string) => string;
  listed: (n: number, list: string) => string;
  summary: (n: number, from: string, to: string) => string;
  between: (what: string) => string;
  /** Divas maiņas: «Starp tām ir …» + vērtējums vienā teikumā. */
  betweenOk: (what: string, byKm: boolean) => string;
  betweenNear: (what: string) => string;
  betweenOver: (what: string) => string;
  allOk: (byKm: boolean) => string;
  allNear: (maxKm: string) => string;
  over: (k: number, items: string) => string;
  overMany: (k: number, longest: string) => string;
  step: (from: string, to: string, what: string) => string;
  gap: (from: string, to: string, what: string) => string;
  /** Nobraukums līdz pirmajai redzamajai eļļas maiņai ir lielāks par intervālu (01.01.2027). */
  lead: (km: string) => string;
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
    range: (km, m) =>
      `Intervāli starp tām ir ${[km ? `no ${km.replace("|", " līdz ")} km` : "", m ? `no ${m[0]} līdz ${m[1]} ${lvSingular(m[1]) ? "mēnesim" : "mēnešiem"}` : ""].filter(Boolean).join(" un ")}.`,
    none: (from, to) =>
      to
        ? `Mums pieejamajos dīlera datos no ${from} līdz ${to} dzinēja eļļas maiņa nav norādīta.`
        : `Mums pieejamajos dīlera datos ir viens ieraksts - ${from}, un tajā dzinēja eļļas maiņa nav norādīta.`,
    one: (at) => `Mums pieejamajos dīlera datos ir precīzi identificējama viena dzinēja eļļas maiņa: ${at}. Ar vienu maiņu intervālu aprēķināt nevar.`,
    listed: (n, list) => `Mums pieejamajos dīlera datos ir precīzi identificējamas ${LV_COUNT[n]} dzinēja eļļas maiņas: ${list}.`,
    summary: (n, from, to) =>
      `Mums pieejamajos dīlera datos ir precīzi ${lvSingular(n) ? "identificējama" : "identificējamas"} ${LV_COUNT[n] ?? n} dzinēja eļļas ${lvSingular(n) ? "maiņa" : "maiņas"} - pirmā ${from}, pēdējā ${to}.`,
    between: (what) => `Starp tām ir ${what}.`,
    betweenOk: (what, byKm) => `Starp tām ir ${what}, kas ${byKm ? "pēc nobraukuma " : ""}iekļaujas ražotāja noteiktajā intervālā.`,
    betweenNear: (what) => `Starp tām ir ${what}, kas praktiski atbilst ražotāja noteiktajam intervālam.`,
    betweenOver: (what) => `Starp tām ir ${what}, kas pārsniedz ražotāja noteikto intervālu.`,
    allOk: (byKm) => `Visi intervāli starp eļļas maiņām ${byKm ? "pēc nobraukuma " : ""}iekļaujas ražotāja noteiktajā intervālā.`,
    allNear: (max) => `Visi intervāli starp eļļas maiņām praktiski atbilst ražotāja noteiktajam (lielākais - ${max} km).`,
    over: (k, items) => `Ražotāja noteikto intervālu ${k === 1 ? "pārsniedz viens no tiem" : "pārsniedz divi no tiem"}: ${items}.`,
    overMany: (k, longest) => `Ražotāja noteikto intervālu pārsniedz ${k} no tiem, visvairāk - ${longest}.`,
    step: (from, to, what) => `no ${from} līdz ${to} - ${what}`,
    gap: (from, to, what) => `No ${from} līdz ${to} ir ${what}, un eļļas maiņa šajā laikā dīlera datos nav norādīta.`,
    lead: (km) => `Līdz pirmajai redzamajai eļļas maiņai nobraukti ${km} km, un eļļas maiņa šajā laikā mums pieejamajos datos nav norādīta.`,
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
    range: (km, m) =>
      `The intervals between them range from ${[km ? `${km.replace("|", " to ")} km` : "", m ? `${m[0]} to ${m[1]} months` : ""].filter(Boolean).join(" and from ")}.`,
    none: (from, to) =>
      to
        ? `From ${from} to ${to}, no oil change is recorded in the dealer data.`
        : `The official dealer data contains one record - ${from}, and no oil change is recorded in the dealer data.`,
    one: (at) => `One engine oil change can be precisely identified in the dealer data available to us: ${at}. An interval cannot be calculated from a single change.`,
    listed: (n, list) => `In the dealer data available to us, ${EN_COUNT[n]} engine oil changes can be precisely identified: ${list}.`,
    summary: (n, from, to) => `In the dealer data available to us, ${n} engine oil changes can be precisely identified - the first on ${from}, the last on ${to}.`,
    between: (what) => `There are ${what} between them.`,
    betweenOk: (what, byKm) => `There are ${what} between them, which is within the manufacturer interval${byKm ? " by mileage" : ""}.`,
    betweenNear: (what) => `There are ${what} between them, which practically matches the manufacturer interval.`,
    betweenOver: (what) => `There are ${what} between them, which exceeds the manufacturer interval.`,
    allOk: (byKm) => `All intervals between oil changes are within the manufacturer interval${byKm ? " by mileage" : ""}.`,
    allNear: (max) => `All intervals between oil changes practically match the manufacturer interval (the longest is ${max} km).`,
    over: (k, items) => `${k === 1 ? "One of them exceeds" : "Two of them exceed"} the manufacturer interval: ${items}.`,
    overMany: (k, longest) => `${k} of them exceed the manufacturer interval, the longest being ${longest}.`,
    step: (from, to, what) => `from ${from} to ${to} - ${what}`,
    gap: (from, to, what) => `From ${from} to ${to} there are ${what}, and no oil change is recorded in the dealer data for this time.`,
    lead: (km) => `${km} km were driven before the first visible oil change, and no oil change is recorded in the dealer data for this time.`,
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
    range: (km, m) =>
      `Интервалы между ними - ${[km ? `от ${km.replace("|", " до ")} км` : "", m ? `от ${m[0]} до ${m[1]} ${m[1] % 10 === 1 && m[1] % 100 !== 11 ? "месяца" : "месяцев"}` : ""].filter(Boolean).join(" и ")}.`,
    none: (from, to) =>
      to
        ? `С ${from} до ${to} замена масла за это время в данных дилера не указана.`
        : `В данных официального дилера одна запись - ${from}; замена масла за это время в данных дилера не указана.`,
    one: (at) => `В доступных нам данных дилера точно определяется одна замена моторного масла: ${at}. По одной замене интервал рассчитать нельзя.`,
    listed: (n, list) => `В доступных нам данных дилера точно определяются ${RU_COUNT[n]} замены моторного масла: ${list}.`,
    summary: (n, from, to) =>
      `В доступных нам данных дилера точно ${n % 10 === 1 && n % 100 !== 11 ? "определяется" : "определяются"} ${n} ${ruForm(n, "замена", "замены", "замен")} моторного масла - первая ${from}, последняя ${to}.`,
    between: (what) => `Между ними ${what}.`,
    betweenOk: (what, byKm) => `Между ними ${what}, что ${byKm ? "по пробегу " : ""}укладывается в интервал производителя.`,
    betweenNear: (what) => `Между ними ${what}, что практически соответствует интервалу производителя.`,
    betweenOver: (what) => `Между ними ${what}, что превышает интервал производителя.`,
    allOk: (byKm) => `Все интервалы между заменами масла ${byKm ? "по пробегу " : ""}укладываются в интервал производителя.`,
    allNear: (max) => `Все интервалы между заменами масла практически соответствуют интервалу производителя (самый длинный - ${max} км).`,
    over: (k, items) => `Интервал производителя ${k === 1 ? "превышает один из них" : "превышают два из них"}: ${items}.`,
    overMany: (k, longest) => `Число интервалов, которые превышают интервал производителя: ${k}; самый длинный - ${longest}.`,
    step: (from, to, what) => `с ${from} до ${to} - ${what}`,
    gap: (from, to, what) => `С ${from} до ${to} - ${what}, и замена масла за это время в данных дилера не указана.`,
    lead: (km) => `До первой видимой замены масла пройдено ${km} км, и замена масла за это время в данных дилера не указана.`,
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
    range: (km, m) =>
      `Die Intervalle dazwischen liegen bei ${[km ? `${km.replace("|", " bis ")} km` : "", m ? `${m[0]} bis ${m[1]} ${m[1] === 1 ? "Monat" : "Monaten"}` : ""].filter(Boolean).join(" und ")}.`,
    none: (from, to) =>
      to
        ? `Vom ${from} bis zum ${to}: in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`
        : `Die Daten des offiziellen Händlers enthalten einen Eintrag - ${from}; in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`,
    one: (at) => `In den uns verfügbaren Händlerdaten ist ein Motorölwechsel eindeutig erkennbar: ${at}. Aus einem einzelnen Wechsel lässt sich kein Intervall berechnen.`,
    listed: (n, list) => `In den uns verfügbaren Händlerdaten sind ${DE_COUNT[n]} Motorölwechsel eindeutig erkennbar: ${list}.`,
    summary: (n, from, to) => `In den uns verfügbaren Händlerdaten sind ${n} Motorölwechsel eindeutig erkennbar - der erste am ${from}, der letzte am ${to}.`,
    between: (what) => `Dazwischen liegen ${what}.`,
    betweenOk: (what, byKm) => `Dazwischen liegen ${what}, das liegt ${byKm ? "nach Kilometern " : ""}im Herstellerintervall.`,
    betweenNear: (what) => `Dazwischen liegen ${what}, das entspricht praktisch dem Herstellerintervall.`,
    betweenOver: (what) => `Dazwischen liegen ${what}, das überschreitet das Herstellerintervall.`,
    allOk: (byKm) => `Alle Intervalle zwischen den Ölwechseln liegen ${byKm ? "nach Kilometern " : ""}im Herstellerintervall.`,
    allNear: (max) => `Alle Intervalle zwischen den Ölwechseln entsprechen praktisch dem Herstellerintervall (das längste: ${max} km).`,
    over: (k, items) => `${k === 1 ? "Eines davon überschreitet" : "Zwei davon überschreiten"} das Herstellerintervall: ${items}.`,
    overMany: (k, longest) => `${k} davon überschreiten das Herstellerintervall, das längste: ${longest}.`,
    step: (from, to, what) => `vom ${from} bis zum ${to} - ${what}`,
    gap: (from, to, what) => `Vom ${from} bis zum ${to} sind es ${what}, in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`,
    lead: (km) => `Bis zum ersten sichtbaren Ölwechsel wurden ${km} km gefahren, in den Händlerdaten ist in dieser Zeit kein Ölwechsel vermerkt.`,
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
  /** Ražotāja intervāls, ja kods to nezina, bet tas ir zināms citādi (divu modeļu meklēšana Eiropas avotos, `oem-oil-lookup.ts`). */
  oemFallback?: OemOilInterval | null;
  engineCode?: string | null;
  bev?: boolean;
  nowMs?: number;
};

/** Vai pirmajai rindai kods jau zina ražotāja intervālu (vai droši zina, ka tas nav zināms) - tad AI nevajag. */
export function oilCommentOemKnownInCode(block: AutoRecordsBlockState): boolean {
  return oilOemUnknownForBlock(block) || resolveOilIntervalOemWithSource(block) != null;
}

function oemCaption(oem: OemOilInterval | null, code: string, cbs: boolean): string {
  if (!oem) return OEM_UNKNOWN_CAPTION_LV;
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

  const known = oilOemUnknownForBlock(source) ? null : (resolveOilIntervalOemWithSource(source)?.oem ?? opts.oemFallback ?? null);
  const code = opts.engineCode ?? source.outvinReport?.vehicleInfo?.engineCode ?? "";
  const vin = source.outvinReport?.vehicleInfo?.vinCode || source.oneautoIngest?.lastFetchedVin || "";
  const caption = oemCaption(known, code, /^(?:WBA|WBS|WBX|WBY|WMW)/i.test(vin));
  // Turpmāk visi aprēķini ir ar tieši to intervālu, kas ir pirmajā rindā (tāpat to nolasīs PDF tabula un vārti).
  const block: AutoRecordsBlockState = { ...source, oilChangeIntervalNotes: caption };
  const series = buildOilIntervalSeriesForBlock({ ...block, ...(block.oilIntervalChart ? { oilIntervalChart: { ...block.oilIntervalChart, highlightOverOem: true } } : {}) });
  const oem = series.oem;
  const intervals = oilExceededIntervalsForBlock(block, { oemText: caption, claimText: "", nowMs: opts.nowMs });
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
  const stepText = (s: { p: OilChangeIntervalPoint; prev: OilChangeIntervalPoint }) =>
    w.step(at(s.prev.date, s.prev.km), at(s.p.date, s.p.km), size(s.p.intervalKm, s.p.intervalMonths));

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
    leadKm != null ? rows.filter((r) => (parseDotOrIsoDateToMs(r.date) || 0) < (parseDotOrIsoDateToMs(pts[0]!.date) || 0) && isGenericDealerRecordWork(r.works)).map((r) => r.date.trim()) : [],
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
    visitDates.length > 0 ? oilGenericRecordsNote(lang, visitDates, periods.length) : "",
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
    body.push(w.one(at(first.date, first.km)));
    if (schedule > 0) body.push(w.schedule(true));
  } else {
    if (pts.length <= LISTED_CHANGES_MAX) {
      const items = pts.map((p) => at(p.date, p.km));
      body.push(w.listed(pts.length, `${items.slice(0, -1).join(", ")} ${w.and} ${items.at(-1)}`));
    } else {
      body.push(w.summary(pts.length, at(first.date, first.km), at(last.date, last.km)));
    }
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
      const months = steps.map((s) => s.p.intervalMonths).filter((n): n is number => n != null && n > 0);
      body.push(
        w.range(
          kms.length > 0 ? `${formatKmInt(Math.min(...kms))}|${formatKmInt(Math.max(...kms))}` : null,
          months.length > 0 ? [Math.min(...months), Math.max(...months)] : null,
        ),
      );
      if (oem != null && over.length === 0) {
        body.push(nearOver ? w.allNear(formatKmInt(Math.max(...kms))) : w.allOk(flexibleTime));
      }
    }
    if (flexibleTime) body.push(w.flexible);
    if (oem != null && over.length > 0 && pts.length > 2) {
      const longest = [...over].sort((a, b) => (b.p.intervalKm ?? 0) - (a.p.intervalKm ?? 0) || (b.p.intervalMonths ?? 0) - (a.p.intervalMonths ?? 0))[0]!;
      body.push(over.length <= LISTED_EXCEEDED_MAX ? w.over(over.length, over.map(stepText).join("; ")) : w.overMany(over.length, stepText(longest)));
    }
    if (oem == null) {
      for (const s of over.slice(-1)) body.push(w.gap(at(s.prev.date, s.prev.km), at(s.p.date, s.p.km), size(s.p.intervalKm, s.p.intervalMonths)));
    }
  }
  if (first && leadKm != null) body.push(w.lead(formatKmInt(leadKm)));
  if (first && (leadKm != null || over.length > 0) && !tailMatters) body.push(...sinceSentence, ...notes);

  const paragraphs = [caption, `${w.regularity}\n${body.join(" ")}`];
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
