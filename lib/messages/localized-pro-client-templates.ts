import type { ClientReportLang } from "@/lib/client-report-i18n";
import { CLIENT_EMAIL_QUESTION_LINE } from "@/lib/email/client-email-contact";
import { DEALER_DATA_SOURCE_NOTE, DEALER_DATA_SOURCE_NOTE_SHORT } from "@/lib/dealer-data-source-note";
import {
  BLOCK_AUDITS_CTA_ID,
  BLOCK_EMAIL_FOOTER_ID,
  BLOCK_GOOGLE_REVIEW_ID,
  BLOCK_REFUND_NOTE_ID,
  BLOCK_SIGN_OFF_ID,
  DEALER_NO_DATA_AUDIT_CTA_URL,
  GOOGLE_REVIEW_URL,
} from "@/lib/messages/shared-blocks";
type ForeignLang = Exclude<ClientReportLang, "lv">;
type LocalizedTemplate = { subject?: string; body: string };

const FOREIGN: ForeignLang[] = ["en", "ru", "de"];

function perLang(fn: (lang: ForeignLang) => LocalizedTemplate): Record<ForeignLang, LocalizedTemplate> {
  return Object.fromEntries(FOREIGN.map((l) => [l, fn(l)])) as Record<ForeignLang, LocalizedTemplate>;
}

const REPORT_GREETING: Record<ForeignLang, string> = {
  en: "Hello!",
  ru: "Здравствуйте!",
  de: "Guten Tag!",
};

const ATTACH_INTRO: Record<ForeignLang, string> = {
  en: "You will find attached:",
  ru: "Во вложении вы найдёте:",
  de: "Im Anhang finden Sie:",
};

const VIN_TAG: Record<ForeignLang, string> = {
  en: "{{#vin}} (VIN {{vin}}){{/vin}}",
  ru: "{{#vin}} (VIN {{vin}}){{/vin}}",
  de: "{{#vin}} (FIN {{vin}}){{/vin}}",
};

const PAYMENT_CONFIRMATION: Record<ForeignLang, LocalizedTemplate> = {
  en: {
    subject: "PROVIN · Payment received{{#vin}} · {{vin}}{{/vin}}",
    body: [
      "Hello!",
      "",
      "Thank you for your order{{#vin}} (VIN {{vin}}){{/vin}}. We have received your payment.",
      "",
      "Amount: {{summa}}",
      "",
      "The PDF invoice is attached to this email. You can also download it here: {{rekins_saite}}",
    ].join("\n"),
  },
  ru: {
    subject: "PROVIN · Оплата получена{{#vin}} · {{vin}}{{/vin}}",
    body: [
      "Здравствуйте!",
      "",
      "Спасибо за заказ{{#vin}} (VIN {{vin}}){{/vin}}. Мы получили вашу оплату.",
      "",
      "Сумма: {{summa}}",
      "",
      "Счёт в формате PDF приложен к этому письму. Его также можно скачать здесь: {{rekins_saite}}",
    ].join("\n"),
  },
  de: {
    subject: "PROVIN · Zahlung erhalten{{#vin}} · {{vin}}{{/vin}}",
    body: [
      "Guten Tag!",
      "",
      "Vielen Dank für Ihre Bestellung{{#vin}} (FIN {{vin}}){{/vin}}. Wir haben Ihre Zahlung erhalten.",
      "",
      "Betrag: {{summa}}",
      "",
      "Die PDF-Rechnung ist dieser E-Mail beigefügt. Sie können sie auch hier herunterladen: {{rekins_saite}}",
    ].join("\n"),
  },
};

function reportReadyAuditsFixed(lang: ForeignLang): LocalizedTemplate {
  const main =
    lang === "en"
      ? `Your PROVIN AUDITS report${VIN_TAG.en} is ready.`
      : lang === "ru"
        ? `Ваш отчёт PROVIN AUDITS${VIN_TAG.ru} готов.`
        : `Ihr PROVIN AUDITS Bericht${VIN_TAG.de} ist fertig.`;
  const subject =
    lang === "ru"
      ? "PROVIN · Отчёт готов · PROVIN AUDITS{{#vin}} · {{vin}}{{/vin}}"
      : lang === "de"
        ? "PROVIN · Bericht fertig · PROVIN AUDITS{{#vin}} · {{vin}}{{/vin}}"
        : "PROVIN · Report ready · PROVIN AUDITS{{#vin}} · {{vin}}{{/vin}}";
  return {
    subject,
    body: [REPORT_GREETING[lang], "", main, "", ATTACH_INTRO[lang], "{{pielikumi}}", "", CLIENT_EMAIL_QUESTION_LINE[lang], "", "{{paraksts}}"].join(
      "\n",
    ),
  };
}

function reportReadyMini(lang: ForeignLang): LocalizedTemplate {
  const main =
    lang === "en"
      ? `Your PROVIN MINI report${VIN_TAG.en} is ready. It is attached to this email.`
      : lang === "ru"
        ? `Ваш отчёт PROVIN MINI${VIN_TAG.ru} готов. Он приложен к этому письму.`
        : `Ihr PROVIN MINI Bericht${VIN_TAG.de} ist fertig. Er ist diesem E-Mail beigefügt.`;
  const subject =
    lang === "ru"
      ? "PROVIN · Отчёт готов · PROVIN MINI{{#vin}} · {{vin}}{{/vin}}"
      : lang === "de"
        ? "PROVIN · Bericht fertig · PROVIN MINI{{#vin}} · {{vin}}{{/vin}}"
        : "PROVIN · Report ready · PROVIN MINI{{#vin}} · {{vin}}{{/vin}}";
  return { subject, body: [REPORT_GREETING[lang], "", main, "", CLIENT_EMAIL_QUESTION_LINE[lang], "", "{{paraksts}}"].join("\n") };
}

function reportReadyDealer(lang: ForeignLang): LocalizedTemplate {
  const main =
    lang === "en"
      ? `The official dealer data you ordered${VIN_TAG.en} is ready.`
      : lang === "ru"
        ? `Заказанные Вами официальные данные дилера${VIN_TAG.ru} готовы.`
        : `Die von Ihnen bestellten offiziellen Händlerdaten${VIN_TAG.de} sind fertig.`;
  const subject =
    lang === "ru"
      ? "PROVIN · Отчёт готов · Официальные данные дилера{{#vin}} · {{vin}}{{/vin}}"
      : lang === "de"
        ? "PROVIN · Bericht fertig · Offizielle Händlerdaten{{#vin}} · {{vin}}{{/vin}}"
        : "PROVIN · Report ready · Official dealer data{{#vin}} · {{vin}}{{/vin}}";
  return {
    subject,
    body: [
      REPORT_GREETING[lang],
      "",
      main,
      "",
      ATTACH_INTRO[lang],
      "{{pielikumi}}",
      "",
      DEALER_DATA_SOURCE_NOTE[lang],
      "",
      CLIENT_EMAIL_QUESTION_LINE[lang],
      "",
      "{{paraksts}}",
    ].join("\n"),
  };
}

function dealerReadyPdf(lang: ForeignLang): LocalizedTemplate {
  const ready = reportReadyDealer(lang);
  const main =
    lang === "en"
      ? `We are sending the official dealer data you ordered${VIN_TAG.en} as a PDF attachment.`
      : lang === "ru"
        ? `Прикладываем заказанные Вами официальные данные дилера${VIN_TAG.ru} в формате PDF.`
        : `Im Anhang senden wir die von Ihnen bestellten offiziellen Händlerdaten${VIN_TAG.de} als PDF.`;
  return {
    subject: ready.subject,
    body: [REPORT_GREETING[lang], "", main, "", DEALER_DATA_SOURCE_NOTE[lang], "", CLIENT_EMAIL_QUESTION_LINE[lang], "", "{{paraksts}}"].join("\n"),
  };
}

function listingPeekEmail(lang: ForeignLang): LocalizedTemplate {
  const greeting = lang === "en" ? "Hello!" : REPORT_GREETING[lang];
  const cta =
    lang === "en"
      ? "Before you buy, check the full vehicle history with PROVIN AUDIT: {{audits_cta_saite}}"
      : lang === "ru"
        ? "Перед покупкой проверьте полную историю автомобиля с PROVIN AUDIT: {{audits_cta_saite}}"
        : "Vor dem Kauf prüfen Sie die vollständige Fahrzeughistorie mit PROVIN AUDIT: {{audits_cta_saite}}";
  const subject =
    lang === "ru"
      ? "PROVIN · Краткий комментарий к объявлению"
      : lang === "de"
        ? "PROVIN · Kurzer Kommentar zum Inserat"
        : "PROVIN · Short comment on the listing";
  return {
    subject,
    body: [
      greeting,
      "",
      "{{#sludinajuma_saite}}",
      "{{sludinajuma_saite}}",
      "",
      "{{/sludinajuma_saite}}",
      "{{komentars}}",
      "{{#foto_piezime}}",
      "",
      "{{foto_piezime}}",
      "{{/foto_piezime}}",
      "",
      cta,
      "",
      "{{paraksts}}",
    ].join("\n"),
  };
}

function operatorDealerNoDataEmail(lang: ForeignLang): LocalizedTemplate {
  const lead =
    lang === "en"
      ? `Unfortunately, official dealer data is not available for this vehicle${VIN_TAG.en}.`
      : lang === "ru"
        ? `К сожалению, официальные данные дилера для этого автомобиля${VIN_TAG.ru} недоступны.`
        : `Leider sind für dieses Fahrzeug${VIN_TAG.de} keine offiziellen Händlerdaten verfügbar.`;
  return {
    subject: "{{temats}}",
    body: [
      REPORT_GREETING[lang],
      "",
      lead,
      "",
      DEALER_DATA_SOURCE_NOTE[lang],
      "",
      "{{atmaksa_rinda}}",
      "",
      "{{refund_piezime}}",
      "",
      "{{audits_cta}}",
      "",
      CLIENT_EMAIL_QUESTION_LINE[lang],
      "",
      "{{paraksts}}",
    ].join("\n"),
  };
}

function operatorDealerCancelledEmail(lang: ForeignLang): LocalizedTemplate {
  const lead =
    lang === "en"
      ? `We have cancelled your official dealer data order${VIN_TAG.en}, and the payment{{#summa}} ({{summa}}){{/summa}} has been refunded in full to the card you paid with.`
      : lang === "ru"
        ? `Мы отменили Ваш заказ официальных данных дилера${VIN_TAG.ru}, и платёж{{#summa}} ({{summa}}){{/summa}} возвращён в полном объёме на карту, которой Вы оплатили.`
        : `Wir haben Ihre Bestellung der offiziellen Händlerdaten${VIN_TAG.de} storniert, und die Zahlung{{#summa}} ({{summa}}){{/summa}} wurde vollständig auf die Karte erstattet, mit der Sie bezahlt haben.`;
  const bank =
    lang === "en"
      ? "Depending on your bank, the money usually appears in your account within 1-7 days, often on the same day."
      : lang === "ru"
        ? "В зависимости от банка деньги обычно поступают на счёт в течение 1-7 дней, часто в тот же день."
        : "Je nach Bank erscheint das Geld in der Regel innerhalb von 1-7 Tagen auf Ihrem Konto, oft noch am selben Tag.";
  const again =
    lang === "en"
      ? "If you would like to order again, simply reply to this email."
      : lang === "ru"
        ? "Если хотите заказать повторно, просто ответьте на это письмо."
        : "Wenn Sie erneut bestellen möchten, antworten Sie einfach auf diese E-Mail.";
  const subject =
    lang === "ru"
      ? "PROVIN · Заказ отменён, деньги возвращены{{#vin}} · {{vin}}{{/vin}}"
      : lang === "de"
        ? "PROVIN · Bestellung storniert, Betrag erstattet{{#vin}} · {{vin}}{{/vin}}"
        : "PROVIN · Order cancelled, payment refunded{{#vin}} · {{vin}}{{/vin}}";
  return {
    subject,
    body: [REPORT_GREETING[lang], "", lead, "", bank, "", DEALER_DATA_SOURCE_NOTE[lang], "", again, "", "{{paraksts}}"].join("\n"),
  };
}

function waReportReady(kind: "audits" | "mini" | "dealer", lang: ForeignLang): LocalizedTemplate {
  const main =
    kind === "dealer"
      ? lang === "en"
        ? `The official dealer data you ordered${VIN_TAG.en} is ready.`
        : lang === "ru"
          ? `Заказанные Вами официальные данные дилера${VIN_TAG.ru} готовы.`
          : `Die von Ihnen bestellten offiziellen Händlerdaten${VIN_TAG.de} sind fertig.`
      : kind === "mini"
        ? lang === "en"
          ? `Your PROVIN MINI report${VIN_TAG.en} is ready.`
          : lang === "ru"
            ? `Ваш отчёт PROVIN MINI${VIN_TAG.ru} готов.`
            : `Ihr PROVIN MINI Bericht${VIN_TAG.de} ist fertig.`
        : lang === "en"
          ? `Your PROVIN AUDITS report${VIN_TAG.en} is ready.`
          : lang === "ru"
            ? `Ваш отчёт PROVIN AUDITS${VIN_TAG.ru} готов.`
            : `Ihr PROVIN AUDITS Bericht${VIN_TAG.de} ist fertig.`;
  const parts = [REPORT_GREETING[lang], "", main];
  if (kind === "dealer") parts.push("", DEALER_DATA_SOURCE_NOTE_SHORT[lang]);
  parts.push("", "{{jautajumu_rinda}}", "", "{{paraksts}}");
  return { body: parts.join("\n") };
}

function waDealerNoDataRefunded(lang: ForeignLang): LocalizedTemplate {
  const lead =
    lang === "en"
      ? `We checked your vehicle${VIN_TAG.en}. Unfortunately, official dealer data is not available for it.`
      : lang === "ru"
        ? `Мы проверили Ваш автомобиль${VIN_TAG.ru}. К сожалению, официальные данные дилера по нему недоступны.`
        : `Wir haben Ihr Fahrzeug${VIN_TAG.de} geprüft. Leider sind keine offiziellen Händlerdaten verfügbar.`;
  const pay =
    lang === "en"
      ? "Payment{{#summa}} ({{summa}}){{/summa}} has been refunded in full to the card you paid with."
      : lang === "ru"
        ? "Платёж{{#summa}} ({{summa}}){{/summa}} возвращён в полном объёме на карту, которой Вы оплатили."
        : "Die Zahlung{{#summa}} ({{summa}}){{/summa}} wurde vollständig auf die Karte erstattet, mit der Sie bezahlt haben.";
  const questions =
    lang === "en"
      ? "If you have any questions, write here or to info@provin.lv."
      : lang === "ru"
        ? "Если есть вопросы, пишите сюда или на info@provin.lv."
        : "Bei Fragen schreiben Sie hier oder an info@provin.lv.";
  return {
    body: [
      REPORT_GREETING[lang],
      "",
      lead,
      "",
      DEALER_DATA_SOURCE_NOTE_SHORT[lang],
      "",
      pay,
      "",
      "{{refund_piezime}}",
      "",
      "{{audits_cta}}",
      "",
      questions,
      "",
      "{{paraksts}}",
    ].join("\n"),
  };
}

function waDealerCancelled(lang: ForeignLang): LocalizedTemplate {
  const lead =
    lang === "en"
      ? `We have cancelled your official dealer data order${VIN_TAG.en}, and the payment has been refunded in full.`
      : lang === "ru"
        ? `Мы отменили Ваш заказ официальных данных дилера${VIN_TAG.ru}, и платёж возвращён в полном объёме.`
        : `Wir haben Ihre Bestellung der offiziellen Händlerdaten${VIN_TAG.de} storniert, und die Zahlung wurde vollständig erstattet.`;
  const bank =
    lang === "en"
      ? "Depending on your bank, the money usually appears in your account within 1-7 days, often on the same day."
      : lang === "ru"
        ? "В зависимости от банка деньги обычно поступают на счёт в течение 1-7 дней, часто в тот же день."
        : "Je nach Bank erscheint das Geld in der Regel innerhalb von 1-7 Tagen auf Ihrem Konto, oft noch am selben Tag.";
  const again =
    lang === "en"
      ? "If you would like to order again, write here."
      : lang === "ru"
        ? "Если хотите заказать повторно, напишите сюда."
        : "Wenn Sie erneut bestellen möchten, schreiben Sie hier.";
  return {
    body: [REPORT_GREETING[lang], "", lead, "", bank, "", DEALER_DATA_SOURCE_NOTE_SHORT[lang], "", again, "", "{{paraksts}}"].join("\n"),
  };
}

function waSelectConsultation(lang: ForeignLang): LocalizedTemplate {
  const bodies: Record<ForeignLang, string> = {
    en: [
      "Hello!",
      "",
      "I am sending you the PROVIN SELECT strategic consultation. Additional materials have been sent to your email.",
      "",
      "Important: if you do not see the email, check your Spam folder as well.",
      "",
      "If you have questions about the recommendations or need help choosing a car, write here or call. I will be happy to help.",
      "",
      "{{paraksts}}",
    ].join("\n"),
    ru: [
      "Здравствуйте!",
      "",
      "Направляю Вам стратегическую консультацию PROVIN SELECT. Дополнительные материалы отправлены на Ваш e-mail.",
      "",
      "Важно: если письма нет во входящих, проверьте папку «Спам».",
      "",
      "Если появятся вопросы по рекомендациям или понадобится помощь с выбором автомобиля, пишите сюда или звоните. Буду рад помочь.",
      "",
      "{{paraksts}}",
    ].join("\n"),
    de: [
      "Guten Tag!",
      "",
      "anbei sende ich Ihnen die strategische PROVIN SELECT Beratung. Zusätzliche Unterlagen habe ich an Ihre E-Mail geschickt.",
      "",
      "Wichtig: Wenn Sie die E-Mail nicht sehen, prüfen Sie bitte auch den Spam-Ordner.",
      "",
      "Bei Fragen zu den Empfehlungen oder wenn Sie Hilfe bei der Fahrzeugwahl brauchen, schreiben Sie hier oder rufen Sie an. Ich helfe gern.",
      "",
      "{{paraksts}}",
    ].join("\n"),
  };
  return { body: bodies[lang] };
}

function waListingPeek(lang: ForeignLang): LocalizedTemplate {
  const greeting = lang === "en" ? "Hello!" : lang === "ru" ? "Здравствуйте!" : "Guten Tag!";
  return {
    body: [greeting, "", "{{komentars}}", "", "{{jautajumu_rinda}}", "", "{{google_atsauksme}}", "", "{{paraksts}}"].join("\n"),
  };
}

const PARTNER_VARS_BODY = ["{{lead}}", "", "{{verify_url}}", "", "{{hint}}"].join("\n");
const PARTNER_RESET_BODY = ["{{lead}}", "", "{{reset_url}}", "", "{{hint}}"].join("\n");

const BLOCK_SIGN_OFF: Record<ForeignLang, string> = {
  en: "Best regards,\nPROVIN.LV",
  ru: "С уважением,\nPROVIN.LV",
  de: "Mit freundlichen Grüßen,\nPROVIN.LV",
};

const BLOCK_GOOGLE: Record<ForeignLang, string> = {
  en: `If our work was useful to you, we would be grateful for a short Google review: ${GOOGLE_REVIEW_URL}`,
  ru: `Если наша работа была Вам полезна, будем благодарны за короткий отзыв в Google: ${GOOGLE_REVIEW_URL}`,
  de: `Wenn Ihnen unsere Arbeit geholfen hat, wären wir für eine kurze Google-Bewertung dankbar: ${GOOGLE_REVIEW_URL}`,
};

const BLOCK_AUDITS_CTA: Record<ForeignLang, string> = {
  en: [
    "If you are still only planning to buy the car, we recommend PROVIN AUDIT: an in-depth history check with mileage, damage and risk analysis.",
    "",
    `Order: ${DEALER_NO_DATA_AUDIT_CTA_URL}`,
  ].join("\n"),
  ru: [
    "Если Вы ещё только планируете покупку, рекомендуем PROVIN AUDIT: углублённую проверку истории с анализом пробега, повреждений и рисков.",
    "",
    `Заказать: ${DEALER_NO_DATA_AUDIT_CTA_URL}`,
  ].join("\n"),
  de: [
    "Wenn Sie den Kauf noch planen, empfehlen wir das PROVIN AUDIT: eine vertiefte Historienprüfung mit Kilometerstand-, Schadens- und Risikoanalyse.",
    "",
    `Bestellen: ${DEALER_NO_DATA_AUDIT_CTA_URL}`,
  ].join("\n"),
};

const BLOCK_REFUND: Record<ForeignLang, string> = {
  en: "Depending on your bank, the money usually appears in your account within 1-7 days, often on the same day.",
  ru: "В зависимости от банка деньги обычно поступают на счёт в течение 1-7 дней, часто в тот же день.",
  de: "Je nach Bank erscheint das Geld in der Regel innerhalb von 1-7 Tagen auf Ihrem Konto, oft noch am selben Tag.",
};

const BLOCK_EMAIL_FOOTER: Record<ForeignLang, string> = {
  en: [
    "This email was sent automatically.",
    "PROVIN.LV is an advisory service: we review available information about a vehicle and provide recommendations. The report is a digital data compilation, not a technical inspection. It never replaces a full in-person check of the vehicle. The report is not an official register extract, an independent technical appraisal or legal opinion. The final purchase decision is yours.",
    "We process personal data in accordance with applicable law, including the General Data Protection Regulation (GDPR).",
  ].join("\n"),
  ru: [
    "Это письмо отправлено автоматически.",
    "PROVIN.LV - консультационный сервис: мы оцениваем доступную информацию об автомобиле и даём рекомендации. Отчёт - это цифровая сводка данных, а не техническая диагностика. Он никогда не заменяет полную проверку автомобиля на месте. Отчёт не является выпиской госоргана, независимым техническим заключением или юридическим мнением. Решение о покупке принимаете Вы.",
    "Мы обрабатываем персональные данные в соответствии с применимым законодательством, в том числе Общим регламентом по защите данных (GDPR).",
  ].join("\n"),
  de: [
    "Diese E-Mail wurde automatisch gesendet.",
    "PROVIN.LV ist ein Beratungsdienst: Wir werten verfügbare Informationen zum Fahrzeug aus und geben Empfehlungen. Der Bericht ist eine digitale Datenzusammenstellung, keine technische Diagnose. Er ersetzt niemals eine vollständige Prüfung und Besichtigung vor Ort. Der Bericht ist kein Behördenauszug, kein unabhängiges technisches Gutachten und keine Rechtsauskunft. Die Kaufentscheidung treffen Sie.",
    "Personenbezogene Daten verarbeiten wir gemäß den geltenden Gesetzen, einschließlich der Datenschutz-Grundverordnung (DSGVO).",
  ].join("\n"),
};

const BLOCK_BODY_BY_ID: Record<string, Record<ForeignLang, string>> = {
  [BLOCK_SIGN_OFF_ID]: BLOCK_SIGN_OFF,
  [BLOCK_GOOGLE_REVIEW_ID]: BLOCK_GOOGLE,
  [BLOCK_AUDITS_CTA_ID]: BLOCK_AUDITS_CTA,
  [BLOCK_REFUND_NOTE_ID]: BLOCK_REFUND,
  [BLOCK_EMAIL_FOOTER_ID]: BLOCK_EMAIL_FOOTER,
};

export function localizedSharedBlockBody(id: string, lang?: ClientReportLang | null): string | null {
  if (!lang || lang === "lv") return null;
  return BLOCK_BODY_BY_ID[id]?.[lang] ?? null;
}

/** 23 PRO klientu šabloni + kopīgie bloki (EN/RU/DE). */
export const PRO_CLIENT_LOCALIZED: Record<string, Record<ForeignLang, LocalizedTemplate>> = {
  "email.payment_confirmation": PAYMENT_CONFIRMATION,
  "email.report_ready.audits": perLang(reportReadyAuditsFixed),
  "email.report_ready.mini": perLang(reportReadyMini),
  "email.report_ready.dealer": perLang(reportReadyDealer),
  "email.dealer.ready_pdf": perLang(dealerReadyPdf),
  "email.listing_peek": perLang(listingPeekEmail),
  "email.dealer.no_data": perLang(operatorDealerNoDataEmail),
  "email.dealer.cancelled": perLang(operatorDealerCancelledEmail),
  "email.partner_verify.signup": perLang(() => ({ subject: "{{temats}}", body: PARTNER_VARS_BODY })),
  "email.partner_verify.change": perLang(() => ({ subject: "{{temats}}", body: PARTNER_VARS_BODY })),
  "email.partner_password_reset": perLang(() => ({ subject: "{{temats}}", body: PARTNER_RESET_BODY })),
  "wa.report_ready.audits": perLang((l) => waReportReady("audits", l)),
  "wa.report_ready.mini": perLang((l) => waReportReady("mini", l)),
  "wa.report_ready.dealer": perLang((l) => waReportReady("dealer", l)),
  "wa.select_consultation": perLang(waSelectConsultation),
  "wa.dealer.no_data_refunded": perLang(waDealerNoDataRefunded),
  "wa.dealer.cancelled": perLang(waDealerCancelled),
  "wa.listing_peek": perLang(waListingPeek),
  "block.sign_off": perLang((l) => ({ body: BLOCK_SIGN_OFF[l] })),
  "block.google_review": perLang((l) => ({ body: BLOCK_GOOGLE[l] })),
  "block.audits_cta": perLang((l) => ({ body: BLOCK_AUDITS_CTA[l] })),
  "block.refund_bank_note": perLang((l) => ({ body: BLOCK_REFUND[l] })),
  "block.email_footer_plain": perLang((l) => ({ body: BLOCK_EMAIL_FOOTER[l] })),
};