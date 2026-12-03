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
  lv: "Saprotu: dīlera dati ir tikai oficiālo servisu ieraksti. Ja auto apkopts citur, ierakstu var būt maz. Ja neatradīsim nevienu ierakstu - atgriezīsim naudu.",
  en: "I understand: dealer data contains only records from official service centres. If the car was serviced elsewhere, there may be few records. If we find no records at all, we will refund your money.",
  de: "Mir ist klar: Händlerdaten enthalten nur Einträge offizieller Werkstätten. Wurde das Auto anderswo gewartet, kann es wenige Einträge geben. Finden wir keinen einzigen Eintrag, erstatten wir Ihr Geld.",
  ru: "Я понимаю: данные дилера - это только записи официальных сервисов. Если авто обслуживали в другом месте, записей может быть мало. Если мы не найдём ни одной записи - вернём деньги.",
};

const CONSENT_REQUIRED: Record<Lang, string> = {
  lv: "Lai turpinātu, atzīmē, ka saproti, kas ir dīlera dati.",
  en: "To continue, please confirm that you understand what dealer data includes.",
  de: "Bitte bestätigen Sie, dass Sie verstehen, was die Händlerdaten enthalten.",
  ru: "Чтобы продолжить, подтвердите, что понимаете, что входит в данные дилера.",
};

/**
 * Īsā kļūdas rinda zem ķekša (GOV.UK error pattern, Nils 03.12): poga paliek klikšķināma,
 * klikšķis bez ķekša apmaksu neveic, bet iezīmē ķeksi un parāda šo tekstu.
 * Klientam vārdu «ķeksis» / «tick» / «Häkchen» / «галочка» nelieto - žargons (Nils 03.12).
 */
const CONSENT_ERROR: Record<Lang, string> = {
  lv: "Lai turpinātu, apstipriniet nosacījumus",
  en: "Please confirm the terms to continue",
  de: "Bitte bestätigen Sie die Bedingungen, um fortzufahren",
  ru: "Подтвердите условия, чтобы продолжить",
};

/** Stripe Checkout `custom_text.submit.message` - īss atgādinājums tajā pašā nozīmē. */
export const DEALER_CONSENT_STRIPE_REMINDER: Record<Lang, string> = {
  lv: "Ja auto apkopts citur, ierakstu var būt maz. Ja neatradīsim nevienu ierakstu - atgriezīsim naudu.",
  en: "If the car was serviced elsewhere, there may be few records. If we find no records at all, we will refund your money.",
  de: "Wurde das Auto anderswo gewartet, kann es wenige Einträge geben. Finden wir keinen einzigen Eintrag, erstatten wir Ihr Geld.",
  ru: "Если авто обслуживали в другом месте, записей может быть мало. Если мы не найдём ни одной записи - вернём деньги.",
};

export function dealerConsentText(locale?: string | null): string {
  return DEALER_CONSENT_TEXT[langOf(locale)];
}

export function dealerConsentRequiredText(locale?: string | null): string {
  return CONSENT_REQUIRED[langOf(locale)];
}

export function dealerConsentErrorText(locale?: string | null): string {
  return CONSENT_ERROR[langOf(locale)];
}

/**
 * Pasūtīšanas pogas vārti: ja ķeksis vajadzīgs un nav atzīmēts - `onMissing` (kļūdas stāvoklis),
 * apmaksu (`proceed`) NEsauc. Citādi - `proceed`. Atgriež, vai turpināja.
 */
export function guardDealerConsent(opts: {
  required: boolean;
  checked: boolean;
  onMissing: () => void;
  proceed: () => void;
}): boolean {
  if (opts.required && !opts.checked) {
    opts.onMissing();
    return false;
  }
  opts.proceed();
  return true;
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
