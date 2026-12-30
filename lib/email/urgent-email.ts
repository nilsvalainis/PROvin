/**
 * Klienta e-pasts, kad pasūtīts «Steidzami» (makets v7, 30.12): termiņš, summas pa rindām, VIN.
 * Divi gadījumi: pasūtījums ar piemaksu uzreiz un piemaksa pēc apmaksas (`addon`).
 */
import type { ClientReportLang } from "@/lib/client-report-i18n";
import {
  EMAIL_COLORS,
  EMAIL_FONT,
  emailDocument,
  emailLink,
  emailParagraph,
  emailRow,
  emailSmall,
  escHtml,
} from "@/lib/email/email-layout";
import type { UrgentProduct } from "@/lib/urgent-order";
import { formatUrgentEur, getUrgentCopy, urgentWhen } from "@/lib/urgent-order-copy";

export type UrgentEmailInput = { product: UrgentProduct; priceCents: number; deadlineIso: string; addon?: boolean };

type Copy = { product: Record<UrgentProduct, string>; received: string; addonReceived: string; title: string; hello: string; invoice: string };

const COPY: Record<ClientReportLang, Copy> = {
  lv: {
    product: { audits: "PROVIN audits", dealer: "Dīlera dati" },
    received: "pasūtījums saņemts",
    addonReceived: "piemaksa saņemta",
    title: "Paldies par pasūtījumu",
    hello: "Labdien!",
    invoice: "Lejupielādēt rēķinu (PDF)",
  },
  en: {
    product: { audits: "PROVIN audit", dealer: "Dealer data" },
    received: "order received",
    addonReceived: "surcharge received",
    title: "Thank you for your order",
    hello: "Hello!",
    invoice: "Download the invoice (PDF)",
  },
  ru: {
    product: { audits: "Аудит PROVIN", dealer: "Данные дилера" },
    received: "заказ получен",
    addonReceived: "доплата получена",
    title: "Спасибо за заказ",
    hello: "Здравствуйте!",
    invoice: "Скачать счёт (PDF)",
  },
  de: {
    product: { audits: "PROVIN-Audit", dealer: "Händlerdaten" },
    received: "Bestellung eingegangen",
    addonReceived: "Aufpreis eingegangen",
    title: "Vielen Dank für Ihre Bestellung",
    hello: "Guten Tag!",
    invoice: "Rechnung herunterladen (PDF)",
  },
};

export function buildUrgentPaymentEmail(o: {
  urgent: UrgentEmailInput;
  /** Visa šī maksājuma summa. */
  totalCents: number;
  vin: string | null;
  invoiceUrl: string;
  lang: ClientReportLang;
  /** Sūtīšanas brīdis - pret to «šodien» / «rītdienas». */
  nowMs: number;
}): { subject: string; text: string; html: string } {
  const { urgent, lang } = o;
  const c = COPY[lang];
  const u = getUrgentCopy(lang);
  const eur = (cents: number) => formatUrgentEur(cents, lang);
  const body = u.emailBody[urgent.product](urgentWhen(urgent.deadlineIso, o.nowMs, lang));
  const rows: [string, string][] = urgent.addon
    ? [[u.name, eur(urgent.priceCents)]]
    : [
        [c.product[urgent.product], eur(o.totalCents - urgent.priceCents)],
        [u.name, eur(urgent.priceCents)],
        [u.emailTotal, eur(o.totalCents)],
      ];
  const vin = (o.vin ?? "").trim();
  const subject = `${c.product[urgent.product]} - ${urgent.addon ? c.addonReceived : c.received}`;
  const td = (last: boolean) =>
    `padding:10px 0;border-bottom:1px solid ${EMAIL_COLORS.line};font-family:${EMAIL_FONT};font-size:15px;line-height:22px;color:${EMAIL_COLORS.ink};${last ? "font-weight:700;" : ""}`;
  const table = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;" data-urgent-lines>${rows
    .map(([label, value], i) => {
      const st = td(rows.length > 1 && i === rows.length - 1);
      return `<tr><td class="c-ink c-line" style="${st}">${escHtml(label)}</td><td class="c-ink c-line" align="right" style="${st}white-space:nowrap;">${escHtml(value)}</td></tr>`;
    })
    .join("")}</table>`;
  const html = emailDocument({
    lang,
    preheader: body,
    rows: [
      emailRow(
        `<h1 class="c-ink" style="margin:0 0 10px;font-family:${EMAIL_FONT};font-size:22px;line-height:28px;font-weight:700;letter-spacing:-0.3px;color:${EMAIL_COLORS.ink};">${escHtml(c.title)}</h1>${emailParagraph(escHtml(body), "margin:0;")}`,
        "24px 36px 0",
      ),
      emailRow(table, "16px 36px 0"),
      emailRow(
        `${vin ? emailSmall(escHtml(vin), "margin:0 0 10px;") : ""}${emailSmall(emailLink(o.invoiceUrl, escHtml(c.invoice)))}`,
        "14px 36px 0",
      ),
    ].join("\n"),
  });
  const text = [
    c.hello,
    "",
    `${c.title}.`,
    body,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    ...(vin ? [`VIN: ${vin}`] : []),
    "",
    `${c.invoice}: ${o.invoiceUrl}`,
  ].join("\n");
  return { subject, text, html };
}
