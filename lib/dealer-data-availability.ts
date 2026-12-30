/**
 * Dīlera datu pieejamība pēc markas/gada (Nila lēmumi 02.12.2026 pēc pārklājuma izpētes,
 * uzdevumi/dilera-parklajums-2026-12-02.md):
 *
 * 1. Markas, kuru dīlera dati pašlaik NAV pieejami - dīlera produktu nepārdod (mājas lapa + serveris),
 *    adminā sarkans brīdinājums: DEALER_DATA_UNAVAILABLE_MAKES. B2B partneriem ir savs saraksts.
 * 2. Markas, kurām avots parasti dod tikai kampaņu/garantijas ierakstus (Kia, Peugeot, Citroen, Jeep;
 *    daļēji Renault, Opel, Volvo) - prognozes žetonā «parasti tikai kampaņas».
 * 3. Vājas markas/gadi - pirms apmaksas mierīgs brīdinājums (apmaksu nebloķē).
 *
 * Tīrs modulis (bez server-only): lieto mājas lapa, servera checkout un admin.
 */
import {
  dealerForecastMakeFromVin,
  dealerForecastYearFromVin,
  dealerOverallForecast,
  type DealerOverallForecast,
} from "@/lib/dealer-coverage-forecast";
import { isValidVin, normalizeVin } from "@/lib/order-field-validation";

export type DealerDataUnavailableMake = {
  make: string;
  /** Kopš kura datuma avoti nedod datus (YYYY-MM-DD). */
  since: string;
  /** Iekšēja piezīme (adminam / kodam). */
  note: string;
};

/**
 * Markas, kurām dīlera datus privātpersonām pašlaik nepiedāvā. Volvo izņemts 30.12.2026 (Nils: atbloķēt un
 * pārbaudīt ar īstiem pasūtījumiem; ja datu nav - 100% atmaksa, pirms apmaksas paliek mierīgā piezīme).
 */
export const DEALER_DATA_UNAVAILABLE_MAKES: readonly DealerDataUnavailableMake[] = [];

/**
 * Markas, kurām avots ir nestabils: privātpersonām pārdod, B2B dīlera kredītiem paliek slēgts (B2B kārtība
 * 30.12 nav mainīta), adminam brīdinājums, klienta pārklājuma rindu ar veco statistiku nerāda.
 */
export const DEALER_DATA_UNSTABLE_MAKES: readonly DealerDataUnavailableMake[] = [
  {
    make: "Volvo",
    since: "2026-10-29",
    note: "OneAuto kopš 29.10 bez datiem; 30.12 dati atgriežas daļēji (daudz avota kļūdu).",
  },
];

/** Avots parasti dod tikai garantijas/kampaņu ierakstus (OneAuto «workshop remarks»). */
export const DEALER_CAMPAIGN_ONLY_MAKES: readonly string[] = ["Kia", "Peugeot", "Citroen", "Jeep"];
/** Daļēji tikai kampaņas (bieži, bet ne vienmēr). */
export const DEALER_CAMPAIGN_OFTEN_MAKES: readonly string[] = ["Renault", "Opel", "Volvo"];

/**
 * Markas ar praktiski nulles pārklājumu (Nila saraksts 02.12) - brīdina arī tad, ja tabulā maza izlase
 * vai jaunākiem gadiem «vidēja» (Ford 2020+: 3 VIN).
 */
export const DEALER_WEAK_MAKES: readonly string[] = ["Tesla", "Hyundai", "Mitsubishi", "Ford", "Smart", "Honda"];

export function dealerDataUnavailableForMake(make: string | null | undefined): DealerDataUnavailableMake | null {
  if (!make) return null;
  return DEALER_DATA_UNAVAILABLE_MAKES.find((m) => m.make === make) ?? null;
}

/** Tikai pilns 17 zīmju VIN (numurzīmi nebloķē). */
export function dealerDataUnavailableForVin(vinRaw: string | null | undefined): DealerDataUnavailableMake | null {
  const vin = normalizeVin(vinRaw ?? "");
  if (!isValidVin(vin)) return null;
  return dealerDataUnavailableForMake(dealerForecastMakeFromVin(vin));
}

/** Nav pieejama vai nestabila marka (admin, zināšanu bāze). */
export function dealerDataUnstableForMake(make: string | null | undefined): DealerDataUnavailableMake | null {
  if (!make) return null;
  return dealerDataUnavailableForMake(make) ?? DEALER_DATA_UNSTABLE_MAKES.find((m) => m.make === make) ?? null;
}

/** B2B partnera pasūtījums: tikai pilns VIN; bloķē arī nestabilās markas. */
export function dealerDataPartnerUnavailableForVin(vinRaw: string | null | undefined): DealerDataUnavailableMake | null {
  const vin = normalizeVin(vinRaw ?? "");
  if (!isValidVin(vin)) return null;
  return dealerDataUnstableForMake(dealerForecastMakeFromVin(vin));
}

export function isDealerCampaignOnlyMake(make: string | null | undefined): boolean {
  return Boolean(make && DEALER_CAMPAIGN_ONLY_MAKES.includes(make));
}

export function isDealerCampaignOftenMake(make: string | null | undefined): boolean {
  return Boolean(make && DEALER_CAMPAIGN_OFTEN_MAKES.includes(make));
}

export type DealerCheckoutPrecheck =
  | { kind: "unavailable"; make: string; info: DealerDataUnavailableMake }
  | { kind: "weak"; make: string; year: number | null; reason: "low" | "campaign_only" | "weak_make"; forecast: DealerOverallForecast | null }
  | { kind: "ok"; make: string | null; year: number | null; forecast: DealerOverallForecast | null };

/**
 * Pārbaude pirms dīlera datu apmaksas pēc VIN (marka no WMI, gads no 10. zīmes tikai drošām markām).
 * Numurzīme / nepilns VIN -> null (neko nerāda, nebloķē).
 */
export function dealerCheckoutPrecheck(vinRaw: string | null | undefined, now = new Date()): DealerCheckoutPrecheck | null {
  const vin = normalizeVin(vinRaw ?? "");
  if (!isValidVin(vin)) return null;
  const make = dealerForecastMakeFromVin(vin);
  const info = dealerDataUnavailableForMake(make);
  if (make && info) return { kind: "unavailable", make, info };
  const year = dealerForecastYearFromVin(vin, make, now);
  const forecast = dealerOverallForecast(make, year);
  if (!make) return { kind: "ok", make: null, year, forecast };
  if (isDealerCampaignOnlyMake(make)) return { kind: "weak", make, year, reason: "campaign_only", forecast };
  if (DEALER_WEAK_MAKES.includes(make)) return { kind: "weak", make, year, reason: "weak_make", forecast };
  if (forecast && (forecast.level === "zema" || forecast.level === "tikai kampaņas")) {
    return { kind: "weak", make, year, reason: "low", forecast };
  }
  return { kind: "ok", make, year, forecast };
}

type Lang = "lv" | "en" | "de" | "ru";

function langOf(locale: string | null | undefined): Lang {
  return locale === "en" || locale === "de" || locale === "ru" ? locale : "lv";
}

const UNAVAILABLE_TEXT: Record<Lang, (make: string) => string> = {
  lv: (m) => `${m} oficiālā dīlera dati pašlaik nav pieejami. Iesakām PROVIN auditu.`,
  en: (m) => `${m} official dealer data is currently not available. We recommend the PROVIN audit.`,
  de: (m) => `Offizielle ${m}-Händlerdaten sind derzeit nicht verfügbar. Wir empfehlen das PROVIN-Audit.`,
  ru: (m) => `Данные официального дилера ${m} сейчас недоступны. Рекомендуем аудит PROVIN.`,
};

const SWITCH_TO_AUDIT: Record<Lang, string> = {
  lv: "Izvēlēties PROVIN auditu",
  en: "Choose the PROVIN audit",
  de: "PROVIN-Audit wählen",
  ru: "Выбрать аудит PROVIN",
};

const WEAK_TEXT: Record<Lang, string> = {
  lv: "Šim auto oficiālā dīlera dati var būt nepilnīgi. Ja datu nebūs - 100% atmaksa.",
  en: "Official dealer data for this car may be incomplete. If there is no data - 100% refund.",
  de: "Die offiziellen Händlerdaten für dieses Auto können unvollständig sein. Wenn keine Daten vorliegen - 100 % Erstattung.",
  ru: "Данные официального дилера по этому авто могут быть неполными. Если данных не будет - возврат 100%.",
};

const REFUND_TEXT: Record<Lang, string> = {
  lv: "Ja datu nebūs - 100% atmaksa.",
  en: "If there is no data - 100% refund.",
  de: "Wenn keine Daten vorliegen - 100 % Erstattung.",
  ru: "Если данных не будет - возврат 100%.",
};

/** Atmaksas teikums (pievieno zināšanu bāzes rindai vājiem gadījumiem). */
export function dealerRefundClientText(locale?: string | null): string {
  return REFUND_TEXT[langOf(locale)];
}

export function dealerUnavailableClientText(make: string, locale?: string | null): string {
  return UNAVAILABLE_TEXT[langOf(locale)](make);
}

export function dealerSwitchToAuditLabel(locale?: string | null): string {
  return SWITCH_TO_AUDIT[langOf(locale)];
}

export function dealerWeakCoverageClientText(locale?: string | null): string {
  return WEAK_TEXT[langOf(locale)];
}

/** Admin sarkanā rinda Volvo u.c. */
export function dealerUnavailableAdminText(info: DealerDataUnavailableMake): string {
  const [y, m, d] = info.since.split("-");
  return `${info.make} datu avots ir nestabils (kopš ${d}.${m}.${y}). Ja ierakstu nav, vispirms «Atkārtot», tad «Datu nav (atmaksa)».`;
}
