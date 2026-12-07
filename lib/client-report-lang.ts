/** Klienta atskaites valodas (bez pārējās i18n vārdnīcas, lai neveidotu ciklu ar dīlera piezīmēm). */

export type ClientReportLang = "lv" | "en" | "ru" | "de";

export const CLIENT_REPORT_LANGS: ClientReportLang[] = ["lv", "en", "ru", "de"];

export type ClientReportTargetLang = Exclude<ClientReportLang, "lv">;