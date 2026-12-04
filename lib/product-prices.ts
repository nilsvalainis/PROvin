/**
 * B2C/B2B produktu cenas centos (vienots avots importiem).
 * Vērtību maiņa — tikai pēc biznesa lēmuma; šeit nekonfigurē akcijas (sk. `lib/promo/`).
 */

export const AUDIT_PRICE_CENTS = 9999;
export const MINI_CATALOG_CENTS = 3999;
export const DEALER_CATALOG_CENTS = 2499;
export const BUSINESS_CATALOG_CENTS = 6999;
/** B2B (partneris) dīlera dati -> AUDITS mērķis; šobrīd = business katalogs. */
export const B2B_AUDIT_TARGET_CENTS = BUSINESS_CATALOG_CENTS;
export const MINI_DEALER_ADDON_CENTS = 1999;
export const BF_DEALER_TO_AUDIT_CHARGE_CENTS = 7999;
export const KOREA_USA_CATALOG_CENTS = 1999;
/** B2B partneru kopija / dealer_raw noklusējums (≠ B2C katalogs 24,99 €). */
export const B2B_DEALER_RAW_DEFAULT_CENTS = 1999;