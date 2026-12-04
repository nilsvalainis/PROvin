import type { ClientReportLang } from "@/lib/client-report-i18n";

export type ListingPeekEmailCopy = {
  eyebrow: string;
  title: string;
  listingLabel: string;
  photosLabel: string;
  ctaHeading: string;
  ctaSub: string;
  ctaButton: string;
  ctaFallback: string;
  signOff: string;
};

export const LISTING_PEEK_EMAIL_COPY: Record<ClientReportLang, ListingPeekEmailCopy> = {
  lv: {
    eyebrow: "PROVIN.LV · Bezmaksas komentārs",
    title: "Īss komentārs par sludinājumu",
    listingLabel: "Sludinājums",
    photosLabel: "Fotogrāfijas",
    ctaHeading: "Pirms pirkuma pārbaudiet pilnu auto vēsturi ar PROVIN AUDITU.",
    ctaSub: "PROVIN AUDITS: visaptveroša auto vēstures un risku izpēte.",
    ctaButton: "Pasūtīt",
    ctaFallback: "Ja poga neatveras:",
    signOff: "Ar cieņu,",
  },
  en: {
    eyebrow: "PROVIN.LV · Free comment",
    title: "Short comment on the listing",
    listingLabel: "Listing",
    photosLabel: "Photos",
    ctaHeading: "Before you buy, check the full vehicle history with PROVIN AUDIT.",
    ctaSub: "PROVIN AUDITS: comprehensive vehicle history and risk review.",
    ctaButton: "Order",
    ctaFallback: "If the button does not open:",
    signOff: "Best regards,",
  },
  ru: {
    eyebrow: "PROVIN.LV · Бесплатный комментарий",
    title: "Краткий комментарий к объявлению",
    listingLabel: "Объявление",
    photosLabel: "Фотографии",
    ctaHeading: "Перед покупкой проверьте полную историю автомобиля с PROVIN AUDIT.",
    ctaSub: "PROVIN AUDITS: всесторонняя проверка истории и рисков автомобиля.",
    ctaButton: "Заказать",
    ctaFallback: "Если кнопка не открывается:",
    signOff: "С уважением,",
  },
  de: {
    eyebrow: "PROVIN.LV · Kostenloser Kommentar",
    title: "Kurzer Kommentar zum Inserat",
    listingLabel: "Inserat",
    photosLabel: "Fotos",
    ctaHeading: "Vor dem Kauf prüfen Sie die vollständige Fahrzeughistorie mit PROVIN AUDIT.",
    ctaSub: "PROVIN AUDITS: umfassende Fahrzeughistorie und Risikoprüfung.",
    ctaButton: "Bestellen",
    ctaFallback: "Wenn die Schaltfläche nicht öffnet:",
    signOff: "Mit freundlichen Grüßen,",
  },
};