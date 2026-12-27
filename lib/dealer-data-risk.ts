/**
 * Dīlera datu reputācijas brīdinājumi adminā (Nils 02.12, klienta sūdzība VF1KZ0Z0H55807710):
 *
 * 1. «Jauns iegādāts Latvijā» - CSDD 1. reģistrācija = 1. reģistrācija Latvijā (un nav iepriekšējās
 *    reģistrācijas valsts). Nils 02.12 (izpēte: 6 no 9 jaunu LV auto dati bija): tikai dzeltens
 *    informatīvs brīdinājums; noklusējumu nosaka ierakstu skaits.
 * 2. «Maz ierakstu» - ≤2 servisa ieraksti auto, kas vecāks par 3 gadiem, vai vidēji vairāk nekā 36 mēneši
 *    uz vienu ierakstu pret auto vecumu. Arī tad noklusējums «Datu nav (atmaksa)» (reputācija > 3 €).
 * 3. Pārklājuma žetons - no `forecastDealerCoverage` (izpēte 02.12): «Pārklājums: zems - Audi 2013-2016».
 * 4. Nils 02.12: marka bez dīlera datiem (Volvo) - sarkans; tikai kampaņu/garantijas ieraksti - sarkans
 *    + «Datu nav (atmaksa)»; žetonā «parasti tikai kampaņas» (Kia, Peugeot, Citroen, Jeep).
 *
 * Tīrs modulis (bez server-only) - lieto admin UI un testi. Admins noklusējumu var mainīt.
 */
import { withoutDealerInfoOnlyRows } from "@/lib/service-term-meanings";
import {
  dealerServiceWorksFromSources,
  originalDealerWorksForRow,
  type DealerFactsAutoRecords,
} from "@/lib/admin-ai-dealer-facts";
import { classifyDealerVisitKinds } from "@/lib/dealer-visit-kind";
import {
  dealerDataUnavailableForMake,
  dealerUnavailableAdminText,
  isDealerCampaignOftenMake,
  isDealerCampaignOnlyMake,
  type DealerDataUnavailableMake,
} from "@/lib/dealer-data-availability";
import { autoRecordsServiceWorkRowHasData } from "@/lib/auto-records-service-works";
import {
  DEALER_FORECAST_YEAR_GROUP_LABEL,
  type DealerForecast,
  type DealerForecastLevel,
} from "@/lib/dealer-coverage-forecast";

export type DealerRiskCsddLike = {
  firstRegistration?: string | null;
  firstRegistrationLatvia?: string | null;
  previousRegistrationCountry?: string | null;
  modelYear?: string | null;
  registry?: { data?: { year?: string | null; firstRegistrationIso?: string | null } | null } | null;
} | null | undefined;

/** Mēneša indekss (gads·12 + mēnesis-1) no «YYYY-MM-DD», «DD.MM.YYYY», «MM.YYYY», «MM/YYYY» vai «YYYY». */
export function dealerRiskMonthIndex(raw: string | null | undefined): number | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  let m = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?/.exec(s);
  if (m) return Number(m[1]) * 12 + Number(m[2]) - 1;
  m = /^\d{1,2}[./-](\d{1,2})[./-](\d{4})/.exec(s);
  if (m) return Number(m[2]) * 12 + Number(m[1]) - 1;
  m = /^(\d{1,2})[./](\d{4})$/.exec(s);
  if (m) return Number(m[2]) * 12 + Number(m[1]) - 1;
  m = /^(\d{4})$/.exec(s);
  if (m) return Number(m[1]) * 12;
  return null;
}

function yearOf(raw: string | null | undefined): number | null {
  const m = /\b(19[5-9]\d|20\d{2})\b/.exec((raw ?? "").trim());
  return m ? Number(m[1]) : null;
}

const LATVIA_RE = /^(latvija|latvia|lv|lva|латвия)$/i;

/**
 * Auto jauns iegādāts Latvijā: 1. reģistrācija Latvijā ir zināma, iepriekšējās reģistrācijas valsts nav
 * (vai tā ir Latvija), un 1. reģistrācija pasaulē ir tajā pašā mēnesī (±1). Ja pasaules 1. reģistrācijas nav
 * (CSDD izdrukā tā tiek notīrīta, ja sakrīt ar LV datumu), vajag izlaiduma gadu, kas nav vecāks par 1 gadu.
 */
export function isDealerNewInLatvia(csdd: DealerRiskCsddLike): boolean {
  if (!csdd) return false;
  const lv = dealerRiskMonthIndex(csdd.firstRegistrationLatvia);
  if (lv == null) return false;
  const prev = (csdd.previousRegistrationCountry ?? "").trim();
  if (prev && !LATVIA_RE.test(prev)) return false;
  const first =
    dealerRiskMonthIndex(csdd.firstRegistration) ?? dealerRiskMonthIndex(csdd.registry?.data?.firstRegistrationIso);
  if (first != null) return Math.abs(lv - first) <= 1;
  const modelYear = yearOf(csdd.modelYear) ?? yearOf(csdd.registry?.data?.year);
  if (modelYear == null) return false;
  const lvYear = Math.floor(lv / 12);
  return lvYear - modelYear >= 0 && lvYear - modelYear <= 1;
}

/** Auto vecums mēnešos (no 1. reģistrācijas pasaulē / LV / izlaiduma gada). */
export function dealerRiskCarAgeMonths(csdd: DealerRiskCsddLike, now = new Date()): number | null {
  if (!csdd) return null;
  const modelYear = yearOf(csdd.modelYear) ?? yearOf(csdd.registry?.data?.year);
  const start =
    dealerRiskMonthIndex(csdd.firstRegistration) ??
    dealerRiskMonthIndex(csdd.registry?.data?.firstRegistrationIso) ??
    (modelYear != null ? modelYear * 12 : null) ??
    dealerRiskMonthIndex(csdd.firstRegistrationLatvia);
  if (start == null) return null;
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const age = nowIdx - start;
  return age >= 0 ? age : null;
}

/** Mazāk par šo - «maz ierakstu» (ja auto vecāks par 3 gadiem). */
export const DEALER_FEW_RECORDS_MAX = 2;
/** Vidēji vairāk mēnešu uz vienu ierakstu pret auto vecumu - «reti ieraksti». */
export const DEALER_SPARSE_MONTHS_PER_RECORD = 36;

export type DealerRecordsRisk = {
  count: number;
  ageMonths: number | null;
  /** Pēdējā ieraksta mēneša indekss (null - datuma nav). */
  lastMonthIndex: number | null;
  /** ≤2 ieraksti (auto > 3 gadi vai vecums nezināms). */
  few: boolean;
  /** Vairāk nekā 36 mēn. uz ierakstu pret auto vecumu. */
  sparse: boolean;
};

export function dealerRecordsRisk(
  autoRecords: DealerFactsAutoRecords | null | undefined,
  csdd: DealerRiskCsddLike,
  now = new Date(),
): DealerRecordsRisk | null {
  if (!autoRecords) return null;
  const allRows = dealerServiceWorksFromSources({ autoRecords }).filter(autoRecordsServiceWorkRowHasData);
  // Informatīvie ieraksti nav servisa vizītes (03.12) - «maz ierakstu» vērtē bez tiem.
  const visits = withoutDealerInfoOnlyRows(allRows);
  const rows = visits.length > 0 ? visits : allRows;
  const count = rows.length;
  if (count === 0) return null;
  const ageMonths = dealerRiskCarAgeMonths(csdd, now);
  // Pēdējais dīlera kontakts - arī informatīvie ieraksti (atslēgas nolasīšana u.c.).
  const months = allRows.map((r) => dealerRiskMonthIndex(r.date)).filter((v): v is number => v != null);
  const lastMonthIndex = months.length ? Math.max(...months) : null;
  const few = count <= DEALER_FEW_RECORDS_MAX && (ageMonths == null || ageMonths >= 36);
  const sparse = ageMonths != null && ageMonths / count > DEALER_SPARSE_MONTHS_PER_RECORD;
  return { count, ageMonths, lastMonthIndex, few, sparse };
}

export type DealerRiskNoticeKind = "unavailable_make" | "campaign_only" | "few_records" | "new_in_latvia";

export type DealerRiskNotice = { kind: DealerRiskNoticeKind; tone: "red" | "amber"; text: string };

export type DealerDataRisk = {
  newInLatvia: boolean;
  records: DealerRecordsRisk | null;
  /** Ielasītie dīlera ieraksti ir tikai kampaņas/garantija/atsaukumi (nav apkopju/servisa darbu). */
  campaignOnly: boolean;
  /** Marka, kuras dīlera dati pašlaik nav pieejami (Volvo). */
  unavailableMake: DealerDataUnavailableMake | null;
  /** Sūtīšanas logā noklusējums «Datu nav (atmaksa)». */
  suggestNoData: boolean;
  /** Dīlera blokā nav pilnīgi nekā, ko sūtīt: «Dati gatavi» logā nepiedāvā (Nila lēmums 25.12). */
  noData?: boolean;
  /** Stiprākais tonis no `notices`. */
  tone: "red" | "amber" | null;
  /** Pirmā (svarīgākā) rinda adminam (latviski). */
  message: string | null;
  /** Visas rindas pēc svarīguma. */
  notices: DealerRiskNotice[];
};

function lvYearsWord(n: number): string {
  return n % 10 === 1 && n % 100 !== 11 ? "gadu" : "gadiem";
}

function lvRecordsWord(n: number): string {
  return n % 10 === 1 && n % 100 !== 11 ? "ieraksts" : "ieraksti";
}

/** Nils 02.12 (B): «jauns LV» vairs nav automātiski «Datu nav» - tikai informatīvs dzeltens brīdinājums. */
export const DEALER_NEW_IN_LATVIA_ADMIN_MESSAGE =
  "Auto jauns no Latvijas - vietējo dīleru ieraksti var nebūt pilnīgi.";

export const DEALER_CAMPAIGN_ONLY_ADMIN_MESSAGE =
  "Tikai kampaņu/garantijas ieraksti, servisa vēstures nav. Ieteicams «Datu nav (atmaksa)».";

/** Vizītes veidi, kas NAV servisa vēsture (kampaņa, garantija, atslēgas nolasījums). */
const NON_SERVICE_KINDS = new Set(["campaign", "warranty", "key_read", "info", "delivery"]);

/**
 * Ielasītie dīlera ieraksti ir TIKAI kampaņas/garantija/atsaukumi (Kia/Peugeot tipa OneAuto atbilde):
 * katra rinda pēc oriģinālā (OneAuto) teksta, ja tas ir, citādi pēc LV teksta. Rinda bez detaļām
 * («Servisa apmeklējums») skaitās kā servisa vizīte.
 */
export function dealerRecordsCampaignOnly(autoRecords: DealerFactsAutoRecords | null | undefined): boolean {
  if (!autoRecords) return false;
  const rows = dealerServiceWorksFromSources({ autoRecords }).filter(autoRecordsServiceWorkRowHasData);
  if (rows.length === 0) return false;
  const original = autoRecords.oneautoIngest?.serviceTimelineOriginal ?? null;
  let campaign = 0;
  for (const row of rows) {
    const text = originalDealerWorksForRow(row, original) || (row.works ?? "");
    if (!text.trim()) return false;
    const { primary, secondary } = classifyDealerVisitKinds(text);
    if (!NON_SERVICE_KINDS.has(primary) || (secondary && !NON_SERVICE_KINDS.has(secondary))) return false;
    if (primary === "campaign" || primary === "warranty") campaign++;
  }
  return campaign > 0;
}

export function dealerDataRisk(args: {
  csdd: DealerRiskCsddLike;
  autoRecords?: DealerFactsAutoRecords | null;
  /** Atpazītā marka (no CSDD / VIN), lai brīdinātu par nepieejamām markām (Volvo). */
  make?: string | null;
  now?: Date;
}): DealerDataRisk {
  const now = args.now ?? new Date();
  const newInLatvia = isDealerNewInLatvia(args.csdd);
  const records = dealerRecordsRisk(args.autoRecords ?? null, args.csdd, now);
  const recordsWeak = Boolean(records && (records.few || records.sparse));
  const campaignOnly = dealerRecordsCampaignOnly(args.autoRecords ?? null);
  const unavailableMake = dealerDataUnavailableForMake(args.make ?? null);
  const notices: DealerRiskNotice[] = [];
  let suggestNoData = false;

  if (unavailableMake) {
    notices.push({ kind: "unavailable_make", tone: "red", text: dealerUnavailableAdminText(unavailableMake) });
    // Ja servisa ieraksti tomēr ielasīti - lemj pēc tiem (zemāk); bez ierakstiem - «Datu nav (atmaksa)».
    if (!records) suggestNoData = true;
  }
  if (campaignOnly) {
    notices.push({ kind: "campaign_only", tone: "red", text: DEALER_CAMPAIGN_ONLY_ADMIN_MESSAGE });
    suggestNoData = true;
  } else if (records && recordsWeak) {
    const years = records.ageMonths != null ? Math.max(1, Math.round(records.ageMonths / 12)) : null;
    const span = years != null ? ` par ${years} ${lvYearsWord(years)}` : "";
    notices.push({
      kind: "few_records",
      tone: records.count <= 1 ? "red" : "amber",
      text: `Maz dīlera ierakstu: ${records.count} ${lvRecordsWord(records.count)}${span}. Ieteicams «Datu nav (atmaksa)».`,
    });
    suggestNoData = true;
  }
  if (newInLatvia) {
    notices.push({ kind: "new_in_latvia", tone: "amber", text: DEALER_NEW_IN_LATVIA_ADMIN_MESSAGE });
  }
  const tone = notices.some((n) => n.tone === "red") ? "red" : notices.length ? "amber" : null;
  return {
    newInLatvia,
    records,
    campaignOnly,
    unavailableMake,
    suggestNoData,
    tone,
    message: notices[0]?.text ?? null,
    notices,
  };
}

/** Sūtīšanas loga noklusējums: «Dati gatavi» -> «Datu nav (atmaksa)», ja risks to iesaka. */
export function dealerSendDefaultWithRisk<T extends string>(base: T, risk: Pick<DealerDataRisk, "suggestNoData"> | null | undefined): T | "no_data" {
  return base === "ready" && risk?.suggestNoData ? "no_data" : base;
}

/** Bez dīlera datiem «Dati gatavi, PDF pielikumā» nav izvēle - ne noklusējumā, ne pogā. */
export function dealerSendAllowedSituation<T extends string>(situation: T, risk: Pick<DealerDataRisk, "noData"> | null | undefined): T | "no_data" {
  return situation === "ready" && risk?.noData ? "no_data" : situation;
}

const LEVEL_RANK: Record<DealerForecastLevel, number> = { "nav zināms": 0, zema: 1, "vidēja": 2, augsta: 3 };

export type DealerCoverageBadge = { level: DealerForecastLevel; text: string };

/**
 * Pārklājuma žetons: labākais zināmais avots (to arī pērk pirmo). «Pārklājums: zems - Audi 2013-2016».
 * Marka nav zināma -> null (žetonu nerāda).
 */
export function dealerCoverageBadge(fc: DealerForecast): DealerCoverageBadge | null {
  if (!fc.make) return null;
  const statsMake = fc.statsMake ?? fc.make;
  const unavailable = dealerDataUnavailableForMake(fc.make) ?? dealerDataUnavailableForMake(statsMake);
  if (unavailable) return { level: "zema", text: `${unavailable.make} dati pašlaik nav pieejami` };
  if (isDealerCampaignOnlyMake(fc.make) || isDealerCampaignOnlyMake(statsMake)) {
    return { level: "zema", text: `Pārklājums: parasti tikai kampaņas - ${fc.make}` };
  }
  const known = fc.rows.filter((r) => r.level !== "nav zināms");
  const best = known.length
    ? known.reduce((a, b) => (LEVEL_RANK[b.level] > LEVEL_RANK[a.level] || (LEVEL_RANK[b.level] === LEVEL_RANK[a.level] && b.p > a.p) ? b : a))
    : null;
  const level: DealerForecastLevel = best?.level ?? "nav zināms";
  const word = level === "augsta" ? "augsts" : level === "vidēja" ? "vidējs" : level === "zema" ? "zems" : "nav zināms";
  const yearLabel = best?.scope === "year" && fc.yearGroup ? ` ${DEALER_FORECAST_YEAR_GROUP_LABEL[fc.yearGroup]}` : "";
  const often = isDealerCampaignOftenMake(fc.make) || isDealerCampaignOftenMake(statsMake) ? " · bieži tikai kampaņas" : "";
  return { level, text: `Pārklājums: ${word} - ${fc.make}${yearLabel}${often}` };
}
