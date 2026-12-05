/**
 * «Steidzami» teksti (makets 3c, 05.12): mājas lapas kartīte, Stripe rinda, apstiprinājuma e-pasts.
 * LV teksti tieši no maketa; EN/RU/DE - tulkojumi. Tikai īsā defise.
 */
import type { UrgentPhase, UrgentProduct } from "@/lib/urgent-order";

export type UrgentLang = "lv" | "en" | "ru" | "de";

export function urgentLang(locale: string | null | undefined): UrgentLang {
  const l = (locale ?? "").trim().toLowerCase().slice(0, 2);
  return l === "en" || l === "ru" || l === "de" ? l : "lv";
}

type PhaseText = Record<UrgentPhase, string>;

export type UrgentCopy = {
  /** «Steidzami ⌄» poga Izpilde rindā. */
  toggle: string;
  /** Pirmā izvēle. */
  standard: string;
  /** Otrās izvēles virsraksts («Steidzami»); termiņš zem tā. */
  urgentSub: string;
  free: string;
  refundNote: string;
  /** Standarta termiņš radio rindā un Izpilde rindā. */
  standardTurnaround: Record<UrgentProduct, string>;
  /** Otrās izvēles termiņš zem virsraksta («Šodien līdz 24:00»). */
  head: Record<UrgentProduct, PhaseText>;
  /** Izpilde rindas vērtība, kad izvēlēts «Steidzami». */
  turnaround: Record<UrgentProduct, PhaseText>;
  /** Stripe rindas prefikss: «Steidzami - <termiņš>». */
  stripeLine: string;
  emailUrgentLabel: string;
  emailReadyLabel: string;
  unavailable: string;
  changed: string;
};

const LV: UrgentCopy = {
  toggle: "Steidzami",
  standard: "Standarta",
  urgentSub: "Steidzami",
  free: "Iekļauts",
  refundNote: "Ja nepaspēsim, piemaksu atmaksāsim automātiski.",
  standardTurnaround: { audits: "24-72 h", dealer: "līdz 24 h" },
  head: {
    audits: { early: "Šodien līdz 24:00", late: "24 h laikā", lateNoon: "Rīt līdz 12:00" },
    dealer: { early: "1-6 h laikā", late: "Rīt līdz 12:00", lateNoon: "Rīt līdz 12:00" },
  },
  turnaround: {
    audits: { early: "šodien", late: "24 h", lateNoon: "rīt līdz 12:00" },
    dealer: { early: "1-6 h", late: "rīt līdz 12:00", lateNoon: "rīt līdz 12:00" },
  },
  stripeLine: "Steidzami",
  emailUrgentLabel: "Steidzami",
  emailReadyLabel: "Gatavs",
  unavailable: "Steidzamā izpilde šobrīd nav pieejama. Vari pasūtīt standarta termiņā.",
  changed: "Steidzamās izpildes termiņš tikko mainījās. Pārbaudi un spied vēlreiz.",
};

const EN: UrgentCopy = {
  toggle: "Urgent",
  standard: "Standard",
  urgentSub: "Urgent",
  free: "Included",
  refundNote: "If we miss it, we will refund the surcharge automatically.",
  standardTurnaround: { audits: "24-72 h", dealer: "within 24 h" },
  head: {
    audits: { early: "Today by midnight", late: "Within 24 h", lateNoon: "Tomorrow by 12:00" },
    dealer: { early: "Within 1-6 h", late: "Tomorrow by 12:00", lateNoon: "Tomorrow by 12:00" },
  },
  turnaround: {
    audits: { early: "today", late: "24 h", lateNoon: "tomorrow by 12:00" },
    dealer: { early: "1-6 h", late: "tomorrow by 12:00", lateNoon: "tomorrow by 12:00" },
  },
  stripeLine: "Urgent",
  emailUrgentLabel: "Urgent",
  emailReadyLabel: "Ready",
  unavailable: "Urgent delivery is not available right now. You can order with the standard turnaround.",
  changed: "The urgent delivery time has just changed. Please check and press again.",
};

const RU: UrgentCopy = {
  toggle: "Срочно",
  standard: "Стандарт",
  urgentSub: "Срочно",
  free: "Включено",
  refundNote: "Если не успеем, доплату вернём автоматически.",
  standardTurnaround: { audits: "24-72 ч", dealer: "до 24 ч" },
  head: {
    audits: { early: "Сегодня до 24:00", late: "В течение 24 ч", lateNoon: "Завтра до 12:00" },
    dealer: { early: "В течение 1-6 ч", late: "Завтра до 12:00", lateNoon: "Завтра до 12:00" },
  },
  turnaround: {
    audits: { early: "сегодня", late: "24 ч", lateNoon: "завтра до 12:00" },
    dealer: { early: "1-6 ч", late: "завтра до 12:00", lateNoon: "завтра до 12:00" },
  },
  stripeLine: "Срочно",
  emailUrgentLabel: "Срочно",
  emailReadyLabel: "Готово",
  unavailable: "Срочное выполнение сейчас недоступно. Можно заказать в стандартный срок.",
  changed: "Срок срочного выполнения только что изменился. Проверьте и нажмите ещё раз.",
};

const DE: UrgentCopy = {
  toggle: "Express",
  standard: "Standard",
  urgentSub: "Express",
  free: "Inklusive",
  refundNote: "Schaffen wir es nicht, erstatten wir den Aufpreis automatisch.",
  standardTurnaround: { audits: "24-72 h", dealer: "bis 24 h" },
  head: {
    audits: { early: "Heute bis 24:00", late: "Innerhalb von 24 h", lateNoon: "Morgen bis 12:00" },
    dealer: { early: "Innerhalb von 1-6 h", late: "Morgen bis 12:00", lateNoon: "Morgen bis 12:00" },
  },
  turnaround: {
    audits: { early: "heute", late: "24 h", lateNoon: "morgen bis 12:00" },
    dealer: { early: "1-6 h", late: "morgen bis 12:00", lateNoon: "morgen bis 12:00" },
  },
  stripeLine: "Express",
  emailUrgentLabel: "Express",
  emailReadyLabel: "Fertig",
  unavailable: "Express ist gerade nicht verfügbar. Sie können mit der Standardfrist bestellen.",
  changed: "Die Express-Frist hat sich gerade geändert. Bitte prüfen und erneut drücken.",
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

/** «Steidzami - Šodien līdz 24:00» (Stripe rinda). */
export function urgentStripeLineName(product: UrgentProduct, phase: UrgentPhase, locale: string | null | undefined): string {
  const c = getUrgentCopy(locale);
  return `${c.stripeLine} - ${c.head[product][phase]}`;
}

/** E-pasta «Gatavs» vērtība: «šodien līdz 24:00» (mazais sākuma burts, ja nav angliski). */
export function urgentReadyLabel(product: UrgentProduct, phase: UrgentPhase, locale: string | null | undefined): string {
  const head = getUrgentCopy(locale).head[product][phase];
  return urgentLang(locale) === "en" ? head : head.charAt(0).toLocaleLowerCase() + head.slice(1);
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
