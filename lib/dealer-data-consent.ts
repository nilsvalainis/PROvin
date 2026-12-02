/**
 * Dīlera datu piekrišana pirms apmaksas un prognoze konkrētam auto (Nila «A» 02.12.2026):
 * klienti sūdzas par maz ierakstiem un prasa naudu, lai gan atmaksa ir tikai tad, ja ierakstu nav vispār.
 *
 * 1. Obligāts ķeksis pirms apmaksas (mājas lapas pasūtījuma kartīte + MINI -> dīlera dati piepirkums).
 *    Serveris pārbauda `dealerConsent=1` un ieraksta Stripe metadata `dealer_consent=v1` + laiku.
 * 2. Īsa prognozes rinda pēc VIN (marka + gads) - no `dealerCheckoutPrecheck`.
 *
 * B2B partneriem (/api/partner/orders) ķeksis netiek prasīts.
 * Tīrs modulis (bez server-only): lieto mājas lapa, piepirkuma lapa un serveris.
 */
import type { DealerCheckoutPrecheck } from "@/lib/dealer-data-availability";

type Lang = "lv" | "en" | "de" | "ru";

function langOf(locale: string | null | undefined): Lang {
  return locale === "en" || locale === "de" || locale === "ru" ? locale : "lv";
}

/** Teksta versija. Mainot ķekša tekstu pēc būtības - jauna versija (v2), lai strīdā zināms, kam piekrita. */
export const DEALER_CONSENT_VERSION = "v1";

export const DEALER_CONSENT_TEXT: Record<Lang, string> = {
  lv: "Saprotu: dīlera dati ir tikai oficiālo servisu ieraksti. Ja auto apkopts citur, ierakstu var būt maz. Atmaksa - tikai tad, ja ierakstu nav vispār.",
  en: "I understand: dealer data contains only records from official service centres. If the car was serviced elsewhere, there may be few records. Refund only if there are no records at all.",
  de: "Mir ist klar: Händlerdaten enthalten nur Einträge offizieller Werkstätten. Wurde das Auto anderswo gewartet, kann es wenige Einträge geben. Erstattung nur, wenn es gar keine Einträge gibt.",
  ru: "Я понимаю: данные дилера - это только записи официальных сервисов. Если авто обслуживали в другом месте, записей может быть мало. Возврат - только если записей нет совсем.",
};

const CONSENT_REQUIRED: Record<Lang, string> = {
  lv: "Lai turpinātu, atzīmē, ka saproti, kas ir dīlera dati.",
  en: "To continue, please confirm that you understand what dealer data includes.",
  de: "Bitte bestätigen Sie, dass Sie verstehen, was die Händlerdaten enthalten.",
  ru: "Чтобы продолжить, подтвердите, что понимаете, что входит в данные дилера.",
};

/** Stripe Checkout `custom_text.submit.message` - īss atgādinājums tajā pašā nozīmē. */
export const DEALER_CONSENT_STRIPE_REMINDER: Record<Lang, string> = {
  lv: "Ja auto apkopts citur, ierakstu var būt maz. Atmaksa tikai tad, ja ierakstu nav vispār.",
  en: "If the car was serviced elsewhere, there may be few records. Refund only if there are no records at all.",
  de: "Wurde das Auto anderswo gewartet, kann es wenige Einträge geben. Erstattung nur, wenn es gar keine Einträge gibt.",
  ru: "Если авто обслуживали в другом месте, записей может быть мало. Возврат только если записей нет совсем.",
};

export function dealerConsentText(locale?: string | null): string {
  return DEALER_CONSENT_TEXT[langOf(locale)];
}

export function dealerConsentRequiredText(locale?: string | null): string {
  return CONSENT_REQUIRED[langOf(locale)];
}

export function dealerConsentStripeReminder(locale?: string | null): string {
  return DEALER_CONSENT_STRIPE_REMINDER[langOf(locale)];
}

/** Pieprasījumā atnākusi piekrišana: `1`, `"1"` vai `true`. Viss cits - nav. */
export function isDealerConsentGiven(raw: unknown): boolean {
  return raw === 1 || raw === "1" || raw === true;
}

/** Pierādījums Stripe sesijas metadata (strīda gadījumam). */
export function dealerConsentStripeMetadata(now = new Date()): Record<string, string> {
  return { dealer_consent: DEALER_CONSENT_VERSION, dealer_consent_at: now.toISOString() };
}

/* ---------------- Prognoze konkrētam auto ---------------- */

export type DealerForecastTone = "good" | "medium" | "low" | "campaign";

const FORECAST_TEXT: Record<Lang, Record<DealerForecastTone, (withYear: boolean) => string>> = {
  lv: {
    good: (y) => `${y ? "Šai markai un gadam" : "Šai markai"} parasti ir plaša dīlera servisa vēsture.`,
    medium: (y) => `${y ? "Šai markai un gadam" : "Šai markai"} dīlera ieraksti parasti ir, bet ne vienmēr par visiem gadiem.`,
    low: (y) => `${y ? "Šai markai un gadam" : "Šai markai"} dīlera ierakstu parasti ir maz, bieži tikai garantijas laikā.`,
    campaign: () => "Šai markai parasti ir tikai garantijas un atsaukumu kampaņu ieraksti.",
  },
  en: {
    good: (y) => `${y ? "For this make and year" : "For this make"} there is usually an extensive dealer service history.`,
    medium: (y) => `${y ? "For this make and year" : "For this make"} dealer records are usually available, but not always for every year.`,
    low: (y) => `${y ? "For this make and year" : "For this make"} there are usually few dealer records, often only from the warranty period.`,
    campaign: () => "For this make there are usually only warranty and recall campaign records.",
  },
  de: {
    good: (y) => `${y ? "Für diese Marke und dieses Baujahr" : "Für diese Marke"} gibt es meist eine umfangreiche Händler-Servicehistorie.`,
    medium: (y) => `${y ? "Für diese Marke und dieses Baujahr" : "Für diese Marke"} gibt es meist Händlereinträge, aber nicht immer für alle Jahre.`,
    low: (y) => `${y ? "Für diese Marke und dieses Baujahr" : "Für diese Marke"} gibt es meist wenige Händlereinträge, oft nur aus der Garantiezeit.`,
    campaign: () => "Für diese Marke gibt es meist nur Garantie- und Rückrufeinträge.",
  },
  ru: {
    good: (y) => `${y ? "Для этой марки и года" : "Для этой марки"} обычно есть подробная сервисная история дилера.`,
    medium: (y) => `${y ? "Для этой марки и года" : "Для этой марки"} записи дилера обычно есть, но не всегда за все годы.`,
    low: (y) => `${y ? "Для этой марки и года" : "Для этой марки"} записей дилера обычно мало, часто только за гарантийный период.`,
    campaign: () => "Для этой марки обычно есть только записи по гарантии и отзывным кампаниям.",
  },
};

export type DealerForecastClientLine = { tone: DealerForecastTone; text: string };

/**
 * Īsa prognozes rinda klientam pēc VIN (bez procentiem un avotiem). Nav datu / «nav zināms» /
 * marka nav pieejama (Volvo - to rāda bloķējošais paziņojums) -> null (neko nerāda).
 */
export function dealerForecastClientLine(
  precheck: DealerCheckoutPrecheck | null | undefined,
  locale?: string | null,
): DealerForecastClientLine | null {
  if (!precheck || precheck.kind === "unavailable" || !precheck.make) return null;
  const fc = precheck.forecast;
  const withYear = fc?.scope === "year";
  let tone: DealerForecastTone | null = null;
  if ((precheck.kind === "weak" && precheck.reason === "campaign_only") || fc?.level === "tikai kampaņas") tone = "campaign";
  else if (fc?.level === "zema") tone = "low";
  else if (precheck.kind === "weak" && precheck.reason === "weak_make") tone = "low";
  else if (fc?.level === "vidēja") tone = "medium";
  else if (fc?.level === "augsta") tone = "good";
  if (!tone) return null;
  return { tone, text: FORECAST_TEXT[langOf(locale)][tone](withYear) };
}
