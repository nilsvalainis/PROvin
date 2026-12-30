/**
 * «Steidzami» teksti (makets v7, 30.12): kartīte, Stripe rinda, pateicības lapa, apstiprinājuma e-pasts.
 * LV teksti tieši no maketa; EN/RU/DE - tulkojumi. Tikai īsā defise. Termiņa teksts vienmēr no `deadlineIso`.
 */
import { urgentDeadlineView, type UrgentDeadlineView, type UrgentProduct } from "@/lib/urgent-order";

export type UrgentLang = "lv" | "en" | "ru" | "de";

export function urgentLang(locale: string | null | undefined): UrgentLang {
  const l = (locale ?? "").trim().toLowerCase().slice(0, 2);
  return l === "en" || l === "ru" || l === "de" ? l : "lv";
}

export type UrgentCopy = {
  /** Rindas nosaukums kartītē, Stripe un e-pastā. */
  name: string;
  infoAria: string;
  /** Skaidrojums zem «i». */
  info: Record<UrgentProduct, string>;
  /** «Saņemsi 24-72 stundu laikā». */
  standard: Record<UrgentProduct, string>;
  /** «Saņemsi šodien līdz 24:00». */
  receive: (when: string) => string;
  /** «šodien līdz 24:00» / «līdz rītdienas 19:30» / «līdz 30.03. plkst. 00:30». */
  when: (v: UrgentDeadlineView) => string;
  emailBody: Record<UrgentProduct, (when: string) => string>;
  emailTotal: string;
  unavailable: string;
  changed: (when: string) => string;
  /** Pateicības lapas piedāvājums. */
  addon: {
    title: string;
    line: Record<UrgentProduct, (when: string) => string>;
    button: (price: string) => string;
    decline: string;
    doneTitle: string;
    /** Atgriezās no Stripe, bet apmaksa vēl nav apstiprināta. */
    pending: string;
    error: string;
  };
};

const LV: UrgentCopy = {
  name: "Steidzami",
  infoAria: "Vairāk par steidzamu pasūtījumu",
  info: {
    audits: "Ja nepaspēsim, piemaksu atgriezīsim kontā automātiski.",
    dealer: "Parasti dati ir gatavi jau 1-2 stundu laikā. Ja nepaspēsim, piemaksu atgriezīsim kontā automātiski.",
  },
  standard: { audits: "Saņemsi 24-72 stundu laikā", dealer: "Saņemsi 36 stundu laikā" },
  receive: (w) => `Saņemsi ${w}`,
  when: (v) =>
    v.day === "today" ? `šodien līdz ${v.time}` : v.day === "tomorrow" ? `līdz rītdienas ${v.time}` : `līdz ${v.date} plkst. ${v.time}`,
  emailBody: {
    audits: (w) => `Atskaiti plānojam sagatavot ${w}. Ja nepaspēsim, piemaksu atgriezīsim kontā automātiski.`,
    dealer: (w) => `Datus plānojam sagatavot ${w}. Ja nepaspēsim, piemaksu atgriezīsim kontā automātiski.`,
  },
  emailTotal: "Kopā",
  unavailable: "Steidzamu pasūtījumu šobrīd nepieņemam. Vari pasūtīt parastajā termiņā.",
  changed: (w) => `Steidzamā pasūtījuma termiņš tikko mainījās - tagad saņemsi ${w}. Ja der, spied vēlreiz.`,
  addon: {
    title: "Vari saņemt ātrāk",
    line: { audits: (w) => `Atskaiti saņemsi ${w}.`, dealer: (w) => `Datus saņemsi ${w}.` },
    button: (p) => `Pasūtīt steidzami - ${p}`,
    decline: "Nē, paldies",
    doneTitle: "Piemaksa saņemta",
    pending: "Maksājumu vēl apstiprina. Apstiprinājumu saņemsi e-pastā.",
    error: "Neizdevās atvērt apmaksu. Mēģini vēlreiz.",
  },
};

const EN: UrgentCopy = {
  name: "Urgent",
  infoAria: "More about urgent orders",
  info: {
    audits: "If we don't make it, we will return the surcharge to your account automatically.",
    dealer:
      "The data is usually ready within 1-2 hours. If we don't make it, we will return the surcharge to your account automatically.",
  },
  standard: { audits: "Get it within 24-72 hours", dealer: "Get it within 36 hours" },
  receive: (w) => `Get it ${w}`,
  when: (v) =>
    v.day === "today"
      ? v.time === "24:00" ? "today by midnight" : `today by ${v.time}`
      : v.day === "tomorrow"
        ? v.time === "24:00" ? "by midnight tomorrow" : `by ${v.time} tomorrow`
        : `by ${v.time} on ${v.date.slice(0, -1)}`,
  emailBody: {
    audits: (w) => `We plan to have your report ready ${w}. If we don't make it, we will return the surcharge to your account automatically.`,
    dealer: (w) => `We plan to have your data ready ${w}. If we don't make it, we will return the surcharge to your account automatically.`,
  },
  emailTotal: "Total",
  unavailable: "We are not taking urgent orders right now. You can order with the standard delivery time.",
  changed: (w) => `The urgent delivery time has just changed - you will now get it ${w}. If that works, press again.`,
  addon: {
    title: "You can get it sooner",
    line: { audits: (w) => `You will have the report ${w}.`, dealer: (w) => `You will have the data ${w}.` },
    button: (p) => `Order as urgent - ${p}`,
    decline: "No, thanks",
    doneTitle: "Surcharge received",
    pending: "The payment is still being confirmed. You will get a confirmation by email.",
    error: "The payment page could not be opened. Please try again.",
  },
};

const RU: UrgentCopy = {
  name: "Срочно",
  infoAria: "Подробнее о срочном заказе",
  info: {
    audits: "Если не успеем, доплату автоматически вернём на счёт.",
    dealer: "Обычно данные готовы уже через 1-2 часа. Если не успеем, доплату автоматически вернём на счёт.",
  },
  standard: { audits: "Получите в течение 24-72 часов", dealer: "Получите в течение 36 часов" },
  receive: (w) => `Получите ${w}`,
  when: (v) =>
    v.day === "today" ? `сегодня до ${v.time}` : v.day === "tomorrow" ? `завтра до ${v.time}` : `${v.date.slice(0, -1)} до ${v.time}`,
  emailBody: {
    audits: (w) => `Отчёт планируем подготовить ${w}. Если не успеем, доплату автоматически вернём на счёт.`,
    dealer: (w) => `Данные планируем подготовить ${w}. Если не успеем, доплату автоматически вернём на счёт.`,
  },
  emailTotal: "Итого",
  unavailable: "Срочные заказы сейчас не принимаем. Можно заказать в обычный срок.",
  changed: (w) => `Срок срочного заказа только что изменился - теперь получите ${w}. Если подходит, нажмите ещё раз.`,
  addon: {
    title: "Можно получить быстрее",
    line: { audits: (w) => `Отчёт получите ${w}.`, dealer: (w) => `Данные получите ${w}.` },
    button: (p) => `Заказать срочно - ${p}`,
    decline: "Нет, спасибо",
    doneTitle: "Доплата получена",
    pending: "Платёж ещё подтверждается. Подтверждение придёт на e-mail.",
    error: "Не удалось открыть оплату. Попробуйте ещё раз.",
  },
};

const DE: UrgentCopy = {
  name: "Express",
  infoAria: "Mehr zur Express-Bestellung",
  info: {
    audits: "Schaffen wir es nicht, erstatten wir den Aufpreis automatisch auf Ihr Konto.",
    dealer:
      "Meist sind die Daten schon nach 1-2 Stunden fertig. Schaffen wir es nicht, erstatten wir den Aufpreis automatisch auf Ihr Konto.",
  },
  standard: { audits: "Lieferung in 24-72 Stunden", dealer: "Lieferung in 36 Stunden" },
  receive: (w) => `Lieferung ${w}`,
  when: (v) =>
    v.day === "today" ? `heute bis ${v.time} Uhr` : v.day === "tomorrow" ? `bis morgen, ${v.time} Uhr` : `bis ${v.date}, ${v.time} Uhr`,
  emailBody: {
    audits: (w) => `Ihr Bericht soll ${w} fertig sein. Schaffen wir es nicht, erstatten wir den Aufpreis automatisch auf Ihr Konto.`,
    dealer: (w) => `Ihre Daten sollen ${w} fertig sein. Schaffen wir es nicht, erstatten wir den Aufpreis automatisch auf Ihr Konto.`,
  },
  emailTotal: "Gesamt",
  unavailable: "Express-Bestellungen nehmen wir gerade nicht an. Sie können mit der üblichen Lieferzeit bestellen.",
  changed: (w) => `Die Express-Lieferzeit hat sich gerade geändert - jetzt ${w}. Wenn das passt, bitte erneut drücken.`,
  addon: {
    title: "Es geht auch schneller",
    line: { audits: (w) => `Sie erhalten den Bericht ${w}.`, dealer: (w) => `Sie erhalten die Daten ${w}.` },
    button: (p) => `Express bestellen - ${p}`,
    decline: "Nein, danke",
    doneTitle: "Aufpreis erhalten",
    pending: "Die Zahlung wird noch bestätigt. Sie erhalten eine Bestätigung per E-Mail.",
    error: "Die Zahlungsseite konnte nicht geöffnet werden. Bitte erneut versuchen.",
  },
};

const BY_LANG: Record<UrgentLang, UrgentCopy> = { lv: LV, en: EN, ru: RU, de: DE };

export function getUrgentCopy(locale: string | null | undefined): UrgentCopy {
  return BY_LANG[urgentLang(locale)];
}

/** Cena «19,99 €» (LV/RU/DE) vai «€19.99» (EN). */
export function formatUrgentEur(cents: number, locale: string | null | undefined): string {
  const v = (cents / 100).toFixed(2);
  return urgentLang(locale) === "en" ? `€${v}` : `${v.replace(".", ",")} €`;
}

/** «šodien līdz 24:00» attiecībā pret brīdi `refMs`. */
export function urgentWhen(deadlineIso: string, refMs: number, locale: string | null | undefined): string {
  const v = urgentDeadlineView(deadlineIso, refMs);
  return v ? getUrgentCopy(locale).when(v) : "";
}

/** «Steidzami - šodien līdz 24:00» (Stripe rinda). */
export function urgentStripeLineName(deadlineIso: string, refMs: number, locale: string | null | undefined): string {
  return `${getUrgentCopy(locale).name} - ${urgentWhen(deadlineIso, refMs, locale)}`;
}

const PRICE_RE = /€\s?(\d+)[.,](\d{2})|(\d+)[.,](\d{2})\s?€/;

/**
 * Pogas teksts ar summu + piemaksu: «PASŪTĪT PROVIN AUDITU 99,99 €» -> «... 119,98 €».
 * Cenu ņem no paša teksta (arī akcijas cenu), lai summa vienmēr sakrīt ar redzamo.
 */
export function ctaLabelWithUrgent(label: string, addCents: number): string {
  const m = PRICE_RE.exec(label);
  if (!m) return label;
  const euroFirst = m[1] != null;
  const base = Number(euroFirst ? m[1] : m[3]) * 100 + Number(euroFirst ? m[2] : m[4]);
  const total = ((base + addCents) / 100).toFixed(2);
  const formatted = euroFirst ? `€${total}` : `${total.replace(".", ",")} €`;
  return label.slice(0, m.index) + formatted + label.slice(m.index + m[0].length);
}

/** Admin atzīme pasūtījumā un sarakstā. */
export const URGENT_ADMIN_REFUNDED_LV = "Piemaksa atmaksāta automātiski";
