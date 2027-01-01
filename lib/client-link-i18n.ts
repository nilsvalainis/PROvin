/**
 * Klienta apmaksas saite (/s/[token]) klienta valodā (Nils 26.11): saites lapa, WhatsApp teksts,
 * Stripe apraksts. E-pasta teksts nāk no `email.client_link` veidnes (localized-templates.ts).
 * Tīrs modulis - drošs gan serverī, gan klientā.
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";

export const CLIENT_LINK_LANGS: readonly ClientReportLang[] = ["lv", "en", "ru", "de"];

export const CLIENT_LINK_LANG_LABEL: Record<ClientReportLang, string> = { lv: "LV", en: "EN", ru: "RU", de: "DE" };

/** Nezināma / tukša vērtība = LV. */
export function normalizeClientLinkLang(raw: unknown): ClientReportLang {
  const t = typeof raw === "string" ? raw.trim().toLowerCase().slice(0, 2) : "";
  return t === "en" || t === "ru" || t === "de" ? t : "lv";
}

export type ClientLinkCopy = {
  email: string;
  emailPlaceholder: string;
  vin: string;
  vinHint: (n: number) => string;
  listing: string;
  phone: string;
  total: string;
  /** Apstiprinājuma teksts: [pirms, noteikumi, starp, privātums, pēc]. */
  consent: [string, string, string, string, string];
  submit: string;
  submitting: string;
  secure: string;
  validUntil: (until: string) => string;
  errors: Record<
    | "email"
    | "vin"
    | "vin_length"
    | "listing"
    | "phone"
    | "consent"
    | "rate_limited"
    | "not_found"
    | "stripe_config"
    | "session_failed"
    | "network",
    string
  >;
  invalidTitle: string;
  invalidBody: string;
  writeUs: string;
  callUs: string;
  footerTerms: string;
  footerPrivacy: string;
  waHello: string;
  waLine: (product: string, vin: string, amount: string, until: string) => string;
  waTail: string;
  stripeDescription: string;
};

const LV: ClientLinkCopy = {
  email: "E-pasts",
  emailPlaceholder: "epasts@piemers.lv",
  vin: "VIN kods",
  vinHint: (n) => `${n}/17`,
  listing: "Sludinājuma saite",
  phone: "Tālrunis",
  total: "Kopā apmaksai",
  consent: [
    "Apstiprinu, ka esmu iepazinies ar ",
    "Lietošanas noteikumiem",
    " un ",
    "Privātuma politiku",
    ", pilnvaroju PROVIN iegūt transportlīdzekļa datus manā vārdā, piekrītu digitālā pakalpojuma tūlītējai izpildei un apzinos, ka zaudēju atteikuma tiesības, kad izpilde ir sākusies.",
  ],
  submit: "Iesniegt un maksāt",
  submitting: "Sagatavo…",
  secure: "Droša apmaksa ar Stripe",
  validUntil: (u) => `Personīga, vienreizēja saite. Derīga līdz ${u}.`,
  errors: {
    email: "Lauks nav aizpildīts pareizi.",
    vin: "Ievadi derīgu VIN kodu (17 zīmes) vai valsts numurzīmi (3-6 zīmes).",
    vin_length: "VIN kodā jābūt 17 zīmēm. Pārbaudi VIN kodu.",
    listing: "Ievadi derīgu saiti uz sludinājumu.",
    phone: "Ievadi tālruņa numuru ar vismaz 8 cipariem.",
    consent: "Lai turpinātu uz apmaksu, atzīmē apstiprinājumu (noteikumi, privātuma politika, pilnvarojums un atteikuma tiesības).",
    rate_limited: "Pārāk daudz pieprasījumu. Uzgaidi brīdi un mēģini vēlreiz.",
    not_found: "Saite nav derīga.",
    stripe_config: "Apmaksa šobrīd nav pieejama. Mēģini vēlāk.",
    session_failed: "Neizdevās sagatavot apmaksu. Mēģini vēlreiz.",
    network: "Tīkla kļūda. Mēģini vēlreiz.",
  },
  invalidTitle: "Saite vairs nav derīga",
  invalidBody: "Uzraksti vai piezvani mums - nosūtīsim jaunu.",
  writeUs: "Rakstīt mums",
  callUs: "Zvanīt",
  footerTerms: "Lietošanas noteikumi",
  footerPrivacy: "Privātuma politika",
  waHello: "Sveiki!",
  waLine: (p, vin, amount, until) => `Jūsu personīgā ${p} saite${vin ? ` (VIN ${vin})` : ""} - ${amount}, derīga līdz ${until}:`,
  waTail: "Ievadiet datus un veiciet apmaksu. Pasūtījums tiks izveidots pēc apmaksas.",
  stripeDescription: "Pasūtījums tiks izveidots pēc apmaksas.",
};

const EN: ClientLinkCopy = {
  email: "Email",
  emailPlaceholder: "email@example.com",
  vin: "VIN",
  vinHint: (n) => `${n}/17`,
  listing: "Listing link",
  phone: "Phone",
  total: "Total to pay",
  consent: [
    "I confirm that I have read the ",
    "Terms of Service",
    " and ",
    "Privacy Policy",
    ", authorise PROVIN to obtain vehicle data on my behalf, agree to immediate performance of the digital service, and acknowledge that I lose the right of withdrawal once performance starts.",
  ],
  submit: "Submit and pay",
  submitting: "Preparing…",
  secure: "Secure payment with Stripe",
  validUntil: (u) => `Personal, single-use link. Valid until ${u}.`,
  errors: {
    email: "This field is not filled in correctly.",
    vin: "Please enter a valid VIN (17 characters) or licence plate number (3-6 characters).",
    vin_length: "The VIN must be 17 characters long. Please check it.",
    listing: "Please enter a valid listing URL.",
    phone: "Please enter a phone number with at least 8 digits.",
    consent: "To continue to payment, please confirm the statement (terms, privacy policy, authorisation and right of withdrawal).",
    rate_limited: "Too many requests. Please wait a moment and try again.",
    not_found: "This link is not valid.",
    stripe_config: "Payment is not available right now. Please try later.",
    session_failed: "Could not prepare the payment. Please try again.",
    network: "Network error. Please try again.",
  },
  invalidTitle: "This link is no longer valid",
  invalidBody: "Write or call us and we will send a new one.",
  writeUs: "Write to us",
  callUs: "Call",
  footerTerms: "Terms of Service",
  footerPrivacy: "Privacy Policy",
  waHello: "Hello!",
  waLine: (p, vin, amount, until) => `Your personal ${p} link${vin ? ` (VIN ${vin})` : ""} - ${amount}, valid until ${until}:`,
  waTail: "Enter your details and pay. The order is created after payment.",
  stripeDescription: "The order is created after payment.",
};

const RU: ClientLinkCopy = {
  email: "E-mail",
  emailPlaceholder: "email@example.com",
  vin: "VIN-код",
  vinHint: (n) => `${n}/17`,
  listing: "Ссылка на объявление",
  phone: "Телефон",
  total: "Итого к оплате",
  consent: [
    "Подтверждаю, что ознакомился с ",
    "Условиями использования",
    " и ",
    "Политикой конфиденциальности",
    ", уполномочиваю PROVIN получать данные об автомобиле от моего имени, даю согласие на немедленное начало оказания цифровой услуги и понимаю, что после начала исполнения утрачиваю право на отказ от договора.",
  ],
  submit: "Отправить и оплатить",
  submitting: "Подготовка…",
  secure: "Безопасная оплата через Stripe",
  validUntil: (u) => `Персональная одноразовая ссылка. Действительна до ${u}.`,
  errors: {
    email: "Поле заполнено неверно.",
    vin: "Введите корректный VIN (17 символов) или госномер (3-6 символов).",
    vin_length: "VIN должен содержать 17 символов. Проверьте VIN.",
    listing: "Введите корректную ссылку на объявление.",
    phone: "Введите номер телефона не короче 8 цифр.",
    consent: "Чтобы перейти к оплате, отметьте подтверждение (условия, конфиденциальность, полномочие и право на отказ).",
    rate_limited: "Слишком много запросов. Подождите немного и попробуйте снова.",
    not_found: "Ссылка недействительна.",
    stripe_config: "Оплата сейчас недоступна. Попробуйте позже.",
    session_failed: "Не удалось подготовить оплату. Попробуйте снова.",
    network: "Ошибка сети. Попробуйте снова.",
  },
  invalidTitle: "Ссылка больше не действительна",
  invalidBody: "Напишите или позвоните нам - пришлём новую.",
  writeUs: "Написать нам",
  callUs: "Позвонить",
  footerTerms: "Условия использования",
  footerPrivacy: "Политика конфиденциальности",
  waHello: "Здравствуйте!",
  waLine: (p, vin, amount, until) => `Ваша персональная ссылка ${p}${vin ? ` (VIN ${vin})` : ""} - ${amount}, действительна до ${until}:`,
  waTail: "Введите данные и оплатите. Заказ будет создан после оплаты.",
  stripeDescription: "Заказ будет создан после оплаты.",
};

const DE: ClientLinkCopy = {
  email: "E-Mail",
  emailPlaceholder: "email@beispiel.de",
  vin: "FIN (VIN)",
  vinHint: (n) => `${n}/17`,
  listing: "Link zum Inserat",
  phone: "Telefon",
  total: "Gesamtbetrag",
  consent: [
    "Ich bestätige, dass ich die ",
    "Nutzungsbedingungen",
    " und die ",
    "Datenschutzerklärung",
    " zur Kenntnis genommen habe, bevollmächtige PROVIN, Fahrzeugdaten in meinem Namen einzuholen, stimme der sofortigen Ausführung der digitalen Leistung zu und nehme zur Kenntnis, dass ich mein Widerrufsrecht verliere, sobald mit der Ausführung begonnen wurde.",
  ],
  submit: "Absenden und bezahlen",
  submitting: "Wird vorbereitet…",
  secure: "Sichere Zahlung mit Stripe",
  validUntil: (u) => `Persönlicher, einmaliger Link. Gültig bis ${u}.`,
  errors: {
    email: "Das Feld ist nicht korrekt ausgefüllt.",
    vin: "Bitte geben Sie eine gültige VIN (17 Zeichen) oder ein Kennzeichen (3-6 Zeichen) ein.",
    vin_length: "Die VIN muss 17 Zeichen lang sein. Bitte prüfen Sie die VIN.",
    listing: "Bitte geben Sie eine gültige Inserat-URL ein.",
    phone: "Bitte geben Sie eine Telefonnummer mit mindestens 8 Ziffern ein.",
    consent: "Bitte bestätigen Sie die Erklärung (Bedingungen, Datenschutzerklärung, Bevollmächtigung und Widerrufsrecht), um zur Zahlung fortzufahren.",
    rate_limited: "Zu viele Anfragen. Bitte warten Sie einen Moment und versuchen Sie es erneut.",
    not_found: "Der Link ist ungültig.",
    stripe_config: "Die Zahlung ist derzeit nicht verfügbar. Bitte versuchen Sie es später.",
    session_failed: "Die Zahlung konnte nicht vorbereitet werden. Bitte versuchen Sie es erneut.",
    network: "Netzwerkfehler. Bitte versuchen Sie es erneut.",
  },
  invalidTitle: "Dieser Link ist nicht mehr gültig",
  invalidBody: "Schreiben Sie uns oder rufen Sie an - wir senden einen neuen.",
  writeUs: "Schreiben Sie uns",
  callUs: "Anrufen",
  footerTerms: "Nutzungsbedingungen",
  footerPrivacy: "Datenschutzerklärung",
  waHello: "Guten Tag!",
  waLine: (p, vin, amount, until) => `Ihr persönlicher ${p}-Link${vin ? ` (VIN ${vin})` : ""} - ${amount}, gültig bis ${until}:`,
  waTail: "Geben Sie Ihre Daten ein und bezahlen Sie. Die Bestellung wird nach der Zahlung erstellt.",
  stripeDescription: "Die Bestellung wird nach der Zahlung erstellt.",
};

const COPY: Record<ClientReportLang, ClientLinkCopy> = { lv: LV, en: EN, ru: RU, de: DE };

export function clientLinkCopy(lang: unknown): ClientLinkCopy {
  return COPY[normalizeClientLinkLang(lang)];
}

/** Juridisko lapu saites klienta valodā (vietnē ir /lv /en /ru /de). */
export function clientLinkLegalHrefs(lang: unknown): { terms: string; privacy: string } {
  const l = normalizeClientLinkLang(lang);
  return { terms: `/${l}/lietosanas-noteikumi`, privacy: `/${l}/privatuma-politika` };
}
