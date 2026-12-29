/**
 * Dīlera «Komentāri» fakti, ko raksta kods (Nils 29.12.2026), jo AI tos palaida garām vai aprakstīja neveikli:
 *  1) auto stāvēja ilgāk par 3 nedēļām ar to pašu nobraukumu - abi datumi, iemeslu nemin (22.12 likums);
 *  2) acīmredzamas nobraukuma ievades kļūdas («1 km» pie 65 500 km) - VIENS saprotams teikums par visām.
 * Teksts klienta valodā (LV / EN / RU / DE). Tīrs fails.
 */
import { splitIntoSentences } from "@/lib/lv-sentences";
import { formatKmInt, lvSingular, ruForm, type OilNoteLang } from "@/lib/oil-interval-dealer-notes";
import {
  monotoneLastReading,
  odometerEntryErrors,
  serviceStandstills,
  standstillDate,
  textMentionsStandstill,
  type OdometerEntryError,
  type Standstill,
} from "@/lib/service-standstill";

type Row = { date: string; odometer: string; works?: string };

/** Ieraksts par maiņas / nomas auto pie dīkstāves - fakts, ko vērts nosaukt. */
const LOAN_CAR_RE = /maiņas\s+auto|aizvietotāj\p{L}*\s+auto|ersatzfahrzeug|ersatzwagen|mietwagen|courtesy\s+car|loan(?:er)?\s+car|replacement\s+(?:car|vehicle)|подменн\p{L}*\s+авто/iu;

/** Nobraukums abos galos (tās dienas lielākais rādījums); `exact` - abos datumos tieši tas pats. */
function standstillKm(rows: readonly Row[], s: Standstill): { km: number; exact: boolean } {
  const at = (d: string) => Math.max(0, ...rows.filter((r) => standstillDate(r.date) === d).map((r) => Number(r.odometer.replace(/\D/g, "")) || 0));
  const from = at(s.fromDate);
  const to = at(s.toDate);
  return { km: Math.max(from, to), exact: from === to };
}

export function dealerStandstillParagraph(rows: readonly Row[], s: Standstill, lang: OilNoteLang): string {
  const reading = standstillKm(rows, s);
  const km = formatKmInt(reading.km);
  const about = (word: string) => (reading.exact ? "" : `${word} `);
  const loan = [s.fromDate, s.toDate].find((d) => rows.some((r) => standstillDate(r.date) === d && LOAN_CAR_RE.test(r.works ?? "")));
  switch (lang) {
    case "en":
      return `The mileage did not change from ${s.fromDate} to ${s.toDate}\nBoth dates show ${about("about")}${km} km, with ${s.weeks} weeks between them.${loan ? ` On ${loan} the dealer data also contains an entry for a replacement car.` : ""} The reason is not shown in the data.`;
    case "ru":
      return `С ${s.fromDate} до ${s.toDate} пробег не изменился\nНа обе даты зафиксировано ${about("около")}${km} км, между ними ${s.weeks} ${ruForm(s.weeks, "неделя", "недели", "недель")}.${loan ? ` ${loan} в данных дилера есть также запись о подменном автомобиле.` : ""} Причина в данных не указана.`;
    case "de":
      return `Vom ${s.fromDate} bis zum ${s.toDate} blieb der Kilometerstand unverändert\nAn beiden Tagen sind ${about("rund")}${km} km erfasst, dazwischen liegen ${s.weeks} Wochen.${loan ? ` Am ${loan} gibt es in den Händlerdaten auch einen Eintrag zu einem Ersatzfahrzeug.` : ""} Der Grund ist in den Daten nicht ersichtlich.`;
    default:
      return `No ${s.fromDate} līdz ${s.toDate} nobraukums nav mainījies\nAbos datumos fiksēti ${about("ap")}${km} km, starp tiem ir ${s.weeks} ${lvSingular(s.weeks) ? "nedēļa" : "nedēļas"}.${loan ? ` ${loan} dīlera datos ir arī ieraksts par maiņas auto.` : ""} Iemesls datos nav redzams.`;
  }
}

function joinItems(items: string[], and: string): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${and} ${items.at(-1)}`;
}

/** Viens teikums par visiem kļūdainajiem rādījumiem + kāpēc tās ir ievades kļūdas. */
export function dealerEntryErrorParagraph(rows: readonly Row[], lang: OilNoteLang): string {
  const errors = odometerEntryErrors(rows);
  if (errors.length === 0) return "";
  const last = monotoneLastReading(rows);
  const near = formatKmInt(Math.round(Math.max(...errors.map((e) => e.nearKm)) / 100) * 100);
  const one = errors.length === 1;
  const n = errors.length;
  const list = (sep: string, unit: string, and: string) => joinItems(errors.map((e, i) => `${e.date}${i === 0 ? sep : " -"} ${formatKmInt(e.km)} ${unit}`), and);
  const end = last ? `${formatKmInt(last.km)} ` : "";
  switch (lang) {
    case "en":
      return `${one ? "One mileage reading does" : `${n} mileage readings do`} not fit the chronology\n${one ? "On " : ""}${list(one ? "" : " -", "km", "and")} ${one ? "was" : "were"} entered, although about ${near} km had been recorded for the car at the same time. ${one ? "This is" : "These are"} most likely ${one ? "a data entry error" : "data entry errors"}${last ? `: in the other records the mileage rises steadily to ${end}km (${last.date})` : ""}.`;
    case "ru":
      return `${one ? "Одно показание пробега не вписывается" : `${n} ${ruForm(n, "показание", "показания", "показаний")} пробега не вписываются`} в хронологию\n${list(one ? " записан" : " -", "км", "и")}, хотя в это же время у автомобиля зафиксировано около ${near} км. Скорее всего, это ${one ? "ошибка" : "ошибки"} ввода${last ? `: в остальных записях пробег последовательно растёт до ${end}км (${last.date})` : ""}.`;
    case "de":
      return `${one ? "Ein Kilometerstand passt" : `${n} Kilometerstände passen`} nicht in die Chronologie\n${list(one ? " wurden" : " -", "km", "und")} eingetragen, obwohl zur selben Zeit rund ${near} km erfasst waren. Höchstwahrscheinlich ${one ? "ist das ein Eingabefehler" : "sind das Eingabefehler"}${last ? `: in den übrigen Einträgen steigt der Kilometerstand stetig bis ${end}km (${last.date})` : ""}.`;
    default: {
      const heads = ["", "Viens nobraukuma rādījums neiederas", "Divi nobraukuma rādījumi neiederas", "Trīs nobraukuma rādījumi neiederas"];
      return `${heads[n] ?? `${n} nobraukuma rādījumi neiederas`} hronoloģijā\n${list(" ierakstīts", "km", "un")}, lai gan tajā pašā laikā automašīnai fiksēti ap ${near} km. Visticamāk, ${one ? "tā ir ievades kļūda" : "tās ir ievades kļūdas"}${last ? `: pārējos ierakstos nobraukums secīgi pieaug līdz ${end}km (${last.date})` : ""}.`;
    }
  }
}

const KM_TOPIC_RE = /nobraukum|odometr|rādījum|mileage|odometer|reading|пробег|показани|Kilometerst|Tachostand/iu;

function mentionsKm(text: string, km: number): boolean {
  return new RegExp(`(?<![\\d\\u00a0]|\\d )${formatKmInt(km).replace(/ /g, "[ \\u00a0]?")}\\s*(?:km|км)`, "iu").test(text);
}

/**
 * Vai rindkopa ir tikai par kļūdainajiem rādījumiem: katrs teikums ir par nobraukumu vai satur km skaitli, un nosaukts
 * vismaz viens no tiem. Rindkopu ar darbiem kods neaizstāj.
 */
function isEntryErrorParagraph(para: string, errors: readonly OdometerEntryError[]): boolean {
  if (!errors.some((e) => mentionsKm(para, e.km))) return false;
  const body = para.split("\n").filter((l, i) => i > 0 || /[.!?]$/.test(l.trim())).join(" ");
  return KM_TOPIC_RE.test(para) && splitIntoSentences(body).every((s) => !s.trim() || KM_TOPIC_RE.test(s) || /\d\s*(?:km|км)(?!\p{L})/iu.test(s) || /kļūd|error|ошибк|fehler/iu.test(s));
}

/**
 * Komentāri pēc AI: ievades kļūdu rindkopa = koda rindkopa (aizstāj AI versiju, vai pievieno, ja tās nav), dīkstāve - ja
 * tekstā nav abu datumu. Pārējais teksts nemainās; atkārtoti palaižot, nekas nedublējas.
 */
export function ensureDealerCommentCodeFacts(text: string, rows: readonly Row[], lang: OilNoteLang): string {
  if (!text.trim()) return text;
  const paras = text.split(/\n{2,}/);
  const errors = odometerEntryErrors(rows);
  if (errors.length > 0) {
    const code = dealerEntryErrorParagraph(rows, lang);
    const at = paras.findIndex((p) => isEntryErrorParagraph(p, errors));
    if (at >= 0) {
      paras[at] = code;
      for (let i = paras.length - 1; i > at; i--) if (isEntryErrorParagraph(paras[i]!, errors)) paras.splice(i, 1);
    } else if (!errors.every((e) => mentionsKm(text, e.km))) {
      paras.push(code);
    }
  }
  for (const s of serviceStandstills(rows)) {
    if (!textMentionsBothDates(paras.join("\n\n"), s)) paras.push(dealerStandstillParagraph(rows, s, lang));
  }
  return paras.join("\n\n");
}

/** Viena rindkopa nosauc abus dīkstāves datumus (ne divas dažādas rindkopas par citiem darbiem). */
function textMentionsBothDates(text: string, s: Standstill): boolean {
  return text.split(/\n{2,}/).some((p) => textMentionsStandstill(p, s) && KM_TOPIC_RE.test(p));
}
