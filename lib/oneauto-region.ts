/**
 * OneAuto Publisher Licence Agreement 9. p. (Nils 02.12.2026): OneAuto datus nedrīkst sniegt
 * klientiem Krievijā / Baltkrievijā. Ja pasūtījuma klients (Stripe norēķinu valsts / adrese / tālrunis)
 * vai B2B partneris ir RU vai BY, neviens OneAuto produkts netiek izsaukts - ne manuāli, ne automātikā.
 * Tīrs modulis (bez server-only).
 */

export type OneautoBlockedCountry = "RU" | "BY";

export const ONEAUTO_REGION_BLOCKED_ERROR = "oneauto_region_blocked" as const;
export const ONEAUTO_REGION_BLOCKED_LABEL = "OneAuto nav pieejams (RU/BY)";

export type OneautoRegionSignals = {
  /** Stripe `customer_details.address.country` (ISO-2). */
  billingCountry?: string | null;
  /** Klienta / uzņēmuma adrese (Stripe vai formas `company_address`). */
  companyAddress?: string | null;
  /** Uzņēmuma reģ. / PVN nr. (piem. «RU7701234567»). */
  companyReg?: string | null;
  phones?: Array<string | null | undefined>;
  /** B2B partnera ieraksts. */
  partnerCompanyAddress?: string | null;
  partnerCompanyReg?: string | null;
  partnerPhone?: string | null;
};

const ISO_RE: Record<OneautoBlockedCountry, RegExp> = {
  RU: /^(ru|rus|russia|russian federation)$/i,
  BY: /^(by|blr|belarus)$/i,
};

const ADDRESS_NAME_RE: Record<OneautoBlockedCountry, RegExp> = {
  RU: /\b(russia|russian federation|krievija|krievijas federācija)\b|росси|российская федерация/i,
  BY: /\b(belarus|baltkrievija|byelorussia)\b|беларус|белорус/i,
};

function countryFromIso(raw: string | null | undefined): OneautoBlockedCountry | null {
  const t = (raw ?? "").trim();
  if (!t) return null;
  if (ISO_RE.RU.test(t)) return "RU";
  if (ISO_RE.BY.test(t)) return "BY";
  return null;
}

/** Adrese: nosaukums tekstā vai Stripe formāta beigu kods «…, RU». */
function countryFromAddress(raw: string | null | undefined): OneautoBlockedCountry | null {
  const t = (raw ?? "").trim();
  if (!t) return null;
  if (ADDRESS_NAME_RE.RU.test(t)) return "RU";
  if (ADDRESS_NAME_RE.BY.test(t)) return "BY";
  const tail = t.split(",").pop()?.trim() ?? "";
  return /^[A-Za-z]{2}$/.test(tail) ? countryFromIso(tail) : null;
}

/** PVN / reģ. nr. ar valsts prefiksu (RU…, BY…). Latvijas «LV…» u.c. - nē. */
function countryFromReg(raw: string | null | undefined): OneautoBlockedCountry | null {
  const t = (raw ?? "").replace(/\s+/g, "").toUpperCase();
  if (/^RU\d{9,12}$/.test(t)) return "RU";
  if (/^BY\d{9}$/.test(t)) return "BY";
  return null;
}

/** +375 = BY. +7 ar 3/4/8/9 = RU (Kazahstāna +7 6xx/7xx - nē). */
function countryFromPhone(raw: string | null | undefined): OneautoBlockedCountry | null {
  const d = (raw ?? "").replace(/[^\d+]/g, "");
  if (!d) return null;
  const intl = d.startsWith("+") ? d.slice(1) : d.startsWith("00") ? d.slice(2) : "";
  if (!intl) return null;
  if (intl.startsWith("375") && intl.length >= 11) return "BY";
  if (/^7[3489]\d{9}$/.test(intl)) return "RU";
  return null;
}

export function oneautoBlockedCountry(s: OneautoRegionSignals): OneautoBlockedCountry | null {
  return (
    countryFromIso(s.billingCountry) ??
    countryFromAddress(s.companyAddress) ??
    countryFromReg(s.companyReg) ??
    countryFromAddress(s.partnerCompanyAddress) ??
    countryFromReg(s.partnerCompanyReg) ??
    countryFromPhone(s.partnerPhone) ??
    (s.phones ?? []).map(countryFromPhone).find((c): c is OneautoBlockedCountry => c != null) ??
    null
  );
}
