import type { ClientReportLang } from "@/lib/client-report-i18n";

/**
 * Oficiālā dīlera datu avota skaidrojums - viena standarta piebilde (Nils 16.12, «Dīlera datu formulējumi» A):
 * dati ir no mums pieejamajām oficiālo dīleru sistēmām; ieraksti var būt nepilnīgi; ieraksta neesamība
 * nenozīmē, ka darbs nav veikts. Viens teksts visur - PDF, e-pasti (gatavs / datu nav / atcelts),
 * WhatsApp (īsāk), mājas lapa, Stripe. Tīrs modulis (bez server-only).
 */
export const DEALER_DATA_SOURCE_NOTE: Record<ClientReportLang, string> = {
  lv: "Dati iegūti no oficiālo dīleru sistēmām, kas pieejamas caur Latvijas un starptautiskajiem reģistriem un datu piegādātājiem. Atsevišķos gadījumos ieraksti var būt nepilnīgi - dīlera iekšējā sistēmā var būt informācija, kas mums nav pieejama. Ieraksta neesamība nenozīmē, ka darbs nav veikts.",
  en: "The data comes from official dealer systems accessible through Latvian and international registers and data providers. In some cases the records may be incomplete - the dealer's internal system may hold information that is not available to us. A missing record does not mean that the work was not carried out.",
  ru: "Данные получены из систем официальных дилеров, доступных через латвийские и международные реестры и поставщиков данных. В отдельных случаях записи могут быть неполными - во внутренней системе дилера может быть информация, которая нам недоступна. Отсутствие записи не означает, что работа не была выполнена.",
  de: "Die Daten stammen aus den Systemen offizieller Händler, die über lettische und internationale Register und Datenanbieter zugänglich sind. In einzelnen Fällen können die Einträge unvollständig sein - im internen System des Händlers können Informationen vorliegen, die uns nicht zugänglich sind. Ein fehlender Eintrag bedeutet nicht, dass die Arbeit nicht durchgeführt wurde.",
};

/**
 * Iepriekšējais skaidrojums (02.12-16.12, klienta sūdzība VF1KZ0Z0H55807710). Paliek tikai tulkojuma
 * atslēgai vecos saglabātos HTML (`client-report-i18n.ts`); jaunos tekstos nelieto.
 */
export const DEALER_DATA_SOURCE_NOTE_LEGACY_0212: Record<ClientReportLang, string> = {
  lv: "Oficiālā dīlera dati iegūti no ražotāja starptautiskās dīleru servisa datubāzes. Tajā redzami tikai tie ieraksti, kurus serviss nodevis ražotāja centrālajai sistēmai; vietējo servisu iekšējie ieraksti var neparādīties.",
  en: "Official dealer data comes from the manufacturer's international dealer service database. It shows only the records that service centres have passed on to the manufacturer's central system; internal records of local service centres may not appear.",
  ru: "Официальные данные дилера получены из международной базы данных дилерского обслуживания производителя. В ней видны только те записи, которые сервис передал в центральную систему производителя; внутренние записи местных сервисов могут не отображаться.",
  de: "Die offiziellen Händlerdaten stammen aus der internationalen Händler-Servicedatenbank des Herstellers. Sie enthält nur Einträge, die Werkstätten an das zentrale System des Herstellers übermittelt haben; interne Einträge lokaler Werkstätten können fehlen.",
};

/** WhatsApp / Stripe - īsāk. */
export const DEALER_DATA_SOURCE_NOTE_SHORT: Record<ClientReportLang, string> = {
  lv: "Dati no oficiālo dīleru sistēmām - ieraksti var būt nepilnīgi; ieraksta neesamība nenozīmē, ka darbs nav veikts.",
  en: "Data from official dealer systems - records may be incomplete; a missing record does not mean that the work was not carried out.",
  ru: "Данные из систем официальных дилеров - записи могут быть неполными; отсутствие записи не означает, что работа не была выполнена.",
  de: "Daten aus Systemen offizieller Händler - Einträge können unvollständig sein; ein fehlender Eintrag bedeutet nicht, dass die Arbeit nicht durchgeführt wurde.",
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

/**
 * «Dati gatavi» e-pasts, ja dīlera ierakstu ir maz (1-3) - Nila «A» 02.12: viens mierīgs teikums,
 * bez piedāvājuma un saitēm (klients, kurš sūdzas, nedrīkst saņemt piepārdošanu).
 */
export const DEALER_FEW_RECORDS_EMAIL_MAX = 3;

export const DEALER_FEW_RECORDS_EMAIL_LINE: Record<ClientReportLang, string> = {
  lv: "Ierakstu ir maz - tas parasti nozīmē, ka auto pēc kāda laika apkopts neatkarīgā servisā, kas šajā datubāzē ierakstus neveic. Tas nenozīmē, ka apkopes nav veiktas.",
  en: "There are only a few records - this usually means that after some time the car was serviced at an independent garage that does not add records to this database. It does not mean that maintenance was not carried out.",
  ru: "Записей мало - обычно это значит, что со временем автомобиль обслуживали в независимом сервисе, который не вносит записи в эту базу. Это не значит, что обслуживание не проводилось.",
  de: "Es gibt nur wenige Einträge - das bedeutet meist, dass das Auto ab einem gewissen Zeitpunkt in einer freien Werkstatt gewartet wurde, die keine Einträge in diese Datenbank macht. Das bedeutet nicht, dass keine Wartungen durchgeführt wurden.",
};

/** 1-3 ieraksti -> teikums vajadzīgs (0 = «Datu nav», nezināms skaits = nē). */
export function dealerFewRecordsLineNeeded(count: number | null | undefined): boolean {
  return typeof count === "number" && count >= 1 && count <= DEALER_FEW_RECORDS_EMAIL_MAX;
}

/**
 * Ievieto teikumu pēc avota skaidrojuma rindkopas (ja tās nav - pēc 2. rindkopas). Atkārtoti nepievieno.
 */
export function withDealerFewRecordsEmailLine(text: string, lang: ClientReportLang): string {
  const line = DEALER_FEW_RECORDS_EMAIL_LINE[lang];
  if (!text.trim() || text.includes(line)) return text;
  const paras = text.split(/\n{2,}/);
  const noteAt = paras.findIndex((p) => p.includes(DEALER_DATA_SOURCE_NOTE[lang]));
  const at = noteAt >= 0 ? noteAt + 1 : Math.min(2, paras.length);
  paras.splice(at, 0, line);
  return paras.join("\n\n");
}
