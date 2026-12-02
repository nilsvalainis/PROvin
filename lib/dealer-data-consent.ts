/**
 * Dīlera datu piekrišana pirms apmaksas (Nila «A» 02.12.2026):
 * klienti sūdzas par maz ierakstiem un prasa naudu, lai gan atmaksa ir tikai tad, ja ierakstu nav vispār.
 *
 * Obligāts ķeksis pirms apmaksas (mājas lapas pasūtījuma kartīte + MINI -> dīlera dati piepirkums).
 * Serveris pārbauda `dealerConsent=1` un ieraksta Stripe metadata `dealer_consent=v1` + laiku.
 *
 * B2B partneriem (/api/partner/orders) ķeksis netiek prasīts.
 * Tīrs modulis (bez server-only): lieto mājas lapa, piepirkuma lapa un serveris.
 */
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
