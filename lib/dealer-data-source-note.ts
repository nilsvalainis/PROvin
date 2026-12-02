import type { ClientReportLang } from "@/lib/client-report-i18n";

/**
 * Oficiālā dīlera datu avota skaidrojums (Nils 02.12, klienta sūdzība VF1KZ0Z0H55807710):
 * dati nāk no ražotāja starptautiskās dīleru servisa datubāzes, nevis no vietējā dīlera.
 * Viens teksts visur - PDF, e-pasti (gatavs / datu nav / atcelts), WhatsApp (īsāk), mājas lapa, Stripe.
 * Tīrs modulis (bez server-only).
 */
export const DEALER_DATA_SOURCE_NOTE: Record<ClientReportLang, string> = {
  lv: "Oficiālā dīlera dati iegūti no ražotāja starptautiskās dīleru servisa datubāzes. Tajā redzami tikai tie ieraksti, kurus serviss nodevis ražotāja centrālajai sistēmai; vietējo servisu iekšējie ieraksti var neparādīties.",
  en: "Official dealer data comes from the manufacturer's international dealer service database. It shows only the records that service centres have passed on to the manufacturer's central system; internal records of local service centres may not appear.",
  ru: "Официальные данные дилера получены из международной базы данных дилерского обслуживания производителя. В ней видны только те записи, которые сервис передал в центральную систему производителя; внутренние записи местных сервисов могут не отображаться.",
  de: "Die offiziellen Händlerdaten stammen aus der internationalen Händler-Servicedatenbank des Herstellers. Sie enthält nur Einträge, die Werkstätten an das zentrale System des Herstellers übermittelt haben; interne Einträge lokaler Werkstätten können fehlen.",
};

/** WhatsApp / Stripe - īsāk. */
export const DEALER_DATA_SOURCE_NOTE_SHORT: Record<ClientReportLang, string> = {
  lv: "Dati no ražotāja starptautiskās dīleru servisa datubāzes - vietējo servisu iekšējie ieraksti tajā var neparādīties.",
  en: "Data from the manufacturer's international dealer service database - internal records of local service centres may not appear there.",
  ru: "Данные из международной базы дилерского обслуживания производителя - внутренние записи местных сервисов в ней могут не отображаться.",
  de: "Daten aus der internationalen Händler-Servicedatenbank des Herstellers - interne Einträge lokaler Werkstätten können dort fehlen.",
};

/** «Datu nav (atmaksa)», ja auto jauns iegādāts Latvijā (CSDD 1. reģistrācija = 1. reģistrācija LV). */
export const DEALER_NEW_IN_LATVIA_NOTE: Record<ClientReportLang, string> = {
  lv: "Šis auto iegādāts jauns Latvijā, un vietējo dīleru servisa ieraksti šajā datubāzē nav pieejami.",
  en: "This car was bought new in Latvia, and the service records of local dealers are not available in this database.",
  ru: "Этот автомобиль куплен новым в Латвии, и сервисные записи местных дилеров в этой базе недоступны.",
  de: "Dieses Fahrzeug wurde in Lettland neu gekauft, und die Serviceeinträge lokaler Händler sind in dieser Datenbank nicht verfügbar.",
};

/** WhatsApp variants (īsāks). */
export const DEALER_NEW_IN_LATVIA_NOTE_SHORT: Record<ClientReportLang, string> = {
  lv: "Auto iegādāts jauns Latvijā - vietējo dīleru ieraksti šajā datubāzē nav pieejami.",
  en: "The car was bought new in Latvia - local dealer records are not available in this database.",
  ru: "Автомобиль куплен новым в Латвии - записи местных дилеров в этой базе недоступны.",
  de: "Das Fahrzeug wurde in Lettland neu gekauft - Einträge lokaler Händler sind in dieser Datenbank nicht verfügbar.",
};
