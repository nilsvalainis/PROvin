/**
 * Oficiālā dīlera datu «Atskaites mērķis» (Nils 05.12.2026, variants B).
 * Jautā Stripe Checkout lapā, tikai dīlera sesijām. Veciem pasūtījumiem lauka nav.
 * Tīrs modulis: checkout, webhook, admin saraksts un e-pasti.
 */
type Lang = "lv" | "en" | "de" | "ru";

function langOf(locale: string | null | undefined): Lang {
  return locale === "en" || locale === "de" || locale === "ru" ? locale : "lv";
}

/** Stripe Checkout `custom_fields` atslēga. */
export const REPORT_PURPOSE_FIELD_KEY = "report_purpose";

/** Stripe hosted Checkout: ne vairāk kā 3 custom lauki. */
export const STRIPE_CHECKOUT_CUSTOM_FIELD_MAX = 3;

export const REPORT_PURPOSE_VALUES = ["pre_purchase", "own_car"] as const;

export type ReportPurpose = (typeof REPORT_PURPOSE_VALUES)[number];

export type ReportPurposeFilter = "all" | ReportPurpose;

export const REPORT_PURPOSE_FIELD_LABEL: Record<Lang, string> = {
  lv: "Atskaites mērķis",
  en: "Report purpose",
  de: "Zweck des Berichts",
  ru: "Цель отчёта",
};

/** Stripe dropdown teksti. Vērtības paliek `pre_purchase` / `own_car`. */
export const REPORT_PURPOSE_OPTION_LABEL: Record<ReportPurpose, Record<Lang, string>> = {
  pre_purchase: {
    lv: "Pārbaudu auto pirms pirkuma",
    en: "Checking a car before purchase",
    de: "Ich prüfe ein Auto vor dem Kauf",
    ru: "Проверяю авто перед покупкой",
  },
  own_car: {
    lv: "Pārbaudu savu auto",
    en: "Checking my own car",
    de: "Ich prüfe mein eigenes Auto",
    ru: "Проверяю свой автомобиль",
  },
};

/** Admin saraksta žetons. Īss, neitrāls, bez paskaidrojuma. */
const REPORT_PURPOSE_BADGE_LV: Record<ReportPurpose, string> = {
  pre_purchase: "Pirms pirkuma",
  own_car: "Savam auto",
};

export function parseReportPurpose(raw: unknown): ReportPurpose | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return (REPORT_PURPOSE_VALUES as readonly string[]).includes(v) ? (v as ReportPurpose) : null;
}

export function reportPurposeOptionLabel(purpose: ReportPurpose, locale?: string | null): string {
  return REPORT_PURPOSE_OPTION_LABEL[purpose][langOf(locale)];
}

export function reportPurposeBadgeLv(purpose: ReportPurpose | null | undefined): string {
  if (purpose === "pre_purchase" || purpose === "own_car") return REPORT_PURPOSE_BADGE_LV[purpose];
  return "";
}

/** Apstiprinājuma e-pasta rinda. Bez mērķa (veci pasūtījumi, citi produkti) - nav rindas. */
export function reportPurposeConfirmationLine(
  purpose: ReportPurpose | null | undefined,
  locale?: string | null,
): string | null {
  const parsed = parseReportPurpose(purpose);
  if (!parsed) return null;
  const lang = langOf(locale);
  return `${REPORT_PURPOSE_FIELD_LABEL[lang]}: ${REPORT_PURPOSE_OPTION_LABEL[parsed][lang]}`;
}

/**
 * «Dati gatavi» AUDITS piedāvājums.
 * `true` - rādīt, `false` - nerādīt, `null` - vecs pasūtījums, operators izvēlas kā līdz šim.
 */
export function dealerReadyAuditsOfferVisible(purpose: ReportPurpose | null | undefined): boolean | null {
  if (purpose === "pre_purchase") return true;
  if (purpose === "own_car") return false;
  return null;
}

/** Savam auto piedāvājumu neliek. Citādi atstāj to, ko operators (vai pirms pirkuma saite) iedeva. */
export function dealerReadyOfferForPurpose<T>(
  purpose: ReportPurpose | null | undefined,
  offer: T | null | undefined,
): T | null {
  if (dealerReadyAuditsOfferVisible(purpose) === false) return null;
  return offer ?? null;
}

export function adminOrderMatchesReportPurpose(
  purpose: ReportPurpose | null | undefined,
  filter: ReportPurposeFilter,
): boolean {
  if (filter === "all") return true;
  return purpose === filter;
}

export function filterAdminOrdersByReportPurpose<T extends { reportPurpose?: ReportPurpose | null }>(
  rows: readonly T[],
  filter: ReportPurposeFilter,
): T[] {
  if (filter === "all") return [...rows];
  return rows.filter((row) => row.reportPurpose === filter);
}

/** Teksta versijā rinda aiz summas (vai beigās, ja summas rinda nav atrasta). */
export function insertReportPurposeLine(text: string, amountLine: string, line: string | null): string {
  if (!line) return text;
  const rows = text.split("\n");
  const idx = rows.findIndex((row) => amountLine && row.includes(amountLine));
  if (idx < 0) return [...rows, "", line].join("\n");
  rows.splice(idx + 1, 0, line);
  return rows.join("\n");
}
