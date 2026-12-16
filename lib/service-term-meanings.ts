/**
 * Servisa terminu vārdnīca (Nila lēmums 03.12.2026 «A - ieviest skaidros gadījumus»).
 * Avots: uzdevumi/servisa-terminu-vardnica-2026-12-03.md (tikai ticamība A/B).
 *
 * 1. Ražotāja plānotā apkope = eļļas maiņa «pēc ražotāja apkopes programmas» (kā Toyota/Lexus #1469):
 *    Mercedes «Service A / B» (+ «Wartung A/B», «A-Service», «Maintenance A/B», «Apkope A», «A apkope»),
 *    Porsche «Minor maintenance» / «Kleine Wartung» / «Mazā apkope». Elektroauto (BEV) - nē: rinda
 *    saņem piezīmi «elektroauto - plānotā apkope bez motoreļļas», un eļļas maiņā tā neskaitās.
 * 2. Informatīvi ieraksti, kas NAV servisa vizīte (vizīšu skaits, intervāli, «pēdējais ieraksts»):
 *    VW grupas «Delivery inspection» (pirmspārdošanas sagatavošana), «Workshop remark» (dīlera piezīme),
 *    BMW «Key Read History», Volvo programmatūras biļeteni (QB / TJ / TOTAL UPGRADE / Software update),
 *    ja tas ir vienīgais ieraksta saturs. Km rādījums no šīm rindām nobraukumā paliek.
 * 3. Īss skaidrojums klientam pie skopa ieraksta (LV/EN/RU/DE, bez avotu nosaukumiem, bez verdikta).
 * 4. Neskaidrie («Apkope» / «Service» bez darbu saraksta): eļļas maiņa nezināma, nevis «nav».
 */
import type { AutoRecordsServiceWorkRow } from "@/lib/auto-records-service-works";
import {
  foldOilWorkText,
  hasOilScheduleNote,
  isEngineOilChangeWork,
  isManufacturerOilServiceWork,
  OIL_BEV_SCHEDULE_NOTE_RE,
} from "@/lib/oil-change-intervals";
import { isGenericDealerRecordWork } from "@/lib/oil-interval-dealer-notes";
import {
  tagToyotaLexusServiceOilRows,
  toyotaOilHintsFromBlock,
  isToyotaLexusVehicle,
  type ToyotaOilBlockLike,
  type ToyotaOilVehicleHints,
} from "@/lib/toyota-lexus-service-oil";
import { isBatteryElectricVehicle } from "@/lib/vehicle-bev";

export type ServiceTermLang = "lv" | "en" | "ru" | "de";

// ---------------------------------------------------------------------------------------------
// Marka
// ---------------------------------------------------------------------------------------------

export type ServiceTermMake = "mercedes" | "porsche" | "bmw" | "vag" | "volvo" | "toyota" | "other";

const MAKE_WMI: readonly [RegExp, ServiceTermMake][] = [
  [/^(?:WDD|WDB|WDC|WDF|W1K|W1N|W1V|WCD|WEB|4JG|55S)/i, "mercedes"],
  [/^(?:WP0|WP1)/i, "porsche"],
  [/^(?:WBA|WBS|WBX|WBY|WMW|4US|5UX|5YM)/i, "bmw"],
  [/^(?:WVW|WVG|WV1|WV2|WAU|WA1|WUA|TRU|TMB|VSS|3VW)/i, "vag"],
  [/^(?:YV1|YV2|YV4|LYV)/i, "volvo"],
];
const MAKE_TEXT: readonly [RegExp, ServiceTermMake][] = [
  [/(?:^|[^\p{L}])Mercedes(?:-Benz)?(?:[^\p{L}]|$)/iu, "mercedes"],
  [/(?:^|[^\p{L}])Porsche(?:[^\p{L}]|$)/iu, "porsche"],
  [/(?:^|[^\p{L}])(?:BMW|MINI)(?:[^\p{L}]|$)/iu, "bmw"],
  [/(?:^|[^\p{L}])(?:Volkswagen|VW|Audi|[ŠS]koda|SEAT|Cupra)(?:[^\p{L}]|$)/iu, "vag"],
  [/(?:^|[^\p{L}])Volvo(?:[^\p{L}]|$)/iu, "volvo"],
];

export function serviceTermMakeOf(h: ToyotaOilVehicleHints | null | undefined): ServiceTermMake | null {
  if (!h) return null;
  if (isToyotaLexusVehicle(h)) return "toyota";
  const vin = (h.vin ?? "").trim();
  for (const [re, make] of MAKE_WMI) if (re.test(vin)) return make;
  for (const d of h.descriptions ?? []) {
    for (const [re, make] of MAKE_TEXT) if (re.test(d ?? "")) return make;
  }
  return vin || (h.descriptions ?? []).some((d) => (d ?? "").trim()) ? "other" : null;
}

function hintsAreBev(h: ToyotaOilVehicleHints): boolean {
  const models = (h.descriptions ?? []).filter((d): d is string => typeof d === "string");
  return isBatteryElectricVehicle({ fuel: h.fuel, engineCodes: h.engineCodes, models, oilText: h.oilText });
}

// ---------------------------------------------------------------------------------------------
// 1. Ražotāja plānotā apkope = eļļas maiņa
// ---------------------------------------------------------------------------------------------

/** Porsche «Minor maintenance» / «Kleine Wartung» / «Mazā apkope» (pēc `foldOilWorkText`). Lielā - C, neskaitām. */
const PORSCHE_MINOR_RE =
  /(?:^|[^\p{L}])(?:minor\s+maintenance|kleine\s+wartung|kleine\s+inspektion|maz\p{L}*\s+(?:visp\p{L}*\s+)?apkop\p{L}*|vispar\p{L}*\s+maz\p{L}*\s+apkop\p{L}*|мал\p{L}*\s+(?:то|техобслуживан\p{L}*))(?![\p{L}])/u;

export function isPorscheMinorMaintenanceWork(works: string): boolean {
  const f = foldOilWorkText(works ?? "");
  return Boolean(f) && PORSCHE_MINOR_RE.test(f);
}

function splitWorkLines(works: string): string[] {
  return (works ?? "")
    .split(/\r?\n+|;\s*/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Vai rindā eļļas maiņa ir tieši pateikta (ne tikai ar plānotās apkopes nosaukumu). */
function hasExplicitOilLine(works: string, scheduleLine: (line: string) => boolean): boolean {
  return splitWorkLines(works).some((l) => !scheduleLine(l) && isEngineOilChangeWork(l));
}

const NOTE_LANG_OF = (works: string): ServiceTermLang => {
  if (/[Ѐ-ӿ]/.test(works)) return "ru";
  const f = foldOilWorkText(works);
  if (/[āčēģīķļņšūž]/i.test(works) || /\bapkop/.test(f)) return "lv";
  if (/\b(?:wartung|inspektion|olwechsel)\b/.test(f)) return "de";
  return "en";
};

const SCHEDULE_OIL_NOTE: Record<ServiceTermLang, string> = {
  lv: "Motoreļļas un eļļas filtra maiņa (pēc ražotāja apkopes programmas)",
  en: "Engine oil and oil filter change (per manufacturer service schedule)",
  ru: "Engine oil change, замена моторного масла и масляного фильтра (по регламенту производителя)",
  de: "Motoröl- und Ölfilterwechsel (gemäß Herstellerwartungsplan)",
};

const BEV_SCHEDULE_NOTE: Record<ServiceTermLang, string> = {
  lv: "Elektroauto - plānotā apkope bez motoreļļas",
  en: "Electric vehicle - scheduled service without engine oil",
  ru: "Электромобиль - плановое ТО без моторного масла",
  de: "Elektrofahrzeug - Wartung ohne Motoröl",
};

/**
 * Mercedes «Service A/B» un Porsche «Minor maintenance» rindām pievieno piezīmi «pēc ražotāja apkopes
 * programmas» (ja eļļas maiņa nav jau tieši pateikta citā rindā). Elektroauto - piezīmi «bez motoreļļas»
 * (tad rinda eļļas maiņā NEskaitās). Citas rindas un citas markas nemainās.
 */
export function tagManufacturerScheduleOilRows(
  rows: readonly AutoRecordsServiceWorkRow[],
  hints: ToyotaOilVehicleHints | null | undefined,
): AutoRecordsServiceWorkRow[] {
  const make = serviceTermMakeOf(hints);
  const bev = hints ? hintsAreBev(hints) : false;
  return rows.map((r) => {
    const works = r.works ?? "";
    if (!works.trim() || hasOilScheduleNote(works) || OIL_BEV_SCHEDULE_NOTE_RE.test(works)) return r;
    const ab = splitWorkLines(works).some(isManufacturerOilServiceWork);
    const porsche = make === "porsche" && isPorscheMinorMaintenanceWork(works);
    if (!ab && !porsche) return r;
    const scheduleLine = (l: string) => isManufacturerOilServiceWork(l) || (porsche && isPorscheMinorMaintenanceWork(l));
    if (hasExplicitOilLine(works, scheduleLine)) return r;
    const lang = NOTE_LANG_OF(works);
    if (bev) return { ...r, works: `${works.trim()}. ${BEV_SCHEDULE_NOTE[lang]}` };
    return { ...r, works: `${works.trim()}. ${SCHEDULE_OIL_NOTE[lang]}` };
  });
}

/** Toyota/Lexus (#1469) + Mercedes A/B + Porsche: viena vieta eļļas tabulai un AI faktiem. */
export function tagServiceScheduleOilRowsForBlock(
  rows: readonly AutoRecordsServiceWorkRow[],
  block: ToyotaOilBlockLike | null | undefined,
): AutoRecordsServiceWorkRow[] {
  const hints = toyotaOilHintsFromBlock(block);
  return tagManufacturerScheduleOilRows(tagToyotaLexusServiceOilRows(rows, hints), hints);
}

// ---------------------------------------------------------------------------------------------
// 2. Informatīvi ieraksti (nav servisa vizīte)
// ---------------------------------------------------------------------------------------------

export type DealerInfoOnlyKind = "delivery_inspection" | "workshop_remark" | "key_read" | "software_update";

const DELIVERY_LINE_RE =
  /^(?:pre-?\s?delivery\s+(?:inspection|check|service)|delivery\s+inspection|auslieferungs?\s*inspektion|auslieferungsdurchsicht|(?:fahrzeug)?(?:ü|ue|u)bergabe\s*-?\s*(?:inspektion|durchsicht|pr(?:ü|ue|u)fung)|pdi(?:\s*-?\s*(?:check|inspection|inspektion|service))?|pirms\s?(?:atdo[šs]anas|nodo[šs]anas|p[āa]rdo[šs]anas|izsnieg[šs]anas|pieg[āa]des)\s+(?:p[āa]rbaude|sagatavo[šs]ana)|pieg[āa]des\s+p[āa]rbaude|pirms\s+pieg[āa]des\s+sagatavo[šs]ana|pirmslaic[īi]g[āa]\s+p[āa]rbaude|предпродажн\p{L}*\s+(?:подготовк\p{L}*|проверк\p{L}*))(?:\s*\((?:pdi|pirms\p{L}*\s+p[āa]rbaude|pre-?delivery\p{L}*)\))?$/iu;

const REMARK_LINE_RE =
  /^(?:workshop\s+remark|werkstatthinweis|servisa\s+piez[īi]me|darbn[īi]cas\s+piez[īi]me|d[īi]lera\s+piez[īi]me|замечание\s+(?:мастерской|сервиса))$/iu;

const KEY_READ_LINE_RE =
  /^(?:key\s*read(?:\s*history)?|atsl[ēe]gas\s+nolas[īi]jums(?:\s*\(cbs\))?|cbs\s+nolas[īi]jums|detaliz[ēe]ts\s+darbu\s+saraksts(?:\s+atskait[ēe])?\s+nav\s+pieejams)$/iu;

/** Volvo programmatūras biļetens / atjauninājums kā vienīgais darbs (QB, TJ, TOTAL UPGRADE, VCM/CMQ). */
const SOFTWARE_LINE_RE =
  /^\*?(?:software\s+(?:control\s+module\s+downloading|update|download(?:ing)?|complete\s+upgrade|upgrade)|(?:vad[īi]bas\s+modu[ļl]a\s+)?programmat[ūu]r\p{L}*\s+(?:lejupiel[āa]de|atjaunin[āa]\p{L}*|iel[āa]de)|(?:piln\p{L}*\s+)?programmat[ūu]ras\s+atjaunin[āa]\p{L}*|(?:total|vcm|cmq|ihu|tcam|sw)(?:\/(?:vcm|cmq|ihu|tcam))?(?:\s+\w+)?\s+upgrade(?:\s+[a-z]{1,3}\d{2,3})?|sw\s+download\s+prep|tj\s*:?\s*\d{4,6}(?:\s+.*(?:programmat|software|upgrade).*)?|qb\s*-?\s*[a-z]?\s*\d{4,6})(?:\s*\(\d{6,9}\))?$/iu;

function normalizeInfoLine(l: string): string {
  return l.replace(/\s+/g, " ").trim().replace(/[.:;,]+$/, "").trim();
}

/**
 * 09.12 (Porsche Cayenne 2026): PDI rinda var būt divās valodās vai ar kodu - «Pirmsatdošanas pārbaude (PDI) /
 * Pre-delivery inspection», «PDI - Übergabeinspektion». Rinda ir piegādes pārbaude, ja VISAS daļas tādas ir.
 */
function isDeliveryInspectionPart(p: string): boolean {
  if (DELIVERY_LINE_RE.test(p)) return true;
  // «PDI Übergabedurchsicht», «PDI: Pre-delivery inspection» - kods priekšā.
  const noCode = p.replace(/^pdi\s*[:–-]?\s+/i, "");
  return noCode !== p && DELIVERY_LINE_RE.test(noCode);
}

/**
 * 09.12 (īstie Porsche dati): PDI rindai blakus «pirmsapkalpošanas pārbaude» (EN «pre-service inspection»,
 * RU «предсервисный осмотр») - tā ir tās pašas piegādes pārbaudes daļa, ne apkope. Pati par sevi - nav PDI.
 */
const PRE_SERVICE_PART_RE =
  /^(?:pirms\s?apkalpo[šs]anas\s+p[āa]rbaude|pirms\s?servisa\s+p[āa]rbaude|pre-?\s?service\s+(?:inspection|check)|предсервисн\p{L}*\s+(?:осмотр|проверк\p{L}*)|vor-?\s?(?:service|wartungs?)\s*-?\s*(?:inspektion|pr(?:ü|ue|u)fung|check))$/iu;

function splitDeliveryParts(l: string): string[] {
  return l
    .split(/\s+[-–—|/]\s+|\s*\/\s*|\s*,\s*|\s*;\s*/)
    .map(normalizeInfoLine)
    .filter(Boolean);
}

/** Rindas daļas: visas ir PDI vai «pirmsapkalpošanas pārbaude», vismaz viena - PDI. */
function isDeliveryInspectionLine(l: string): boolean {
  if (isDeliveryInspectionPart(l)) return true;
  const parts = splitDeliveryParts(l);
  return (
    parts.length > 1 &&
    parts.some(isDeliveryInspectionPart) &&
    parts.every((p) => isDeliveryInspectionPart(p) || PRE_SERVICE_PART_RE.test(p))
  );
}

/** Rinda (vai tās daļa) ir PDI papildus pārbaude bez paša PDI («pirmsapkalpošanas pārbaude»). */
function isPreServiceCompanionLine(l: string): boolean {
  const parts = splitDeliveryParts(l);
  return parts.length > 0 && parts.every((p) => PRE_SERVICE_PART_RE.test(p));
}

/**
 * 09.12: PDI vizītes darbu rindas klientam - tikai viena tīra rinda («Pirmsatdošanas pārbaude (PDI)»), bez
 * dubulta skaidrojuma un bez «pirmsapkalpošanas pārbaude» piedēkļa (čips jau saka «Pirmspārdošanas pārbaude»).
 * null - vizīte nav tikai PDI.
 */
export function deliveryInspectionDisplayLines(lines: readonly string[]): string[] | null {
  if (dealerInfoOnlyKind(lines.join("\n")) !== "delivery_inspection") return null;
  for (const l of lines) {
    const first = splitDeliveryParts(normalizeInfoLine(l)).find(isDeliveryInspectionPart);
    if (first) return [first];
    if (isDeliveryInspectionPart(normalizeInfoLine(l))) return [normalizeInfoLine(l)];
  }
  return null;
}

/** Ieraksta veids, ja VISAS rindas ir informatīvas (piem. tikai «Delivery inspection» + «Workshop remark»); citādi null. */
export function dealerInfoOnlyKind(works: string): DealerInfoOnlyKind | null {
  const lines = (works ?? "")
    .split(/\r?\n+|;\s*/)
    .map(normalizeInfoLine)
    .filter(Boolean);
  if (lines.length === 0) return null;
  let delivery = 0;
  let remark = 0;
  let key = 0;
  let software = 0;
  let preService = 0;
  for (const l of lines) {
    if (isDeliveryInspectionLine(l)) delivery++;
    else if (isPreServiceCompanionLine(l)) preService++;
    else if (REMARK_LINE_RE.test(l)) remark++;
    else if (KEY_READ_LINE_RE.test(l)) key++;
    else if (SOFTWARE_LINE_RE.test(l)) software++;
    else return null;
  }
  if (delivery > 0) return "delivery_inspection";
  if (preService > 0) return null;
  if (software > 0) return "software_update";
  if (key > 0 && /key\s*read|nolas[īi]jums/i.test(works)) return "key_read";
  if (remark > 0) return "workshop_remark";
  return null;
}

export function isDealerInfoOnlyWorks(works: string): boolean {
  return dealerInfoOnlyKind(works) != null;
}

/** Rindas bez informatīvajiem ierakstiem (vizīšu skaitam, intervāliem, «pēdējam ierakstam»). */
export function withoutDealerInfoOnlyRows<T extends { works?: string | null }>(rows: readonly T[]): T[] {
  return rows.filter((r) => !isDealerInfoOnlyWorks(r.works ?? ""));
}

export const DEALER_INFO_ONLY_LABEL_LV = "Informatīvs ieraksts";

const INFO_KIND_NAME: Record<DealerInfoOnlyKind, Record<ServiceTermLang, string>> = {
  delivery_inspection: {
    lv: "pirmspārdošanas sagatavošana",
    en: "pre-delivery preparation",
    ru: "предпродажная подготовка",
    de: "Auslieferungsvorbereitung",
  },
  workshop_remark: { lv: "dīlera piezīme", en: "dealer note", ru: "заметка дилера", de: "Händlernotiz" },
  key_read: { lv: "atslēgas datu nolasīšana", en: "key data read-out", ru: "считывание данных ключа", de: "Schlüsselauslesung" },
  software_update: {
    lv: "programmatūras atjauninājums",
    en: "software update",
    ru: "обновление ПО",
    de: "Software-Update",
  },
};

export function dealerInfoKindName(kind: DealerInfoOnlyKind, lang: ServiceTermLang = "lv"): string {
  return INFO_KIND_NAME[kind][lang] ?? INFO_KIND_NAME[kind].lv;
}

/** PDF: «Pēdējais dīlera ieraksts 02.06.2026 - atslēgas datu nolasīšana (auto bija pie dīlera, apkope ierakstā nav redzama).» */
export function dealerLastInfoRecordNote(kind: DealerInfoOnlyKind, date: string, lang: ServiceTermLang = "lv"): string {
  const name = dealerInfoKindName(kind, lang);
  switch (lang) {
    case "en":
      return `Latest dealer record ${date} - ${name} (the car was at the dealer; no service recorded).`;
    case "ru":
      return `Последняя запись дилера ${date} - ${name} (автомобиль был у дилера; ТО не зафиксировано).`;
    case "de":
      return `Letzter Händlereintrag ${date} - ${name} (Fahrzeug war beim Händler; keine Wartung erfasst).`;
    default:
      return `Pēdējais dīlera ieraksts ${date} - ${name} (auto bija pie dīlera, apkope ierakstā nav redzama).`;
  }
}

// ---------------------------------------------------------------------------------------------
// 3. Skaidrojums klientam pie skopa ieraksta
// ---------------------------------------------------------------------------------------------

type Note = Record<ServiceTermLang, string>;

const NOTE_SERVICE_A: Note = {
  lv: "kārtējā apkope: motoreļļa un filtrs, pārbaudes",
  en: "routine service: engine oil and filter, inspections",
  ru: "плановое ТО: моторное масло и фильтр, проверки",
  de: "Routinewartung: Motoröl und Filter, Prüfungen",
};
const NOTE_SERVICE_B: Note = {
  lv: "paplašinātā apkope: motoreļļa, filtri, bremžu šķidrums, pārbaudes",
  en: "extended service: engine oil, filters, brake fluid, inspections",
  ru: "расширенное ТО: моторное масло, фильтры, тормозная жидкость, проверки",
  de: "erweiterte Wartung: Motoröl, Filter, Bremsflüssigkeit, Prüfungen",
};
const NOTE_OIL_INSPECTION: Note = {
  lv: "apkope ar motoreļļas un filtra maiņu",
  en: "service with engine oil and filter change",
  ru: "ТО с заменой моторного масла и фильтра",
  de: "Wartung mit Motoröl- und Filterwechsel",
};
const NOTE_OIL_INSPECTION_FLEX: Note = {
  lv: "apkope ar motoreļļas un filtra maiņu; laiku auto aprēķina pēc braukšanas",
  en: "service with engine oil and filter change; the car calculates the timing from driving",
  ru: "ТО с заменой моторного масла и фильтра; срок автомобиль рассчитывает по стилю езды",
  de: "Wartung mit Motoröl- und Filterwechsel; den Zeitpunkt berechnet das Fahrzeug nach Fahrweise",
};
const NOTE_MINOR: Note = NOTE_SERVICE_A;
const NOTE_MAJOR_TOYOTA: Note = {
  lv: "plašāka apkope: motoreļļa un filtrs, papildu filtri un pārbaudes",
  en: "major service: engine oil and filter, additional filters and inspections",
  ru: "большое ТО: моторное масло и фильтр, дополнительные фильтры и проверки",
  de: "große Wartung: Motoröl und Filter, weitere Filter und Prüfungen",
};
const NOTE_VEHICLE_CHECK: Note = {
  lv: "plānotā tehniskā pārbaude",
  en: "scheduled vehicle check",
  ru: "плановая техническая проверка",
  de: "planmäßige Fahrzeugprüfung",
};
const NOTE_MICROFILTER: Note = {
  lv: "salona filtra maiņa",
  en: "cabin filter replacement",
  ru: "замена салонного фильтра",
  de: "Innenraumfilterwechsel",
};
const NOTE_BRAKE_FLUID: Note = {
  lv: "bremžu šķidruma maiņa",
  en: "brake fluid replacement",
  ru: "замена тормозной жидкости",
  de: "Bremsflüssigkeitswechsel",
};
const NOTE_DELIVERY: Note = {
  lv: "pirmspārdošanas sagatavošana; nav regulārā apkope",
  en: "pre-delivery preparation; not a regular service",
  ru: "предпродажная подготовка; не плановое ТО",
  de: "Auslieferungsvorbereitung; keine reguläre Wartung",
};
const NOTE_SOFTWARE: Note = {
  lv: "programmatūras atjauninājums pēc ražotāja biļetena; nav apkope",
  en: "software update per manufacturer bulletin; not a service",
  ru: "обновление ПО по бюллетеню производителя; не ТО",
  de: "Software-Update nach Herstellerbulletin; keine Wartung",
};
const NOTE_STATUTORY: Note = {
  lv: "likumā noteiktā tehniskā apskate",
  en: "statutory roadworthiness inspection",
  ru: "обязательный техосмотр",
  de: "gesetzliche Hauptuntersuchung",
};

/** Mercedes A/B pēc rindas (pēc fold). Cirilica «А/В» arī. */
const LINE_SERVICE_A_RE =
  /^(?:(?:service|wartung|apkope|maintenance|сервис|то|обслуживание)\s*:?\s*[aа]|[aа][\s-](?:service|wartung|apkope|сервис)|[aа]\s+apkop\p{L}*)(?:\s*(?:\+|plus))?$/u;
const LINE_SERVICE_B_RE =
  /^(?:(?:service|wartung|apkope|maintenance|сервис|то|обслуживание)\s*:?\s*[bв]|[bв][\s-](?:service|wartung|apkope|сервис)|[bв]\s+apkop\p{L}*)(?:\s*(?:\+|plus))?$/u;
const LINE_OIL_INSPECTION_RE =
  /^(?:inspection\s+with\s+oil\s+change|inspektion\s+mit\s+olwechsel|(?:flexible\s+)?oil\s+change\s+service|olwechsel-?service|(?:elastig\p{L}*\s+)?(?:motor)?ellas\s+mainas\s+serviss|(?:apkope|parbaude|inspekcij\p{L}*(?:\s+apkope)?|apkope\s+\(inspekcija\))\s+ar\s+(?:elastig\p{L}*\s+)?(?:motor)?ellas\s+mainu|ellas\s+maina\s+un\s+inspekcija|то\s+с\s+заменой\s+(?:моторного\s+)?масла)(?:\s*\((?:flexible|elastig\p{L}*|mainig\p{L}*)(?:\s+interval\p{L}*)?\))?$/u;
const FLEX_MARK_RE = /flexib|elastig|mainig/u;
const LINE_MINOR_RE =
  /^(?:maz\p{L}*\s+(?:visp\p{L}*\s+)?apkop\p{L}*|transportlidzek\p{L}*\s+visparej\p{L}*\s+maz\p{L}*\s+apkop\p{L}*|minor\s+(?:service|maintenance)|small\s+service|kleine\s+(?:inspektion|wartung)|мал\p{L}*\s+(?:то|техобслуживан\p{L}*)|entire\s+vehicle\s*[–-]\s*general\s*\(minor\s+maintenance\))$/u;
const LINE_MAJOR_RE =
  /^(?:liel\p{L}*\s+apkop\p{L}*|major\s+(?:service|maintenance)|big\s+service|grosse\s+(?:inspektion|wartung)|больш\p{L}*\s+(?:то|техобслуживан\p{L}*))$/u;
const LINE_VEHICLE_CHECK_RE =
  /^(?:vehicle\s+check|(?:transportlidzek\p{L}*|automasin\p{L}*|automobil\p{L}*)\s+parbaude|fahrzeug-?check|проверка\s+автомобиля)$/u;
const LINE_MICROFILTER_RE =
  /^(?:salona\s+)?mikrofiltr\p{L}*(?:\s+mai\p{L}*)?(?:\s*\(.*\))?$|^microfilter(?:\s*\(.*\))?$|^mikrofilter(?:\s*\(.*\))?$/u;
const LINE_BRAKE_FLUID_SERVICE_RE = /^(?:brake\s+fluid\s+service|bremzu\s+skidruma\s+serviss|bremsflussigkeit-?service)$/u;
const LINE_STATUTORY_RE = /^statutory\s+vehicle\s+inspection$/u;

export type ServiceTermNoteContext = {
  make?: ServiceTermMake | null;
  /** Elektroauto (BEV): skaidrojumos nekādas motoreļļas (Nils 03.12). */
  bev?: boolean;
};

/**
 * Īss skaidrojums klientam pie skopas darbu rindas (tikai ticamība A/B). Nezināmam terminam - null.
 * Bez avotu nosaukumiem, bez «pirkt / nepirkt».
 */
export function serviceTermNote(
  rawLine: string,
  lang: ServiceTermLang = "lv",
  ctx: ServiceTermNoteContext = {},
): string | null {
  const line = foldOilWorkText(normalizeInfoLine(rawLine ?? "")).replace(/\s*\(\d{6,}\)$/, "");
  if (!line) return null;
  const make = ctx.make ?? null;
  const pick = (n: Note) => n[lang] ?? n.lv;
  // Elektroauto: apkopes skaidrojumi ar motoreļļu nav patiesi - tos nerāda.
  if (!ctx.bev) {
    if (LINE_SERVICE_A_RE.test(line)) return pick(NOTE_SERVICE_A);
    if (LINE_SERVICE_B_RE.test(line)) return pick(NOTE_SERVICE_B);
    if (LINE_OIL_INSPECTION_RE.test(line)) return pick(FLEX_MARK_RE.test(line) ? NOTE_OIL_INSPECTION_FLEX : NOTE_OIL_INSPECTION);
    if ((make === "toyota" || make === "porsche") && LINE_MINOR_RE.test(line)) return pick(NOTE_MINOR);
    if (make === "toyota" && LINE_MAJOR_RE.test(line)) return pick(NOTE_MAJOR_TOYOTA);
  }
  if (make === "bmw" && LINE_VEHICLE_CHECK_RE.test(line)) return pick(NOTE_VEHICLE_CHECK);
  if (LINE_MICROFILTER_RE.test(line)) return pick(NOTE_MICROFILTER);
  if (LINE_BRAKE_FLUID_SERVICE_RE.test(line)) return pick(NOTE_BRAKE_FLUID);
  if (LINE_STATUTORY_RE.test(line)) return pick(NOTE_STATUTORY);
  const raw = normalizeInfoLine(rawLine);
  if (isDeliveryInspectionLine(raw)) return pick(NOTE_DELIVERY);
  if (make === "volvo" && SOFTWARE_LINE_RE.test(raw)) return pick(NOTE_SOFTWARE);
  return null;
}

export type ServiceTermNoteSegment = {
  /** Rindas daļa (bez atdalītāja). */
  text: string;
  /** Atdalītājs pēc daļas («, », «; », « / ») vai tukšs. */
  sep: string;
  note: string | null;
};

/** Rindu dala augšējā līmenī pa «,» «;» « / » (ne iekavās: «Mikrofiltrs (ja nepieciešams, papildu darbi)»). */
function splitTopLevelSegments(line: string): { text: string; sep: string }[] {
  const out: { text: string; sep: string }[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === "(" || ch === "[") depth++;
    else if ((ch === ")" || ch === "]") && depth > 0) depth--;
    if (depth === 0) {
      const slash = line.slice(i).match(/^\s+\/\s+/);
      if (ch === "," || ch === ";" || slash) {
        const sepMatch = slash ? slash[0] : line.slice(i).match(/^[,;]\s*/)![0];
        out.push({ text: cur, sep: sepMatch });
        cur = "";
        i += sepMatch.length - 1;
        continue;
      }
    }
    cur += ch;
  }
  out.push({ text: cur, sep: "" });
  return out;
}

/**
 * Skaidrojums pie konkrētā termina arī saliktā rindā («Mazā apkope, palīgsistēmas … (HHC) pārbaude»):
 * vispirms visa rinda; ja tā nav termins - katra «,» / «;» / « / » daļa atsevišķi. Teksts nemainās,
 * piebilde nāk tieši aiz termina (koordinators 03.12).
 */
export function serviceTermNoteSegments(
  rawLine: string,
  lang: ServiceTermLang = "lv",
  ctx: ServiceTermNoteContext = {},
): ServiceTermNoteSegment[] {
  const line = rawLine ?? "";
  const whole = serviceTermNote(line, lang, ctx);
  if (whole) return [{ text: line, sep: "", note: whole }];
  const parts = splitTopLevelSegments(line);
  if (parts.length < 2) return [{ text: line, sep: "", note: null }];
  // Programmatūras biļetens («QB R29904») daļā nav «nav apkope» - tā rinda parasti ir reāls remonts pēc biļetena.
  return parts.map((p) => ({
    ...p,
    note: p.text.trim() && !SOFTWARE_LINE_RE.test(normalizeInfoLine(p.text)) ? serviceTermNote(p.text, lang, ctx) : null,
  }));
}

// ---------------------------------------------------------------------------------------------
// 4. Neskaidrie ieraksti un AI konteksts
// ---------------------------------------------------------------------------------------------

/**
 * «Apkope» / «Service» / «Regulārā apkope» bez darbu saraksta: dīlera vizīte, bet saturs nav zināms -
 * eļļas maiņa ir «nezināma», nevis «nav».
 */
export function isUnspecifiedServiceWorks(works: string): boolean {
  const raw = (works ?? "").trim();
  if (!raw || isDealerInfoOnlyWorks(raw) || isEngineOilChangeWork(raw)) return false;
  const lines = splitWorkLines(raw)
    .map(normalizeInfoLine)
    .filter((l) => !KEY_READ_LINE_RE.test(l));
  if (lines.length === 0) return false;
  return lines.every((l) => isGenericDealerRecordWork(l));
}

/** AI kontekstam: ieraksta nozīme latviski (vai null, ja nav ko piebilst). */
export function serviceTermMeaningForAiLv(works: string, ctx: ServiceTermNoteContext = {}): string | null {
  const info = dealerInfoOnlyKind(works);
  if (info === "delivery_inspection") return "pirmspārdošanas sagatavošana - informatīvs ieraksts, NAV servisa vizīte un NAV apkope";
  if (info === "workshop_remark") return "dīlera piezīme - informatīvs ieraksts, NAV servisa vizīte un NAV darbs";
  if (info === "key_read") return "atslēgas datu nolasīšana - informatīvs ieraksts, NAV serviss un NAV remonts";
  if (info === "software_update") return "programmatūras atjauninājums pēc ražotāja biļetena - informatīvs ieraksts, NAV apkope";
  if (OIL_BEV_SCHEDULE_NOTE_RE.test(works ?? "")) return "elektroauto plānotā apkope - motoreļļas nav";
  if (hasOilScheduleNote(works ?? "")) {
    return "ražotāja plānotā apkope, kas pēc ražotāja programmas ietver motoreļļas un eļļas filtra maiņu";
  }
  if (isUnspecifiedServiceWorks(works)) {
    if (ctx.bev) return "apkopes saturs nav norādīts (elektroauto - dzinēja eļļas nav, eļļu NEmin)";
    return "apkopes saturs nav norādīts, eļļas maiņa iespējama - NEapgalvo, ka eļļas maiņa nav veikta";
  }
  const notes = [...new Set(splitWorkLines(works).map((l) => serviceTermNote(l, "lv", ctx)).filter(Boolean))];
  return notes.length > 0 ? notes.join("; ") : null;
}
