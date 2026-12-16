/**
 * Dīlera PDF «Signāli ārpus dīlera datiem» (Nils 27.11): teksti, valodas, stāvokļa loģika un audita saite.
 * Bez datumiem un km; bez avotu nosaukumiem, bez verdikta. Viens ieraksts uz signāla tipu.
 * Skaitļi: tikai aptuvenais bilžu skaits foto signālos (Nils 02.12, «~14 foto») un admina paša ievadītie.
 * Tīrs modulis (der klienta komponentei, PDF un testiem).
 */

import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  DEALER_SIGNAL_CUSTOM_KIND,
  DEALER_SIGNAL_CUSTOM_MAX,
  DEALER_SIGNAL_KINDS,
  DEALER_SIGNAL_TEXT_MAX,
  DEALER_SIGNAL_TITLE_MAX,
  DEALER_SIGNAL_TONES,
  dealerSignalItemKey,
  isDealerSignalPhotoKind,
  normalizeDealerSignalPhotoCount,
  type DealerSignalItem,
  type DealerSignalPhotoKind,
  type DealerSignalItemKind,
  type DealerSignalKind,
  type DealerSignalsState,
  type DealerSignalStatusVariant,
  type DealerSignalTone,
} from "@/lib/dealer-signals-persist";

export {
  DEALER_SIGNAL_CUSTOM_KIND,
  DEALER_SIGNAL_PHOTO_KINDS,
  isDealerSignalPhotoKind,
  type DealerSignalPhotoKind,
  DEALER_SIGNAL_KINDS,
  dealerSignalItemKey,
  type DealerSignalItemKind,
  DEALER_SIGNAL_STATUS_VARIANTS,
  DEALER_SIGNAL_TONES,
  type DealerSignalStatusVariant,
  type DealerSignalTone,
  type DealerSignalItem,
  type DealerSignalKind,
  type DealerSignalsState,
} from "@/lib/dealer-signals-persist";

type L4 = Record<ClientReportLang, string>;

export const DEALER_SIGNALS_SECTION_TITLE: L4 = {
  lv: "Signāli ārpus dīlera datiem",
  en: "Signals beyond dealer data",
  ru: "Сигналы вне данных дилера",
  de: "Signale außerhalb der Händlerdaten",
};

export const DEALER_SIGNAL_TITLES: Record<DealerSignalKind, L4> = {
  mileage_mismatch: {
    lv: "Nobraukuma nesakritība",
    en: "Mileage mismatch",
    ru: "Несоответствие пробега",
    de: "Abweichung beim Kilometerstand",
  },
  special_status: {
    lv: "Īpaša statusa ieraksts",
    en: "Special status record",
    ru: "Запись об особом статусе",
    de: "Eintrag zu einem Sonderstatus",
  },
  incidents: {
    lv: "Bojājumu ieraksti",
    en: "Damage records",
    ru: "Записи о повреждениях",
    de: "Schadenseinträge",
  },
  us_history: {
    lv: "ASV vēsture",
    en: "US history",
    ru: "История в США",
    de: "US-Historie",
  },
  auction_photos: {
    lv: "Izsoļu fotogrāfijas",
    en: "Auction photos",
    ru: "Фотографии с аукционов",
    de: "Auktionsfotos",
  },
  archive_photos: {
    lv: "Arhīva fotogrāfijas",
    en: "Archive photos",
    ru: "Архивные фотографии",
    de: "Archivfotos",
  },
  foreign_registry: {
    lv: "Citas valsts reģistra dati",
    en: "Foreign registry data",
    ru: "Данные реестра другой страны",
    de: "Registerdaten aus einem anderen Land",
  },
  extra_history: {
    lv: "Papildu vēstures ieraksti",
    en: "Additional history records",
    ru: "Дополнительные записи истории",
    de: "Zusätzliche Historieneinträge",
  },
};

export const DEALER_SIGNAL_DEFAULT_TEXTS: Record<DealerSignalKind, L4> = {
  mileage_mismatch: {
    lv: "Iespējama odometra korekcija",
    en: "Possible odometer correction",
    ru: "Возможна корректировка одометра",
    de: "Mögliche Korrektur des Kilometerzählers",
  },
  special_status: {
    lv: "Vēsturē ir īpaša statusa ieraksts (veids nav norādīts)",
    en: "The history includes a special status record (type not specified)",
    ru: "В истории есть запись об особом статусе (тип не указан)",
    de: "Die Historie enthält einen Eintrag zu einem Sonderstatus (Art nicht angegeben)",
  },
  incidents: {
    lv: "Par šo auto pieejami negadījumu vai bojājumu ieraksti",
    en: "Accident or damage records are available for this car",
    ru: "По этому автомобилю доступны записи о происшествиях или повреждениях",
    de: "Für dieses Fahrzeug liegen Unfall- oder Schadenseinträge vor",
  },
  us_history: {
    lv: "Auto vēsturē ir ieraksti no ASV",
    en: "The car's history includes records from the USA",
    ru: "В истории автомобиля есть записи из США",
    de: "Die Fahrzeughistorie enthält Einträge aus den USA",
  },
  auction_photos: {
    lv: "Pieejamas izsoļu fotogrāfijas",
    en: "Auction photos are available",
    ru: "Доступны фотографии с аукционов",
    de: "Auktionsfotos sind verfügbar",
  },
  archive_photos: {
    lv: "Pieejamas vēsturiskas fotogrāfijas (piem. bojājumi, izsoles, sludinājumi)",
    en: "Historical photos are available (e.g. damage, auctions, listings)",
    ru: "Доступны исторические фотографии (например, повреждения, аукционы, объявления)",
    de: "Historische Fotos sind verfügbar (z. B. Schäden, Auktionen, Inserate)",
  },
  foreign_registry: {
    lv: "Pieejami citas valsts reģistra dati",
    en: "Registry data from another country is available",
    ru: "Доступны данные реестра другой страны",
    de: "Registerdaten aus einem anderen Land sind verfügbar",
  },
  extra_history: {
    lv: "Citos avotos pieejami papildu vēstures ieraksti",
    en: "Additional history records are available from other sources",
    ru: "В других источниках доступны дополнительные записи истории",
    de: "In anderen Quellen sind zusätzliche Historieneinträge verfügbar",
  },
};

/**
 * Īpašā statusa veidi (Nils 29.11): «īpašs statuss var būt totāla bojāeja, līzings, taksometrs utt., tie nav vienādi smagi».
 * Nosaukums, teksts un noklusētā krāsa pēc avota datos nosauktā veida; nezināms - `special_status` noklusējums (oranžs).
 */
export const DEALER_SIGNAL_STATUS_TITLES: Record<DealerSignalStatusVariant, L4> = {
  total_loss: {
    lv: "Totālās bojāejas ieraksts",
    en: "Total loss record",
    ru: "Запись о полной гибели",
    de: "Eintrag zu einem Totalschaden",
  },
  rebuilt: {
    lv: "Atjaunots pēc bojāejas",
    en: "Rebuilt after total loss",
    ru: "Восстановлен после полной гибели",
    de: "Nach Totalschaden wiederaufgebaut",
  },
  flood: {
    lv: "Plūdu bojājuma ieraksts",
    en: "Flood damage record",
    ru: "Запись о повреждении от наводнения",
    de: "Eintrag zu einem Hochwasserschaden",
  },
  theft: {
    lv: "Zādzības ieraksts",
    en: "Theft record",
    ru: "Запись об угоне",
    de: "Eintrag zu einem Diebstahl",
  },
  commercial: {
    lv: "Komerciālas izmantošanas ieraksts",
    en: "Commercial use record",
    ru: "Запись о коммерческом использовании",
    de: "Eintrag zu gewerblicher Nutzung",
  },
  other: DEALER_SIGNAL_TITLES.special_status,
  unknown: DEALER_SIGNAL_TITLES.special_status,
  leasing: {
    lv: "Līzinga ieraksts",
    en: "Leasing record",
    ru: "Запись о лизинге",
    de: "Leasing-Eintrag",
  },
  lien: {
    lv: "Ķīlas ieraksts",
    en: "Lien record",
    ru: "Запись о залоге",
    de: "Eintrag zu einem Pfandrecht",
  },
};

export const DEALER_SIGNAL_STATUS_TEXTS: Record<DealerSignalStatusVariant, L4> = {
  total_loss: {
    lv: "Vēsturē ir ieraksts par totālo bojāeju",
    en: "The history includes a total loss record",
    ru: "В истории есть запись о полной гибели",
    de: "Die Historie enthält einen Eintrag zu einem Totalschaden",
  },
  rebuilt: {
    lv: "Vēsturē ir ieraksts, ka auto atjaunots pēc bojāejas",
    en: "The history shows the car was rebuilt after a total loss",
    ru: "В истории есть запись о восстановлении автомобиля после полной гибели",
    de: "Laut Historie wurde das Fahrzeug nach einem Totalschaden wiederaufgebaut",
  },
  flood: {
    lv: "Vēsturē ir ieraksts par plūdu vai ūdens bojājumu",
    en: "The history includes a flood or water damage record",
    ru: "В истории есть запись о повреждении от наводнения или воды",
    de: "Die Historie enthält einen Eintrag zu einem Hochwasser- oder Wasserschaden",
  },
  theft: {
    lv: "Vēsturē ir ieraksts par zādzību",
    en: "The history includes a theft record",
    ru: "В истории есть запись об угоне",
    de: "Die Historie enthält einen Eintrag zu einem Diebstahl",
  },
  commercial: {
    lv: "Vēsturē ir komerciālas izmantošanas ieraksts (piem. taksometrs, noma)",
    en: "The history includes a commercial use record (e.g. taxi, rental)",
    ru: "В истории есть запись о коммерческом использовании (например, такси, прокат)",
    de: "Die Historie enthält einen Eintrag zu gewerblicher Nutzung (z. B. Taxi, Vermietung)",
  },
  other: {
    lv: "Vēsturē ir īpaša statusa ieraksts",
    en: "The history includes a special status record",
    ru: "В истории есть запись об особом статусе",
    de: "Die Historie enthält einen Eintrag zu einem Sonderstatus",
  },
  unknown: DEALER_SIGNAL_DEFAULT_TEXTS.special_status,
  leasing: {
    lv: "Vēsturē ir līzinga ieraksts",
    en: "The history includes a leasing record",
    ru: "В истории есть запись о лизинге",
    de: "Die Historie enthält einen Leasing-Eintrag",
  },
  lien: {
    lv: "Vēsturē ir ķīlas vai apgrūtinājuma ieraksts",
    en: "The history includes a lien or encumbrance record",
    ru: "В истории есть запись о залоге или обременении",
    de: "Die Historie enthält einen Eintrag zu einem Pfandrecht oder einer Belastung",
  },
};

/** Noklusētā krāsa pēc statusa veida: bojāeja / plūdi / atjaunots / zādzība - sarkans; līzings / ķīla - zils; pārējie - oranžs. */
export const DEALER_SIGNAL_STATUS_TONES: Record<DealerSignalStatusVariant, DealerSignalTone> = {
  total_loss: "red",
  rebuilt: "red",
  flood: "red",
  theft: "red",
  commercial: "orange",
  other: "orange",
  unknown: "orange",
  leasing: "blue",
  lien: "blue",
};

/** Agrākais (līdz 29.11) vispārīgais LV teksts - saglabātajos ierakstos nav admina labojums. */
const LEGACY_SPECIAL_STATUS_TEXT_LV = "Vēsturē ir ieraksts par totālo bojāeju vai īpašu statusu";

type VariantItem = Pick<DealerSignalItem, "kind"> & { variant?: DealerSignalStatusVariant; photos?: number };

/** Aptuvenais bilžu skaits klienta valodā (Nils 02.12): «~14 foto». */
export const DEALER_SIGNAL_PHOTO_COUNT_LABEL: Record<ClientReportLang, (n: number) => string> = {
  lv: (n) => `~${n} foto`,
  en: (n) => `~${n} ${n === 1 ? "photo" : "photos"}`,
  ru: (n) => `~${n} фото`,
  de: (n) => `~${n} ${n === 1 ? "Foto" : "Fotos"}`,
};

/** Foto signālu standarta teksts ar bilžu skaitu (bez avotu nosaukumiem). */
const DEALER_SIGNAL_PHOTO_TEXTS: Record<DealerSignalPhotoKind, Record<ClientReportLang, (count: string) => string>> = {
  auction_photos: {
    lv: (c) => `Pieejamas izsoļu fotogrāfijas: ${c}`,
    en: (c) => `Auction photos are available: ${c}`,
    ru: (c) => `Доступны фотографии с аукционов: ${c}`,
    de: (c) => `Auktionsfotos sind verfügbar: ${c}`,
  },
  archive_photos: {
    lv: (c) => `Pieejamas vēsturiskas fotogrāfijas: ${c} (piem. bojājumi, izsoles, sludinājumi)`,
    en: (c) => `Historical photos are available: ${c} (e.g. damage, auctions, listings)`,
    ru: (c) => `Доступны исторические фотографии: ${c} (например, повреждения, аукционы, объявления)`,
    de: (c) => `Historische Fotos sind verfügbar: ${c} (z. B. Schäden, Auktionen, Inserate)`,
  },
};

/** Foto signāla teksts ar skaitu vai `null` (nav foto tips / skaits nav zināms). */
function photoCountText(item: VariantItem, lang: ClientReportLang): string | null {
  if (!isDealerSignalPhotoKind(item.kind)) return null;
  const n = normalizeDealerSignalPhotoCount(item.photos);
  return n ? DEALER_SIGNAL_PHOTO_TEXTS[item.kind][lang](DEALER_SIGNAL_PHOTO_COUNT_LABEL[lang](n)) : null;
}

function itemVariant(item: VariantItem): DealerSignalStatusVariant | null {
  return item.kind === "special_status" && item.variant ? item.variant : null;
}

/**
 * Brīvā ieraksta nosaukums, ja admina nosaukumam vēl nav tulkojuma (Nils 01.12): nekad latviski svešvalodas PDF.
 */
export const DEALER_SIGNAL_CUSTOM_FALLBACK_TITLE: L4 = {
  lv: "Cits ieraksts",
  en: "Other record",
  ru: "Другая запись",
  de: "Weiterer Eintrag",
};

/** Standarta nosaukums klienta valodā (īpašajam statusam - pēc veida; brīvajam - vispārīgs). */
export function dealerSignalDefaultTitle(item: VariantItem, lang: ClientReportLang): string {
  if (item.kind === DEALER_SIGNAL_CUSTOM_KIND) return DEALER_SIGNAL_CUSTOM_FALLBACK_TITLE[lang];
  const v = itemVariant(item);
  return v ? DEALER_SIGNAL_STATUS_TITLES[v][lang] : DEALER_SIGNAL_TITLES[item.kind][lang];
}

/** Standarta secinājums klienta valodā (īpašajam statusam - pēc veida). Brīvajam ierakstam standarta nav. */
export function dealerSignalDefaultText(item: VariantItem, lang: ClientReportLang): string {
  if (item.kind === DEALER_SIGNAL_CUSTOM_KIND) return "";
  const photos = photoCountText(item, lang);
  if (photos) return photos;
  const v = itemVariant(item);
  return v ? DEALER_SIGNAL_STATUS_TEXTS[v][lang] : DEALER_SIGNAL_DEFAULT_TEXTS[item.kind][lang];
}

/**
 * Visi LV standarta teksti šim tipam (arī citu veidu un agrākais) - tie nav admina labojums.
 * Foto signālam arī teksts ar pašreizējo bilžu skaitu (`photos`); cits skaits ir admina labojums.
 */
export function isDealerSignalStandardText(kind: DealerSignalItemKind, text: string, photos?: number): boolean {
  if (kind === DEALER_SIGNAL_CUSTOM_KIND) return false;
  if (text === DEALER_SIGNAL_DEFAULT_TEXTS[kind].lv) return true;
  if (photos != null && text === photoCountText({ kind, photos }, "lv")) return true;
  if (kind !== "special_status") return false;
  return text === LEGACY_SPECIAL_STATUS_TEXT_LV || Object.values(DEALER_SIGNAL_STATUS_TEXTS).some((t) => t.lv === text);
}

/** Visi LV standarta nosaukumi šim tipam (arī īpašā statusa veidi) - tie nav admina labojums. */
export function isDealerSignalStandardTitle(kind: DealerSignalItemKind, title: string): boolean {
  if (kind === DEALER_SIGNAL_CUSTOM_KIND) return false;
  if (title === DEALER_SIGNAL_TITLES[kind].lv) return true;
  return kind === "special_status" && Object.values(DEALER_SIGNAL_STATUS_TITLES).some((t) => t.lv === title);
}

/** 1. lapas žetonu rinda (Nils 28.11, makets B): norāde uz pilno sadaļu. */
export const DEALER_SIGNALS_HERO_MORE: L4 = {
  lv: "Sīkāk sadaļā «Signāli ārpus dīlera datiem»",
  en: "Details in the section “Signals beyond dealer data”",
  ru: "Подробнее в разделе «Сигналы вне данных дилера»",
  de: "Details im Abschnitt „Signale außerhalb der Händlerdaten“",
};

/** Sarkanā rinda pēc noklusējuma (Nils 29.11): nobraukuma nesakritība, negadījumi / bojājumi. Īpašais statuss - pēc veida. */
export const DEALER_SIGNAL_ALERT_KINDS: ReadonlySet<DealerSignalKind> = new Set<DealerSignalKind>(["mileage_mismatch", "incidents"]);

export function isDealerSignalAlert(kind: DealerSignalKind): boolean {
  return DEALER_SIGNAL_ALERT_KINDS.has(kind);
}

/** Zaļā rinda pēc noklusējuma (Nils 29.11): izsoļu un arhīva fotogrāfijas, papildu vēstures ieraksti. */
export const DEALER_SIGNAL_GREEN_KINDS: ReadonlySet<DealerSignalKind> = new Set<DealerSignalKind>([
  "archive_photos",
  "auction_photos",
  "extra_history",
]);

/** Noklusējuma krāsas pēc tipa (Nils 29.11, makets v3). */
const DEFAULT_TONE_BY_KIND: Record<DealerSignalKind, DealerSignalTone> = {
  mileage_mismatch: "red",
  special_status: DEALER_SIGNAL_STATUS_TONES.unknown,
  incidents: "red",
  us_history: "orange",
  auction_photos: "green",
  archive_photos: "green",
  foreign_registry: "blue",
  extra_history: "green",
};

/** Noklusētā krāsa pēc tipa (un īpašajam statusam - pēc veida). Vecie ieraksti bez `tone` arī. */
export function dealerSignalDefaultTone(kind: DealerSignalItemKind, variant?: DealerSignalStatusVariant | null): DealerSignalTone {
  if (kind === DEALER_SIGNAL_CUSTOM_KIND) return "neutral";
  if (kind === "special_status" && variant) return DEALER_SIGNAL_STATUS_TONES[variant];
  return DEFAULT_TONE_BY_KIND[kind];
}

/** Krāsa: admina izvēlētā vai noklusējums pēc tipa / veida. */
export function dealerSignalTone(item: Pick<DealerSignalItem, "kind" | "tone" | "variant">): DealerSignalTone {
  return item.tone && (DEALER_SIGNAL_TONES as readonly string[]).includes(item.tone)
    ? item.tone
    : dealerSignalDefaultTone(item.kind, itemVariant(item));
}

/** Admina krāsu izvēles nosaukumi (LV). */
export const DEALER_SIGNAL_TONE_LABEL_LV: Record<DealerSignalTone, string> = {
  red: "Sarkans",
  orange: "Oranžs",
  blue: "Zils",
  green: "Zaļš",
  neutral: "Parasts",
};

/** Maina krāsu; noklusējuma krāsa -> lauks noņemts (vecie ieraksti paliek tīri). */
export function setDealerSignalTone(state: DealerSignalsState, key: string, tone: DealerSignalTone): DealerSignalsState {
  let changed = false;
  const items = state.items.map((it) => {
    if (dealerSignalItemKey(it) !== key || dealerSignalTone(it) === tone) return it;
    changed = true;
    const next: DealerSignalItem = { ...it };
    if (tone === dealerSignalDefaultTone(it.kind, itemVariant(it))) delete next.tone;
    else next.tone = tone;
    return next;
  });
  return changed ? { ...state, items } : state;
}

/** Admin rindas īsais tips (latviski). */
export const DEALER_SIGNAL_ADMIN_KIND_LV: Record<DealerSignalItemKind, string> = {
  custom: "Brīvs",
  mileage_mismatch: "Nobraukums",
  special_status: "Statuss",
  incidents: "Bojājumi",
  us_history: "ASV",
  auction_photos: "Foto",
  archive_photos: "Arhīva foto",
  foreign_registry: "Reģistrs",
  extra_history: "Vēsture",
};

/** Klusā audita saite. */
export const DEALER_SIGNALS_AUDIT_LINK_LABEL: L4 = {
  lv: "Pasūtīt PROVIN AUDITU",
  en: "Order PROVIN AUDITS",
  ru: "Заказать PROVIN AUDITS",
  de: "PROVIN AUDITS bestellen",
};

/**
 * Nils 28.11 (makets B): PDF signālu sadaļas apakšā maza pelēka info rinda; saite tikai uz vārda `link`.
 * Bez cenas. E-pastus/WhatsApp neietekmē.
 */
export const DEALER_SIGNALS_AUDIT_INFO: Record<ClientReportLang, { lead: string; link: string }> = {
  lv: { lead: "Detalizētu pārbaudi piedāvā PROVIN AUDITS - ", link: "pasūtīt" },
  en: { lead: "A detailed check is available with PROVIN AUDITS - ", link: "order" },
  ru: { lead: "Детальную проверку предлагает PROVIN AUDITS - ", link: "заказать" },
  de: { lead: "Eine detaillierte Prüfung bietet PROVIN AUDITS - ", link: "bestellen" },
};

/** Viena nemainīga e-pasta rinda (tikai, ja sadaļa ieslēgta). */
export const DEALER_SIGNALS_EMAIL_LINE: L4 = {
  lv: "Atskaitē ir sadaļa ar papildu signāliem - ieteicams iepazīties.",
  en: "The report includes a section with additional signals - we recommend reviewing it.",
  ru: "В отчёте есть раздел с дополнительными сигналами - рекомендуем ознакомиться.",
  de: "Der Bericht enthält einen Abschnitt mit zusätzlichen Signalen - wir empfehlen, ihn zu lesen.",
};

const DIGIT_RE = /\d/;

/**
 * Avotu nosaukumi (Nila likums: klientam tikai datu tipi, ne avoti). Labotā tekstā vai tulkojumā -> standarta teksts.
 */
const SOURCE_NAME_RE =
  /autodna|carfax|car\s*vertical|e\.?csdd|csdd|thecarapi|the\s*car\s*api|ltab|copart|iaai|bid\.?cars|checkcar|tjekbil|mnt\.ee|lkf\.ee|car\.?info|oneauto|one\s*auto|joj|carstat|speckr|outvin|traficom|nummerplade|car-?pass|auchistory|autobid|openlane|adesa|auto1|mobile\.de|ecarstrade|stat\.vin|kfzgutachten/i;

/**
 * Admina teksts derīgs bez avotu nosaukumiem (Nila likums: klientam tikai datu tipi, ne avoti).
 * 02.12 Nils: admina ievadītie skaitļi (piem. «~14 foto») jārāda - cipari vairs netiek aizliegti.
 * Automātiskie standarta teksti joprojām ir bez skaitļiem (`dealerSignalTextHasDigits` testos).
 */
export function isDealerSignalTextAllowed(text: string): boolean {
  return !SOURCE_NAME_RE.test(text);
}

export function dealerSignalTextHasDigits(text: string): boolean {
  return DIGIT_RE.test(text);
}

export function tidyDealerSignalText(text: string): string {
  return text
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DEALER_SIGNAL_TEXT_MAX);
}

const tidyText = tidyDealerSignalText;

/** Admina labotais teksts (derīgs, atšķiras no LV standarta) vai `null`. */
export function dealerSignalCustomText(item: Pick<DealerSignalItem, "kind" | "text" | "photos">): string | null {
  const custom = tidyText(item.text ?? "");
  if (!custom || !isDealerSignalTextAllowed(custom)) return null;
  if (isDealerSignalStandardText(item.kind, custom, item.photos)) return null;
  return custom;
}

export function tidyDealerSignalTitle(title: string): string {
  return tidyDealerSignalText(title).slice(0, DEALER_SIGNAL_TITLE_MAX);
}

/** Admina labotais nosaukums (derīgs, atšķiras no LV standarta) vai `null` (Nils 01.12). */
export function dealerSignalCustomTitle(item: Pick<DealerSignalItem, "kind" | "title">): string | null {
  const t = tidyDealerSignalTitle(item.title ?? "");
  if (!t || !isDealerSignalTextAllowed(t)) return null;
  if (isDealerSignalStandardTitle(item.kind, t)) return null;
  return t;
}

/** Tulkojamās vietas atslēga: teksts - ieraksta atslēga; nosaukums - `<atslēga>.title`. */
export function dealerSignalTitleSlot(key: string): string {
  return `${key}.title`;
}

/** Tulkojumu karte: vieta (`dealerSignalItemKey` vai `.title`) -> teksts. */
export type DealerSignalTrMap = Partial<Record<string, string>>;

type TrItem = Pick<DealerSignalItem, "kind" | "id" | "text" | "tr" | "title" | "trTitle" | "photos">;

function storedTr(custom: string | null, tr: DealerSignalItem["tr"], lang: ClientReportLang): string | null {
  if (lang === "lv" || !custom) return null;
  const e = tr?.[lang];
  if (!e || e.src !== custom) return null;
  const text = tidyText(e.text);
  return text && isDealerSignalTextAllowed(text) ? text : null;
}

/** Saglabātais tulkojums (tas, ko admins redzēja priekšskatā), ja tas atbilst pašreizējam tekstam. */
export function dealerSignalStoredTranslation(
  item: Pick<DealerSignalItem, "kind" | "text" | "tr" | "photos">,
  lang: ClientReportLang,
): string | null {
  return storedTr(dealerSignalCustomText(item), item.tr, lang);
}

/** Saglabātais nosaukuma tulkojums, ja tas atbilst pašreizējam nosaukumam. */
export function dealerSignalStoredTitleTranslation(
  item: Pick<DealerSignalItem, "kind" | "title" | "trTitle">,
  lang: ClientReportLang,
): string | null {
  const t = storedTr(dealerSignalCustomTitle(item), item.trTitle, lang);
  return t ? t.slice(0, DEALER_SIGNAL_TITLE_MAX) : null;
}

function freshTr(custom: string, translated: string | null | undefined): string | null {
  const fresh = tidyText(translated ?? "");
  return fresh && fresh !== custom && isDealerSignalTextAllowed(fresh) ? fresh : null;
}

/**
 * PDF secinājums (Nils 27.11): LV - admina labotais teksts (bez cipariem un avotiem);
 * EN/RU/DE - tā AI tulkojums (saglabātais no priekšskata vai `translated` no PDF tulkošanas).
 * Nav tulkojuma / tulkojumā cipari vai avots -> standarta teksts klienta valodā (nekad latviski).
 */
export function dealerSignalText(
  item: Pick<DealerSignalItem, "kind" | "text" | "tr" | "variant" | "photos">,
  lang: ClientReportLang,
  translated?: string | null,
): string {
  const custom = dealerSignalCustomText(item);
  if (!custom) return dealerSignalDefaultText(item, lang);
  if (lang === "lv") return custom;
  return storedTr(custom, item.tr, lang) ?? freshTr(custom, translated) ?? dealerSignalDefaultText(item, lang);
}

/**
 * Signāla nosaukums klienta valodā (Nils 01.12: labojams arī nosaukums). LV - admina nosaukums;
 * EN/RU/DE - tā tulkojums; nav - standarta nosaukums (īpašajam statusam - pēc veida, brīvajam - vispārīgs).
 */
export function dealerSignalTitle(
  item: VariantItem & Pick<DealerSignalItem, "title" | "trTitle">,
  lang: ClientReportLang,
  translated?: string | null,
): string {
  const custom = dealerSignalCustomTitle(item);
  if (!custom) return dealerSignalDefaultTitle(item, lang);
  if (lang === "lv") return custom;
  const tr = storedTr(custom, item.trTitle, lang) ?? freshTr(custom, translated);
  return tr ? tr.slice(0, DEALER_SIGNAL_TITLE_MAX) : dealerSignalDefaultTitle(item, lang);
}

/** Tulkojamie teksti: ķeksētie signāli ar admina labotu tekstu / nosaukumu (vieta -> LV teksts). */
export function dealerSignalsTextsToTranslate(state: DealerSignalsState | null | undefined): DealerSignalTrMap {
  const out: DealerSignalTrMap = {};
  if (!state || state.enabled !== true) return out;
  for (const it of state.items) {
    if (!it.checked) continue;
    const key = dealerSignalItemKey(it);
    const custom = dealerSignalCustomText(it);
    if (custom) out[key] = custom;
    const title = dealerSignalCustomTitle(it);
    if (title) out[dealerSignalTitleSlot(key)] = title;
  }
  return out;
}

/** Tulkojums, kas vēl nav saglabāts šai valodai (priekšskatam jāpieprasa). */
export function dealerSignalsMissingTranslations(
  state: DealerSignalsState | null | undefined,
  lang: ClientReportLang,
): DealerSignalTrMap {
  if (lang === "lv" || !state) return {};
  const all = dealerSignalsTextsToTranslate(state);
  const out: DealerSignalTrMap = {};
  for (const it of state.items) {
    const key = dealerSignalItemKey(it);
    const src = all[key];
    if (src && !dealerSignalStoredTranslation(it, lang)) out[key] = src;
    const tSlot = dealerSignalTitleSlot(key);
    const tSrc = all[tSlot];
    if (tSrc && !dealerSignalStoredTitleTranslation(it, lang)) out[tSlot] = tSrc;
  }
  return out;
}

/** Saglabā tulkojumus stāvoklī (tikai tām vietām, kuru teksts joprojām ir tas pats `src`). */
export function withDealerSignalTranslations(
  state: DealerSignalsState,
  lang: ClientReportLang,
  translated: Partial<Record<string, { src: string; text: string }>>,
): DealerSignalsState {
  if (lang === "lv") return state;
  let changed = false;
  const apply = (
    cur: DealerSignalItem["tr"],
    custom: string | null,
    t: { src: string; text: string } | undefined,
  ): DealerSignalItem["tr"] | null => {
    if (!t || !custom || t.src !== custom) return null;
    const text = tidyText(t.text);
    if (!text) return null;
    if (cur?.[lang]?.src === custom && cur?.[lang]?.text === text) return null;
    return { ...(cur ?? {}), [lang]: { src: custom, text } };
  };
  const items = state.items.map((it) => {
    const key = dealerSignalItemKey(it);
    const tr = apply(it.tr, dealerSignalCustomText(it), translated[key]);
    const trTitle = apply(it.trTitle, dealerSignalCustomTitle(it), translated[dealerSignalTitleSlot(key)]);
    if (!tr && !trTitle) return it;
    changed = true;
    return { ...it, ...(tr ? { tr } : {}), ...(trTitle ? { trTitle } : {}) };
  });
  return changed ? { ...state, items } : state;
}

/**
 * Admina labojums vienam ierakstam (Nils 01.12): ķeksis, teksts, nosaukums. Standarta teksts / nosaukums -> lauks
 * noņemts (vecie ieraksti paliek tīri); labojot - vecais tulkojums atmests (jauno pieprasa priekšskats).
 */
export function patchDealerSignalItem(
  state: DealerSignalsState,
  key: string,
  patch: { checked?: boolean; text?: string; title?: string },
): DealerSignalsState {
  let changed = false;
  const items = state.items.map((it) => {
    if (dealerSignalItemKey(it) !== key) return it;
    changed = true;
    const next: DealerSignalItem = { ...it };
    if (patch.checked !== undefined) next.checked = patch.checked;
    if (patch.text !== undefined) {
      const t = patch.text.slice(0, DEALER_SIGNAL_TEXT_MAX);
      if (!t.trim() || isDealerSignalStandardText(it.kind, t.trim(), it.photos)) delete next.text;
      else next.text = t;
      delete next.tr;
    }
    if (patch.title !== undefined) {
      const t = patch.title.slice(0, DEALER_SIGNAL_TITLE_MAX);
      if (!t.trim() || isDealerSignalStandardTitle(it.kind, t.trim())) delete next.title;
      else next.title = t;
      delete next.trTitle;
    }
    return next;
  });
  return changed ? { ...state, items } : state;
}

/** Tukšs stāvoklis (izslēgts, bez signāliem) - bāze manuālai pievienošanai. Noklusējums PDF - `dealerSignalsEffective`. */
export function emptyDealerSignalsState(): DealerSignalsState {
  return { enabled: false, items: [] };
}

/**
 * Izsoļu foto un arhīva foto klientam ir viena doma: ja abi sarakstā un tieši viens ir manuāls,
 * automātiski atrasto nepievieno (admina rinda to jau saka). Abi manuāli - paliek abi (admina izvēle).
 */
function withoutPhotoDuplicate(items: DealerSignalItem[]): DealerSignalItem[] {
  const a = items.find((i) => i.kind === "auction_photos");
  const b = items.find((i) => i.kind === "archive_photos");
  if (!a || !b || Boolean(a.manual) === Boolean(b.manual)) return items;
  const drop = a.manual ? b : a;
  return items.filter((i) => i !== drop);
}

/**
 * Noteikšanas rezultāts: tipu saraksts (vecie izsaucēji) vai tipi + īpašā statusa veids (`detectDealerSignalsFull`).
 */
export type DealerSignalsDetectedFull = {
  kinds: readonly DealerSignalKind[];
  statusVariant?: DealerSignalStatusVariant;
  /** Aptuvenais bilžu skaits foto signāliem (Nils 02.12). */
  photos?: Partial<Record<DealerSignalPhotoKind, number>>;
};
export type DealerSignalsDetected = readonly DealerSignalKind[] | DealerSignalsDetectedFull;

function detectedParts(detected: DealerSignalsDetected): DealerSignalsDetectedFull {
  return Array.isArray(detected) ? { kinds: detected as readonly DealerSignalKind[] } : (detected as DealerSignalsDetectedFull);
}

/** Datu bilžu skaits šim ierakstam (ja zināms un atšķiras no saglabātā). */
function freshPhotoCount(item: DealerSignalItem, photos: DealerSignalsDetectedFull["photos"]): number | null {
  if (!photos || !isDealerSignalPhotoKind(item.kind)) return null;
  const n = normalizeDealerSignalPhotoCount(photos[item.kind]);
  return n && n !== item.photos ? n : null;
}

/**
 * Īpašā statusa veids seko datiem (tas ir fakts, ne admina labojums): ja dati veidu nosauc - tas; citādi paliek saglabātais.
 * Admina krāsa un teksts paliek.
 */
function withStatusVariant(
  item: DealerSignalItem,
  variant: DealerSignalStatusVariant | undefined,
  photos?: DealerSignalsDetectedFull["photos"],
): DealerSignalItem {
  // Bilžu skaits arī seko datiem (Nils 02.12); admina labotais teksts paliek.
  const n = freshPhotoCount(item, photos);
  const withPhotos = n ? { ...item, photos: n } : item;
  if (withPhotos.kind !== "special_status" || !variant || withPhotos.variant === variant) return withPhotos;
  return { ...withPhotos, variant };
}

/**
 * «Pārģenerēt no datiem»: atrastie tipi (ķeksēti), esošie ķekši un labotie teksti paliek tiem tipiem,
 * kas joprojām ir datos. Slēdzis «Ir PDF» netiek mainīts (noklusējuma ieslēgšana - `dealerSignalsEffective`).
 */
export function regenerateDealerSignals(
  current: DealerSignalsState | null | undefined,
  detected: DealerSignalsDetected,
  opts: { keepEdits?: boolean } = {},
): DealerSignalsState {
  const keep = opts.keepEdits !== false;
  const { kinds, statusVariant, photos } = detectedParts(detected);
  const prev = new Map((current?.items ?? []).map((i) => [i.kind, i]));
  // Brīvie ieraksti (Nils 01.12) - admina pašu ieraksti, paliek vienmēr.
  const custom = (current?.items ?? []).filter((i) => i.kind === DEALER_SIGNAL_CUSTOM_KIND);
  const found = new Set(kinds);
  const items: DealerSignalItem[] = [];
  for (const kind of DEALER_SIGNAL_KINDS) {
    const p = prev.get(kind);
    // Manuāli pievienotie paliek ar admina ķeksi un tekstu arī pēc «Pārģenerēt no datiem».
    if (p?.manual) {
      items.push(withStatusVariant({ ...p, kind }, found.has(kind) ? statusVariant : undefined, photos));
      continue;
    }
    if (!found.has(kind)) continue;
    const kept = keep ? p : undefined;
    // Admina izvēlētā krāsa paliek arī atiestatot (Nils 27.11).
    const base: DealerSignalItem = kept ? { ...kept, kind } : { kind, checked: true, ...(p?.tone ? { tone: p.tone } : {}) };
    items.push(withStatusVariant(base, statusVariant, photos));
  }
  return { enabled: current?.enabled === true, items: [...withoutPhotoDuplicate(items), ...custom] };
}

/**
 * «Pārģenerēt no datiem» poga (Nils 04.12, A5: «nestrādā»). Agrāk poga paturēja izslēgto «Nav PDF» slēdzi un
 * neko neparādīja - ja atrastie tipi sakrita ar redzamajiem, admins neredzēja nekādu izmaiņu. Tagad: atrastie tipi
 * ar standarta tekstiem un ķekšiem, slēdzis ieslēgts, ja ir ko rādīt (admins tieši lūdza signālus no datiem),
 * manuālie / brīvie paliek. Atgriež arī īsu paziņojumu, kas mainījās.
 */
export function regenerateDealerSignalsFromData(
  current: DealerSignalsState | null | undefined,
  detected: DealerSignalsDetected,
): { state: DealerSignalsState; notice: string } {
  const next = regenerateDealerSignals(current, detected, { keepEdits: false });
  const state = next.items.length > 0 ? { ...next, enabled: true } : next;
  const before = new Set((current?.items ?? []).filter((i) => i.kind !== DEALER_SIGNAL_CUSTOM_KIND).map((i) => i.kind));
  const after = new Set(state.items.filter((i) => i.kind !== DEALER_SIGNAL_CUSTOM_KIND).map((i) => i.kind));
  const added = [...after].filter((k) => !before.has(k)).length;
  const removed = [...before].filter((k) => !after.has(k)).length;
  const n = dealerSignalsActiveCount(state);
  const parts = [n > 0 ? `Pārģenerēts no datiem: ${n} ${n === 1 ? "signāls" : "signāli"} PDF` : "Pārģenerēts: datos signālu nav"];
  if (added > 0) parts.push(`+${added} jauns`);
  if (removed > 0) parts.push(`${removed} vairs nav datos`);
  if (added === 0 && removed === 0 && n > 0) parts.push("teksti atjaunoti");
  return { state, notice: parts.join(" · ") };
}

/**
 * Nils 29.11: signāli PDF pēc noklusējuma ieslēgti un atpazīti automātiski - redaktors nav jāatver.
 * - Nav saglabāta stāvokļa (admins nav labojis): slēdzis ieslēgts, visi atrastie tipi ķeksēti; sekoja datiem
 *   (jauns VIN SCAN / maksas priekšskats -> jauni signāli, pazudušie pazūd).
 * - Ir saglabāts (admins labojis): viss paliek kā admins atstāja (slēdzis, ķekši, teksti, krāsas, manuālie);
 *   klāt nāk tikai tipi, kas datos parādījušies pēc pēdējā labojuma (`known`), ar ķeksi.
 * Īpašā statusa veids vienmēr seko datiem (ja dati to nosauc).
 * Tas pats stāvoklis visur: poga, redaktors, PDF (desktop/mobilais/priekšskats), sūtīšana, tulkošana.
 */
export function dealerSignalsEffective(
  stored: DealerSignalsState | null | undefined,
  detected: DealerSignalsDetected,
): DealerSignalsState {
  if (!stored) return { ...regenerateDealerSignals(undefined, detected), enabled: true };
  const { kinds, statusVariant, photos } = detectedParts(detected);
  const known = new Set<DealerSignalItemKind>(stored.known ?? stored.items.map((i) => i.kind));
  const have = new Set(stored.items.map((i) => i.kind));
  const fresh = kinds.filter((k) => !known.has(k) && !have.has(k));
  const statusInData = kinds.includes("special_status") ? statusVariant : undefined;
  const statusItem = stored.items.find((i) => i.kind === "special_status");
  const variantChanged = Boolean(statusItem && statusInData && statusItem.variant !== statusInData);
  const photosChanged = stored.items.some((i) => freshPhotoCount(i, photos) != null);
  if (fresh.length === 0 && !variantChanged && !photosChanged) return stored;
  const byKind = new Map<DealerSignalItemKind, DealerSignalItem>(
    stored.items
      .filter((i) => i.kind !== DEALER_SIGNAL_CUSTOM_KIND)
      .map((i) => [i.kind, withStatusVariant(i, statusInData, photos)]),
  );
  for (const kind of fresh) byKind.set(kind, withStatusVariant({ kind, checked: true }, statusInData, photos));
  const custom = stored.items.filter((i) => i.kind === DEALER_SIGNAL_CUSTOM_KIND);
  const items = withoutPhotoDuplicate(DEALER_SIGNAL_KINDS.filter((k) => byKind.has(k)).map((k) => byKind.get(k)!));
  return { ...stored, items: [...items, ...custom] };
}

/** Saglabājot admina labojumu: atzīmē, kuri tipi jau bija datos (tie vairs automātiski neatgriežas). */
export function dealerSignalsWithKnown(
  next: DealerSignalsState,
  detected: DealerSignalsDetected,
): DealerSignalsState {
  const { kinds } = detectedParts(detected);
  const set = new Set<DealerSignalItemKind>([...(next.known ?? []), ...next.items.map((i) => i.kind), ...kinds]);
  return { ...next, known: DEALER_SIGNAL_KINDS.filter((k) => set.has(k)) };
}

/** Pogas «Signāli» skaitlis: cik signālu būs PDF (slēdzis ieslēgts + ķeksēti). */
export function dealerSignalsActiveCount(state: DealerSignalsState | null | undefined): number {
  return dealerSignalsPdfRows(state, "lv").length;
}

/** Tipi, ko var pievienot manuāli (vēl nav sarakstā - viens ieraksts uz tipu). */
export function dealerSignalsAddableKinds(state: DealerSignalsState | null | undefined): DealerSignalKind[] {
  const have = new Set((state?.items ?? []).map((i) => i.kind));
  return DEALER_SIGNAL_KINDS.filter((k) => !have.has(k));
}

/**
 * «+ Pievienot signālu» (Nils 27.11): standarta teksts, ķeksis ieslēgts, atzīme `manual`.
 * Ja tips jau ir (automātisks vai manuāls) - stāvoklis nemainās. Slēdzis «Ir PDF» netiek mainīts.
 */
export function addManualDealerSignal(state: DealerSignalsState | null | undefined, kind: DealerSignalKind): DealerSignalsState {
  const base = state ?? emptyDealerSignalsState();
  if (base.items.some((i) => i.kind === kind)) return base;
  const byKind = new Map(base.items.filter((i) => i.kind !== DEALER_SIGNAL_CUSTOM_KIND).map((i) => [i.kind, i]));
  byKind.set(kind, { kind, checked: true, manual: true });
  const custom = base.items.filter((i) => i.kind === DEALER_SIGNAL_CUSTOM_KIND);
  return { ...base, items: [...DEALER_SIGNAL_KINDS.filter((k) => byKind.has(k)).map((k) => byKind.get(k)!), ...custom] };
}

/** Vai var pievienot vēl vienu brīvo ierakstu. */
export function dealerSignalsCanAddCustom(state: DealerSignalsState | null | undefined): boolean {
  return (state?.items ?? []).filter((i) => i.kind === DEALER_SIGNAL_CUSTOM_KIND).length < DEALER_SIGNAL_CUSTOM_MAX;
}

/**
 * «+ Pievienot signālu» -> «Brīvs ieraksts» (Nils 01.12, B13): jebkurš ieraksts ar paša nosaukumu un tekstu,
 * ķeksis ieslēgts. `id` - ja nav dots, ģenerē unikālu. Atgriež arī jaunā ieraksta atslēgu.
 */
export function addCustomDealerSignal(
  state: DealerSignalsState | null | undefined,
  init: { title?: string; text?: string; id?: string } = {},
): { state: DealerSignalsState; key: string | null } {
  const base = state ?? emptyDealerSignalsState();
  if (!dealerSignalsCanAddCustom(base)) return { state: base, key: null };
  const used = new Set(base.items.filter((i) => i.kind === DEALER_SIGNAL_CUSTOM_KIND).map((i) => i.id));
  let id = (init.id ?? "").trim();
  if (!id || used.has(id)) {
    let n = used.size + 1;
    while (used.has(`c${n}`)) n += 1;
    id = `c${n}`;
  }
  const title = (init.title ?? "").slice(0, DEALER_SIGNAL_TITLE_MAX);
  const text = (init.text ?? "").slice(0, DEALER_SIGNAL_TEXT_MAX);
  const item: DealerSignalItem = {
    kind: DEALER_SIGNAL_CUSTOM_KIND,
    id,
    checked: true,
    manual: true,
    ...(title.trim() ? { title } : {}),
    ...(text.trim() ? { text } : {}),
  };
  return { state: { ...base, items: [...base.items, item] }, key: dealerSignalItemKey(item) };
}

/** Noņem signālu pēc atslēgas (manuāli pievienotie un brīvie ieraksti). Agrākie izsaucēji padod tipu - tas pats. */
export function removeDealerSignal(state: DealerSignalsState, key: string): DealerSignalsState {
  if (!state.items.some((i) => dealerSignalItemKey(i) === key)) return state;
  return { ...state, items: state.items.filter((i) => dealerSignalItemKey(i) !== key) };
}

export type DealerSignalPdfRow = {
  /** Ieraksta atslēga (tips vai `custom:<id>`). */
  key: string;
  kind: DealerSignalItemKind;
  title: string;
  text: string;
  /** `tone === "red"` (saderībai). */
  alert: boolean;
  tone: DealerSignalTone;
  /** Foto signāliem: aptuvenais bilžu skaits (ja zināms). */
  photos?: number;
};

/** PDF rindas: tikai ieslēgts + ķeksēts; viens uz tipu. Tukšs -> sadaļas nav. */
export function dealerSignalsPdfRows(
  state: DealerSignalsState | null | undefined,
  lang: ClientReportLang,
  translated?: DealerSignalTrMap | null,
): DealerSignalPdfRow[] {
  if (!state || state.enabled !== true) return [];
  const out: DealerSignalPdfRow[] = [];
  const row = (item: DealerSignalItem): DealerSignalPdfRow => {
    const key = dealerSignalItemKey(item);
    const tone = dealerSignalTone(item);
    return {
      key,
      kind: item.kind,
      title: dealerSignalTitle(item, lang, translated?.[dealerSignalTitleSlot(key)]),
      text: dealerSignalText(item, lang, translated?.[key]),
      alert: tone === "red",
      tone,
      ...(isDealerSignalPhotoKind(item.kind) && normalizeDealerSignalPhotoCount(item.photos)
        ? { photos: normalizeDealerSignalPhotoCount(item.photos) }
        : {}),
    };
  };
  for (const kind of DEALER_SIGNAL_KINDS) {
    const item = state.items.find((i) => i.kind === kind && i.checked);
    if (item) out.push(row(item));
  }
  // Brīvie ieraksti (Nils 01.12): ar derīgu admina nosaukumu vai tekstu (bez avotu nosaukumiem). Tikai teksts ->
  // vispārīgs nosaukums «Cits ieraksts» (Nils 02.12: pievienotais signāls nedrīkst klusi pazust).
  for (const item of state.items) {
    if (item.kind !== DEALER_SIGNAL_CUSTOM_KIND || !item.checked) continue;
    if (!dealerSignalCustomTitle(item) && !dealerSignalCustomText(item)) continue;
    out.push(row(item));
  }
  return out;
}

/** Vai sadaļa būs PDF (ieslēgta un ir vismaz viens ķeksēts signāls). */
export function dealerSignalsSectionOn(state: DealerSignalsState | null | undefined): boolean {
  return dealerSignalsPdfRows(state, "lv").length > 0;
}

/** Audita saite PDF beigās: BF laikā ar cenu «- 79,99 €», ārpus BF bez cenas. */
export type DealerSignalsAuditLink = {
  url: string;
  priceLabel?: string | null;
  /**
   * `true` - saite uz izveidoto dīlera -> AUDITS piedāvājumu (tikai sūtīšanas brīdī, Nils 27.11);
   * `false` - sūtot mēģināts, bet piedāvājumu nevar izveidot (piem. jau apmaksāts); nav - ģenerēts bez sūtīšanas.
   */
  offer?: boolean;
};

/** Sūtīšanas brīdī: PDF ar «Signāli» sadaļu, bet bez piedāvājuma saites -> jāizveido piedāvājums un PDF jāpārveido. */
export function dealerSignalsPdfNeedsOffer(link: DealerSignalsAuditLink | null | undefined): boolean {
  return Boolean(link && link.offer === undefined);
}

export function dealerSignalsAuditLinkLabel(lang: ClientReportLang, link: DealerSignalsAuditLink): string {
  const base = DEALER_SIGNALS_AUDIT_LINK_LABEL[lang];
  const price = (link.priceLabel ?? "").trim();
  return price ? `${base} - ${price}` : base;
}

/** Rezerves saite (ja upsell piedāvājumu nevar izveidot): AUDITS ar VIN, klienta valodā. */
export function dealerSignalsFallbackAuditUrl(vin: string | null | undefined, lang: ClientReportLang): string {
  const q = new URLSearchParams({ plan: "audits" });
  const v = (vin ?? "").trim().toUpperCase();
  if (v) q.set("vin", v);
  return `https://www.provin.lv/${lang}?${q.toString()}`;
}

/** E-pasta teksts: viena rinda pēc ievada rindkopas (pirms paraksta). Atkārtoti nepievieno. */
export function withDealerSignalsEmailLine(text: string, lang: ClientReportLang): string {
  const line = DEALER_SIGNALS_EMAIL_LINE[lang];
  if (!text.trim() || text.includes(line)) return text;
  const paras = text.split(/\n{2,}/);
  const at = paras.length >= 3 ? 2 : paras.length;
  paras.splice(at, 0, line);
  return paras.join("\n\n");
}

/**
 * Audita saite no esošā dīlera -> AUDITS piedāvājuma (`/api/admin/order-upsell`).
 * Cena tikai BF laikā un tikai BF piemaksai (79,99 €); citādi bez cenas.
 */
export function dealerSignalsAuditLinkFromOffer(
  offer: { url?: string | null; chargeCents?: number | null } | null | undefined,
  opts: { vin?: string | null; lang: ClientReportLang; nowMs: number; bfWindow: (nowMs: number) => boolean; bfChargeCents: number },
): DealerSignalsAuditLink {
  const url = (offer?.url ?? "").trim();
  if (!/^https:\/\//.test(url)) return { url: dealerSignalsFallbackAuditUrl(opts.vin, opts.lang) };
  const bf = offer?.chargeCents === opts.bfChargeCents && opts.bfWindow(opts.nowMs);
  return bf ? { url, priceLabel: formatEurCents(opts.bfChargeCents), offer: true } : { url, offer: true };
}

function formatEurCents(cents: number): string {
  return `${(cents / 100).toFixed(2).replace(".", ",")} €`;
}

/**
 * «Datu nav (atmaksa)» (Nils 28.11): dīlera dati nav pieejami, PDF netiek sūtīts - ieslēgtie un ķeksētie
 * signāli nonāk pašā ziņā (e-pasts / WhatsApp) klienta valodā. Tie paši teksti kā PDF sadaļā.
 */
export const DEALER_SIGNALS_NO_DATA_INTRO: L4 = {
  lv: "Lai gan dīlera dati nav pieejami, citos datos par šo auto redzami šādi signāli:",
  en: "Although dealer data is not available, other data for this car shows the following signals:",
  ru: "Хотя данные дилера недоступны, в других данных по этому автомобилю видны следующие сигналы:",
  de: "Obwohl keine Händlerdaten verfügbar sind, zeigen andere Daten zu diesem Fahrzeug folgende Signale:",
};

/** Signālu bloks ziņas tekstam (ievads + rinda katram signālam). Nav signālu -> tukšs. */
export function dealerSignalsMessageBlock(
  state: DealerSignalsState | null | undefined,
  lang: ClientReportLang,
  translated?: DealerSignalTrMap | null,
): string {
  const rows = dealerSignalsPdfRows(state, lang, translated);
  if (rows.length === 0) return "";
  return [DEALER_SIGNALS_NO_DATA_INTRO[lang], ...rows.map((r) => (r.text ? `- ${r.title}: ${r.text}` : `- ${r.title}`))].join("\n");
}

/**
 * Ievieto signālu bloku ziņā: pirms PROVIN AUDITA ieteikuma rindkopas (veidne labojama adminā),
 * citādi pirms pēdējām divām rindkopām (jautājums + paraksts). Atkārtoti nepievieno.
 */
export function withDealerSignalsMessageBlock(text: string, block: string): string {
  const b = block.trim();
  if (!b || !text.trim() || text.includes(b)) return text;
  const paras = text.split(/\n{2,}/);
  let at = paras.findIndex((p, i) => i > 0 && /PROVIN\s+AUDIT/i.test(p));
  if (at < 0) at = Math.max(paras.length >= 3 ? paras.length - 2 : paras.length, 0);
  paras.splice(at, 0, b);
  return paras.join("\n\n");
}
