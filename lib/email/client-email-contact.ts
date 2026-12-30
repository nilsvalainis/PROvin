import type { ClientReportLang } from "@/lib/client-report-i18n";

/**
 * Klientu e-pastu beigas (Nils 26.11): katrs kontakts tikai vienreiz.
 *
 * - «A» (noklusējums): jautājumu rinda → «Ar cieņu,» + PROVIN.LV → kājenē viena maza pelēka rinda
 *   «provin.lv · +371 29 502 039» (bez e-pasta - klients atbild uz šo e-pastu).
 * - «B»: kājenes nav; zem paraksta rinda «info@provin.lv · +371 29 502 039».
 *
 * Pārslēgšana - tikai šī konstante.
 */
export type ClientEmailContactVariant = "A" | "B";
export const CLIENT_EMAIL_CONTACT_VARIANT: ClientEmailContactVariant = "A";

/** Vienīgā jautājumu rinda klientu e-pastos (visas valodas). */
export const CLIENT_EMAIL_QUESTION_LINE: Record<ClientReportLang, string> = {
  lv: "Ja rodas jautājumi vai pamanāt kļūdu, atbildiet uz šo e-pastu.",
  en: "If you have questions or notice a mistake, just reply to this email.",
  ru: "Если у Вас есть вопросы или Вы заметили ошибку, просто ответьте на это письмо.",
  de: "Bei Fragen oder wenn Ihnen ein Fehler auffällt, antworten Sie einfach auf diese E-Mail.",
};

/**
 * Iepriekšējā jautājumu rinda (līdz 02.12) - lai admina saglabātie šablonu pārraksti joprojām tiek atpazīti
 * (konsultācijas bloks to neatkārto). Jaunajos tekstos neliek.
 */
export const CLIENT_EMAIL_QUESTION_LINE_LEGACY: readonly string[] = [
  "Ja ir jautājumi vai pamanāt kļūdu, rakstiet mums - atbildiet uz šo e-pastu.",
  "If you have questions or notice a mistake, write to us - just reply to this email.",
  "Если у Вас есть вопросы или Вы заметили ошибку, напишите нам - ответьте на это письмо.",
  "Bei Fragen oder wenn Ihnen ein Fehler auffällt, schreiben Sie uns - antworten Sie einfach auf diese E-Mail.",
  "Ja ir jautājumi, vienkārši atbildiet uz šo e-pastu.",
  "If you have any questions, simply reply to this email.",
  "Если у Вас есть вопросы, просто ответьте на это письмо.",
  "Bei Fragen antworten Sie einfach auf diese E-Mail.",
];

const QUESTION_LINES = new Set<string>([...Object.values(CLIENT_EMAIL_QUESTION_LINE), ...CLIENT_EMAIL_QUESTION_LINE_LEGACY]);
const QUESTION_LINE_VARIANTS: readonly RegExp[] = [
  /^Ja\s+(?:(?:ir|rodas|Jums\s+ir)\s+)?jautājumi[^.!?]{0,60}atbildiet\s+uz\s+šo\s+e-pastu[.!]?$/iu,
  /^If\s+you\s+have\s+(?:any\s+)?questions[^.!?]{0,60}reply\s+to\s+this\s+e-?mail[.!]?$/iu,
  /^Если\s+у\s+вас\s+(?:есть|возникли|появятся)\s+вопросы[^.!?]{0,60}ответьте\s+на\s+это\s+письмо[.!]?$/iu,
  /^Bei\s+Fragen[^.!?]{0,60}antworten\s+Sie\s+(?:einfach\s+)?auf\s+diese\s+E-?Mail[.!]?$/iu,
];

/**
 * Vai rindkopa ir tikai jautājumu rinda - arī ar roku pārfrāzēta («... pamanāt kļūdu, atbildiet uz šo e-pastu.»).
 * Rinda ar tālruni, saiti vai vēl vienu teikumu nav - to e-pastā nedrīkst pazaudēt.
 */
export function isClientEmailQuestionLine(paragraph: string): boolean {
  const p = paragraph.replace(/\s+/g, " ").trim();
  if (QUESTION_LINES.has(p)) return true;
  if (/\d|https?:|www\.|@/i.test(p)) return false;
  return QUESTION_LINE_VARIANTS.some((re) => re.test(p));
}

/**
 * Līguma apstiprinājums atskaites e-pasta kājenē (Nils 02.12, 5. punkts) - tikai pasūtījumiem, kuru
 * Stripe checkout ir `withdrawal_waiver_ack=true`. Bez Nila personas datiem.
 */
export const CLIENT_EMAIL_CONTRACT_NOTE: Record<ClientReportLang, string> = {
  lv: "Pasūtot Jūs piekritāt tūlītējai pakalpojuma izpildei un tam, ka 14 dienu atteikuma tiesības pēc izpildes nav piemērojamas.",
  en: "When ordering, you agreed to immediate performance of the service and that the 14-day right of withdrawal does not apply once it has been performed.",
  ru: "При заказе Вы согласились на немедленное оказание услуги и приняли к сведению, что 14-дневное право на отказ после её оказания не применяется.",
  de: "Mit Ihrer Bestellung haben Sie der sofortigen Ausführung der Leistung zugestimmt und bestätigt, dass das 14-tägige Widerrufsrecht nach der Ausführung nicht gilt.",
};

export const CLIENT_EMAIL_CONTRACT_LINK_LABELS: Record<ClientReportLang, { terms: string; privacy: string }> = {
  lv: { terms: "Lietošanas noteikumi", privacy: "Privātuma politika" },
  en: { terms: "Terms of use", privacy: "Privacy policy" },
  ru: { terms: "Условия использования", privacy: "Политика конфиденциальности" },
  de: { terms: "Nutzungsbedingungen", privacy: "Datenschutzerklärung" },
};

/** Noteikumu / privātuma politikas saites klienta valodā (lapas ir visās lokalēs). */
export function clientEmailContractLinks(lang: ClientReportLang): { terms: string; privacy: string } {
  return {
    terms: `https://www.provin.lv/${lang}/lietosanas-noteikumi`,
    privacy: `https://www.provin.lv/${lang}/privatuma-politika`,
  };
}

/** Teksta (plain) versija: rinda + saites - pievieno e-pasta teksta beigās. */
export function clientEmailContractNotePlain(lang: ClientReportLang): string {
  const l = clientEmailContractLinks(lang);
  const labels = CLIENT_EMAIL_CONTRACT_LINK_LABELS[lang];
  return `${CLIENT_EMAIL_CONTRACT_NOTE[lang]}
${labels.terms}: ${l.terms}
${labels.privacy}: ${l.privacy}`;
}

/** Pievieno līguma rindu teksta beigās (vienreiz). */
export function withContractNotePlain(text: string, lang: ClientReportLang): string {
  const note = CLIENT_EMAIL_CONTRACT_NOTE[lang];
  if (text.includes(note)) return text;
  return `${text.trimEnd()}\n\n${clientEmailContractNotePlain(lang)}`;
}

/** Vai Stripe checkout metadatos ir klienta apzināta atteikšanās no atteikuma tiesībām. */
export function hasWithdrawalWaiverAck(metadata: Record<string, string> | null | undefined): boolean {
  return (metadata?.withdrawal_waiver_ack ?? "").trim() === "true";
}

export const CLIENT_EMAIL_CONTACT_SITE_LABEL = "provin.lv";
export const CLIENT_EMAIL_CONTACT_SITE_URL = "https://www.provin.lv/lv";

/** Mājaslapas saite kājenē klienta valodā (EN klientam - /en, nevis /lv). */
export function clientEmailSiteUrl(lang: ClientReportLang): string {
  return `https://www.provin.lv/${lang}`;
}
export const CLIENT_EMAIL_CONTACT_PHONE_DISPLAY = "+371 29 502 039";
export const CLIENT_EMAIL_CONTACT_PHONE_TEL = "+37129502039";
export const CLIENT_EMAIL_CONTACT_EMAIL = "info@provin.lv";
