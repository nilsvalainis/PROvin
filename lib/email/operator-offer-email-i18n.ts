import type { ClientReportLang } from "@/lib/client-report-i18n";

export type OperatorOfferEmailCopy = {
  payLineRe: RegExp;
  priceLineRe: RegExp;
  defaultLead: string;
  archiveDefaultLead: string;
  eyebrow: string;
  title: string;
  paidDealerLabel: string;
  paidArchiveLabel: string;
  totalLabel: string;
  ctaWithCharge: (charge: string) => string;
  ctaDefault: string;
  ttlPrefix: string;
  noteSuffix: string;
  benefits: readonly { icon: "shield" | "gavel" | "search" | "doc"; title: string; sub: string }[];
  benefitsAuctionArchive: readonly { icon: "shield" | "gavel" | "search" | "doc"; title: string; sub: string }[];
};

const PAY_EN = /^(pay|order)\s*:\s*(https?:\/\/\S*\/papildinajums\/[^\s)]+)\s*(.*)$/i;
const PAY_DE = /^(bezahlen|bestellen)\s*:\s*(https?:\/\/\S*\/papildinajums\/[^\s)]+)\s*(.*)$/i;
const PAY_RU = /^(оплатить|заказать)\s*:\s*(https?:\/\/\S*\/papildinajums\/[^\s)]+)\s*(.*)$/i;
const PAY_LV = /^(apmaksāt|pasūtīt)\s*:\s*(https?:\/\/\S*\/papildinajums\/[^\s)]+)\s*(.*)$/i;

const PRICE_EN = /^(already paid|additional payment|total)\s*:\s*(.+)$/i;
const PRICE_DE = /^(bereits bezahlt|zuzahlung|gesamt)\s*:\s*(.+)$/i;
const PRICE_RU = /^(уже оплачено|доплата|итого)\s*:\s*(.+)$/i;
const PRICE_LV = /^(jau samaksāts|piemaksa|kopā)\s*:\s*(.+)$/i;

export const OPERATOR_OFFER_EMAIL_COPY: Record<ClientReportLang, OperatorOfferEmailCopy> = {
  lv: {
    payLineRe: PAY_LV,
    priceLineRe: PRICE_LV,
    defaultLead: "Dīlera dati parāda tikai oficiālajos servisos reģistrēto. Tajā pašā pasūtījumā pievienosim:",
    archiveDefaultLead:
      "Izsoļu arhīvs rāda auto stāvokli izsoles dienā. Tajā pašā pasūtījumā pievienosim:",
    eyebrow: "Piedāvājums šim auto",
    title: "Papildiniet līdz pilnam PROVIN AUDITAM",
    paidDealerLabel: "Jau samaksāts (dīlera dati)",
    paidArchiveLabel: "Jau samaksāts (izsoļu arhīvs)",
    totalLabel: "Kopā PROVIN AUDITS",
    ctaWithCharge: (charge) => `Pasūtīt pilno auditu par ${charge}`,
    ctaDefault: "Pasūtīt pilno auditu",
    ttlPrefix: "Saite derīga līdz",
    noteSuffix: "dati paliek tajā pašā pasūtījumā",
    benefits: [
      { icon: "shield", title: "Negadījumi un nobraukums", sub: "No vairākām Eiropas datubāzēm" },
      { icon: "gavel", title: "Izsoļu arhīvi", sub: "Bildes, bojājumi, cenas" },
      { icon: "search", title: "Sludinājuma un risku analīze", sub: "Fakti un ieteikumi klātienes apskatei" },
    ],
    benefitsAuctionArchive: [
      { icon: "shield", title: "Negadījumi un nobraukums", sub: "No vairākām Eiropas datubāzēm" },
      { icon: "doc", title: "Dīlera servisa vēsture", sub: "Oficiālie servisi, ja pieejama" },
      { icon: "search", title: "Sludinājuma un risku analīze", sub: "Fakti un ieteikumi klātienes apskatei" },
    ],
  },
  en: {
    payLineRe: PAY_EN,
    priceLineRe: PRICE_EN,
    defaultLead:
      "Dealer data only shows what has been recorded at official service centres. Within the same order we will add:",
    archiveDefaultLead:
      "The auction archive shows the car's condition on the day of the auction. Within the same order we will add:",
    eyebrow: "Offer for this car",
    title: "Upgrade to the full PROVIN AUDIT",
    paidDealerLabel: "Already paid (dealer data)",
    paidArchiveLabel: "Already paid (auction archive)",
    totalLabel: "Total PROVIN AUDITS",
    ctaWithCharge: (charge) => `Order the full audit for ${charge}`,
    ctaDefault: "Order the full audit",
    ttlPrefix: "Link valid until",
    noteSuffix: "your existing order data stays",
    benefits: [
      { icon: "shield", title: "Accidents and mileage", sub: "From several European databases" },
      { icon: "gavel", title: "Auction archives", sub: "Photos, damage, prices" },
      { icon: "search", title: "Listing and risk analysis", sub: "Facts and in-person inspection tips" },
    ],
    benefitsAuctionArchive: [
      { icon: "shield", title: "Accidents and mileage", sub: "From several European databases" },
      { icon: "doc", title: "Dealer service history", sub: "Official service records, if available" },
      { icon: "search", title: "Listing and risk analysis", sub: "Facts and in-person inspection tips" },
    ],
  },
  ru: {
    payLineRe: PAY_RU,
    priceLineRe: PRICE_RU,
    defaultLead:
      "Данные дилера показывают только записи официальных сервисов. В рамках того же заказа мы добавим:",
    archiveDefaultLead:
      "Архив аукционов показывает состояние автомобиля в день аукциона. В рамках того же заказа мы добавим:",
    eyebrow: "Предложение по этому автомобилю",
    title: "Дополните до полного PROVIN AUDIT",
    paidDealerLabel: "Уже оплачено (данные дилера)",
    paidArchiveLabel: "Уже оплачено (архив аукционов)",
    totalLabel: "Итого PROVIN AUDITS",
    ctaWithCharge: (charge) => `Заказать полный аудит за ${charge}`,
    ctaDefault: "Заказать полный аудит",
    ttlPrefix: "Ссылка действительна до",
    noteSuffix: "данные остаются в том же заказе",
    benefits: [
      { icon: "shield", title: "ДТП и пробег", sub: "Из нескольких европейских баз данных" },
      { icon: "gavel", title: "Аукционные архивы", sub: "Фото, повреждения, цены" },
      { icon: "search", title: "Анализ объявления и рисков", sub: "Факты и советы для личного осмотра" },
    ],
    benefitsAuctionArchive: [
      { icon: "shield", title: "ДТП и пробег", sub: "Из нескольких европейских баз данных" },
      { icon: "doc", title: "История обслуживания у дилера", sub: "Официальные сервисы, если доступны" },
      { icon: "search", title: "Анализ объявления и рисков", sub: "Факты и советы для личного осмотра" },
    ],
  },
  de: {
    payLineRe: PAY_DE,
    priceLineRe: PRICE_DE,
    defaultLead:
      "Händlerdaten zeigen nur Einträge offizieller Werkstätten. Im Rahmen derselben Bestellung ergänzen wir:",
    archiveDefaultLead:
      "Das Auktionsarchiv zeigt den Zustand des Fahrzeugs am Auktionstag. Im Rahmen derselben Bestellung ergänzen wir:",
    eyebrow: "Angebot für dieses Fahrzeug",
    title: "Auf das vollständige PROVIN AUDIT erweitern",
    paidDealerLabel: "Bereits bezahlt (Händlerdaten)",
    paidArchiveLabel: "Bereits bezahlt (Auktionsarchiv)",
    totalLabel: "Gesamt PROVIN AUDITS",
    ctaWithCharge: (charge) => `Vollständiges Audit für ${charge} bestellen`,
    ctaDefault: "Vollständiges Audit bestellen",
    ttlPrefix: "Link gültig bis",
    noteSuffix: "Ihre bestehenden Bestelldaten bleiben erhalten",
    benefits: [
      { icon: "shield", title: "Unfälle und Kilometerstand", sub: "Aus mehreren europäischen Datenbanken" },
      { icon: "gavel", title: "Auktionsarchive", sub: "Fotos, Schäden, Preise" },
      { icon: "search", title: "Inserat- und Risikoanalyse", sub: "Fakten und Tipps für die Besichtigung vor Ort" },
    ],
    benefitsAuctionArchive: [
      { icon: "shield", title: "Unfälle und Kilometerstand", sub: "Aus mehreren europäischen Datenbanken" },
      { icon: "doc", title: "Händler-Servicehistorie", sub: "Offizielle Werkstattdaten, sofern verfügbar" },
      { icon: "search", title: "Inserat- und Risikoanalyse", sub: "Fakten und Tipps für die Besichtigung vor Ort" },
    ],
  },
};

export function operatorOfferEmailCopy(lang: ClientReportLang = "lv"): OperatorOfferEmailCopy {
  return OPERATOR_OFFER_EMAIL_COPY[lang];
}