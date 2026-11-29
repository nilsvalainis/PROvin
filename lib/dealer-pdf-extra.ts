/**
 * Dīlera PDF «+ Extra» (PDF virsraksts «Citi avoti»).
 * Nils 26.11: bezmaksas avotu sadaļas. Nils 29.11: izvēlnē VISI aizpildītie admin lauki, ko var drukāt PDF -
 * arī maksas avoti, sludinājuma analīze, eksperta teksti, kopējo tabulu komentāri un foto (klientiem bonusā).
 * Noklusējumā nekas nav ieslēgts; izvēle dzīvo tikai lapas stāvoklī (netiek saglabāta pasūtījumā).
 * Neizvēlēts = nedrukājas (kā līdz šim).
 */

import type { ClientReportLang } from "@/lib/client-report-i18n";
import type { SectionIconId } from "@/lib/section-icons";
import { DEALER_ONLY_PDF_VISIBILITY, type PdfVisibilitySettings } from "@/lib/pdf-visibility";

/** Avotu sadaļas (redzamības karogi) - secība kā izvēlnē un PDF. */
export const DEALER_EXTRA_SOURCE_KEYS = [
  "csdd",
  "autodna",
  "carvertical",
  "carfax",
  "ltab",
  "cc_vin",
  "tjekbil",
  "mnt_ee",
  "lkf_ee",
  "carinfo",
  "traficom_fi",
  "finnik",
  "asv",
  "citi_avoti",
] as const;
export type DealerExtraSourceKey = (typeof DEALER_EXTRA_SOURCE_KEYS)[number];

/** Avoti, kas PDF payload nāk kā `manualVendorBlocks` (virsraksts = `SOURCE_BLOCK_LABELS[key]`). */
export const DEALER_EXTRA_VENDOR_KEYS = ["autodna", "carvertical", "carfax", "tjekbil", "mnt_ee", "lkf_ee", "carinfo", "traficom_fi", "finnik"] as const;

/** CSDD papildu bloki (brīdinājumi, ierobežojumi, mērījumi, TA analīze) - CSDD sadaļā. */
export const DEALER_EXTRA_CSDD_BLOKI_KEY = "csddBloki" as const;

/** Kopējās tabulas (no izvēlētajiem avotiem + dīlera datiem) un to admin papildinājumi. */
export const DEALER_EXTRA_TABLE_KEYS = [
  "unifiedMileage",
  "mileageComment",
  "unifiedIncidents",
  "incidentsSummary",
  "incidentPhotos",
] as const;
export type DealerExtraTableKey = (typeof DEALER_EXTRA_TABLE_KEYS)[number];

/** Ieteikumi un analīze (eksperta teksti, sludinājums) - pēc avotiem, kā AUDITS PDF. */
export const DEALER_EXTRA_ANALYSIS_KEYS = [
  "sludinajums",
  "irissTechnicalRisks",
  "irissInspection",
  "irissSummary",
] as const;
export type DealerExtraAnalysisKey = (typeof DEALER_EXTRA_ANALYSIS_KEYS)[number];

export type DealerExtraKey =
  | DealerExtraSourceKey
  | DealerExtraTableKey
  | DealerExtraAnalysisKey
  | typeof DEALER_EXTRA_CSDD_BLOKI_KEY;

/** PDF secība: tabulas -> avoti -> ieteikumi un analīze. */
export const DEALER_EXTRA_KEYS: readonly DealerExtraKey[] = [
  ...DEALER_EXTRA_TABLE_KEYS,
  "csdd",
  DEALER_EXTRA_CSDD_BLOKI_KEY,
  ...DEALER_EXTRA_SOURCE_KEYS.filter((k) => k !== "csdd"),
  ...DEALER_EXTRA_ANALYSIS_KEYS,
];

/** Maksas avoti - dīlera PDF tikai, ja admins tos skaidri izvēlas «+ Extra» (Nils 29.11). */
export const DEALER_EXTRA_PAID_KEYS = ["autodna", "carvertical", "carfax"] as const;

export type DealerExtraGroup = "sources" | "analysis" | "tables";

export const DEALER_EXTRA_GROUP_LABELS: Record<DealerExtraGroup, string> = {
  sources: "Avoti",
  analysis: "Ieteikumi un analīze",
  tables: "Tabulas",
};

/** Izvēlnes grupu secība. */
export const DEALER_EXTRA_GROUP_ORDER: readonly DealerExtraGroup[] = ["sources", "analysis", "tables"];

export function dealerExtraGroupOf(key: DealerExtraKey): DealerExtraGroup {
  if ((DEALER_EXTRA_TABLE_KEYS as readonly string[]).includes(key)) return "tables";
  if ((DEALER_EXTRA_ANALYSIS_KEYS as readonly string[]).includes(key)) return "analysis";
  return "sources";
}

/** Izvēlnes secība: Avoti -> Ieteikumi un analīze -> Tabulas (katrā grupā - PDF secība). */
export const DEALER_EXTRA_MENU_KEYS: readonly DealerExtraKey[] = DEALER_EXTRA_GROUP_ORDER.flatMap((g) =>
  DEALER_EXTRA_KEYS.filter((k) => dealerExtraGroupOf(k) === g),
);

const KEY_SET = new Set<string>(DEALER_EXTRA_KEYS);

export function isDealerExtraKey(v: unknown): v is DealerExtraKey {
  return typeof v === "string" && KEY_SET.has(v);
}

/** Tīra izvēle: tikai zināmās atslēgas, bez dublikātiem, kanoniskā secībā. */
export function normalizeDealerExtra(raw: unknown): DealerExtraKey[] {
  if (!Array.isArray(raw)) return [];
  const picked = new Set(raw.filter(isDealerExtraKey));
  return DEALER_EXTRA_KEYS.filter((k) => picked.has(k));
}

export function dealerExtraSourceKeys(extra: readonly DealerExtraKey[]): DealerExtraSourceKey[] {
  const s = new Set<string>(extra);
  return DEALER_EXTRA_SOURCE_KEYS.filter((k) => s.has(k));
}

const SOURCES_OFF: Record<DealerExtraSourceKey, false> = {
  csdd: false,
  autodna: false,
  carvertical: false,
  carfax: false,
  ltab: false,
  cc_vin: false,
  tjekbil: false,
  mnt_ee: false,
  lkf_ee: false,
  carinfo: false,
  traficom_fi: false,
  finnik: false,
  asv: false,
  citi_avoti: false,
};

/**
 * Dīlera PDF redzamība + izvēlētās sadaļas (kopējām tabulām - dīleris arī iekšā).
 * Viss, kas nav izvēlēts (arī maksas avoti, sludinājums, eksperta teksti, admin komentāri), ir izslēgts.
 * CSDD papildu bloki ieslēdz arī CSDD sadaļu; tabulu komentārs / foto ieslēdz arī savu tabulu.
 */
export function dealerExtraCombinedVisibility(
  base: PdfVisibilitySettings,
  extra: readonly DealerExtraKey[],
): PdfVisibilitySettings {
  const has = (k: DealerExtraKey) => extra.includes(k);
  const on: Partial<Record<DealerExtraSourceKey, true>> = {};
  for (const k of dealerExtraSourceKeys(extra)) on[k] = true;
  const bloki = has(DEALER_EXTRA_CSDD_BLOKI_KEY);
  if (bloki) on.csdd = true;
  const iriss = has("irissTechnicalRisks") || has("irissInspection") || has("irissSummary");
  return {
    ...base,
    ...SOURCES_OFF,
    ...on,
    csddMileageTable: on.csdd === true,
    unifiedMileage: has("unifiedMileage") || has("mileageComment"),
    unifiedIncidents: has("unifiedIncidents") || has("incidentsSummary") || has("incidentPhotos"),
    sludinajums: has("sludinajums"),
    iriss,
    irissTechnicalRisks: has("irissTechnicalRisks"),
    irissInspection: has("irissInspection"),
    irissSummary: has("irissSummary"),
    mileageComment: has("mileageComment"),
    incidentsSummary: has("incidentsSummary"),
    incidentPhotos: has("incidentPhotos"),
    alerts: false,
    csddPdfWarnings: bloki,
    csddPdfRestrictions: bloki,
    csddPdfMeasurements: bloki,
    csddPdfTaAnalysis: bloki,
  };
}

/** Tikai izvēlētās avotu sadaļas (bez dīlera bloka) - EXTRA daļas avotu kartītēm. */
export function dealerExtraSourcesOnlyVisibility(extra: readonly DealerExtraKey[]): PdfVisibilitySettings {
  const v = dealerExtraCombinedVisibility(DEALER_ONLY_PDF_VISIBILITY, extra);
  return { ...v, auto_records: false, oneauto: false, autoRecordsOilInterval: false, autoRecordsEquipment: false };
}

type L4 = Record<ClientReportLang, string>;

export const DEALER_EXTRA_SECTION_TITLE: L4 = {
  lv: "Citi avoti",
  en: "Other sources",
  ru: "Другие источники",
  de: "Weitere Quellen",
};

/**
 * PDF sadaļu virsraksti EXTRA daļā - datu veids, bez avotu logo un piegādātāju nosaukumiem.
 * (Kopējo tabulu virsraksti paliek esošie - tie jau ir vispārīgi.)
 */
export const DEALER_EXTRA_PDF_TITLES: Record<DealerExtraSourceKey, L4> = {
  csdd: { lv: "CSDD", en: "CSDD", ru: "CSDD", de: "CSDD" },
  autodna: {
    lv: "Eiropas vēstures datubāze",
    en: "European history database",
    ru: "Европейская база истории",
    de: "Europäische Historien-Datenbank",
  },
  carvertical: {
    lv: "Starptautiskā vēstures datubāze",
    en: "International history database",
    ru: "Международная база истории",
    de: "Internationale Historien-Datenbank",
  },
  carfax: {
    lv: "Ziemeļamerikas vēstures datubāze",
    en: "North American history database",
    ru: "База истории Северной Америки",
    de: "Nordamerikanische Historien-Datenbank",
  },
  ltab: {
    lv: "Apdrošināšanas gadījumi (LV)",
    en: "Insurance claims (LV)",
    ru: "Страховые случаи (LV)",
    de: "Versicherungsfälle (LV)",
  },
  cc_vin: {
    lv: "Izsoļu portālu arhīvs",
    en: "Auction archive",
    ru: "Архив аукционов",
    de: "Auktionsarchiv",
  },
  tjekbil: { lv: "Dānijas reģistrs", en: "Danish registry", ru: "Реестр Дании", de: "Dänisches Register" },
  mnt_ee: { lv: "Igaunijas reģistrs", en: "Estonian registry", ru: "Реестр Эстонии", de: "Estnisches Register" },
  lkf_ee: {
    lv: "Igaunijas apdrošināšanas dati",
    en: "Estonian insurance data",
    ru: "Страховые данные Эстонии",
    de: "Estnische Versicherungsdaten",
  },
  carinfo: { lv: "Zviedrijas reģistrs", en: "Swedish registry", ru: "Реестр Швеции", de: "Schwedisches Register" },
  traficom_fi: { lv: "Somijas reģistrs", en: "Finnish registry", ru: "Реестр Финляндии", de: "Finnisches Register" },
  finnik: {
    lv: "Nīderlandes reģistrs",
    en: "Dutch registry",
    ru: "Реестр Нидерландов",
    de: "Niederländisches Register",
  },
  asv: { lv: "ASV vēsture", en: "US history", ru: "История США", de: "US-Historie" },
  citi_avoti: { lv: "Citi dati", en: "Other data", ru: "Другие данные", de: "Weitere Daten" },
};

/** «Ieteikumi un analīze» virsraksti (tie paši kā AUDITS PDF, visās valodās). */
export const DEALER_EXTRA_ANALYSIS_PDF_TITLES: Record<DealerExtraAnalysisKey, L4> = {
  sludinajums: {
    lv: "Sludinājuma analīze",
    en: "Listing analysis",
    ru: "Анализ объявления",
    de: "Inseratsanalyse",
  },
  irissTechnicalRisks: {
    lv: "Tehniskie riski",
    en: "Technical risks",
    ru: "Технические риски",
    de: "Technische Risiken",
  },
  irissInspection: {
    lv: "Ieteikumi klātienes apskatei",
    en: "Recommendations for on-site inspection",
    ru: "Рекомендации для осмотра на месте",
    de: "Empfehlungen für die Besichtigung vor Ort",
  },
  irissSummary: { lv: "Kopsavilkums", en: "Summary", ru: "Резюме", de: "Zusammenfassung" },
};

export const DEALER_EXTRA_ANALYSIS_PDF_ICONS: Record<DealerExtraAnalysisKey, SectionIconId> = {
  sludinajums: "fileSearch",
  irissTechnicalRisks: "wrench",
  irissInspection: "car",
  irissSummary: "fileSearch",
};

/** Vispārīga ikona katram datu veidam (nekad zīmola logo). */
export const DEALER_EXTRA_PDF_ICONS: Record<DealerExtraSourceKey, SectionIconId> = {
  csdd: "scrollText",
  autodna: "database",
  carvertical: "database",
  carfax: "flag",
  ltab: "shield",
  cc_vin: "globe",
  tjekbil: "database",
  mnt_ee: "database",
  lkf_ee: "shield",
  carinfo: "database",
  traficom_fi: "database",
  finnik: "database",
  asv: "flag",
  citi_avoti: "layers",
};

/** Admin izvēlnes nosaukumi (latviski). */
export const DEALER_EXTRA_ADMIN_LABELS: Record<DealerExtraKey, string> = {
  unifiedMileage: "Nobraukuma vēsture",
  mileageComment: "Nobraukuma komentārs",
  unifiedIncidents: "Negadījumu vēsture",
  incidentsSummary: "Negadījumu kopsavilkums",
  incidentPhotos: "Negadījumu foto",
  csdd: "CSDD",
  csddBloki: "CSDD brīdinājumi, ierobežojumi, mērījumi, TA",
  autodna: "AutoDNA",
  carvertical: "CarVertical",
  carfax: "CARFAX",
  ltab: "LTAB",
  cc_vin: "Izsoļu arhīvs",
  tjekbil: "Dānija",
  mnt_ee: "Igaunija - mnt.ee",
  lkf_ee: "Igaunija - lkf.ee",
  carinfo: "Zviedrija",
  traficom_fi: "Somija",
  finnik: "Nīderlande",
  asv: "ASV vēsture",
  citi_avoti: "Citi avoti",
  sludinajums: "Sludinājuma analīze",
  irissTechnicalRisks: "Tehniskie riski",
  irissInspection: "Ieteikumi klātienes apskatei",
  irissSummary: "Kopsavilkums",
};

export type DealerExtraAvailability = {
  key: DealerExtraKey;
  label: string;
  count: number;
  /** Izvēlnes grupa (Avoti / Ieteikumi un analīze / Tabulas). */
  group?: DealerExtraGroup;
};

/** «1 ieraksts» / «12 ieraksti». */
export function formatDealerExtraCount(n: number): string {
  if (n <= 0) return "";
  const one = n % 10 === 1 && n % 100 !== 11;
  return `${n} ${one ? "ieraksts" : "ieraksti"}`;
}
