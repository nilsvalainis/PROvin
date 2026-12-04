import { describe, it } from "vitest";

/**
 * Reģistrs audita parādam `docs/audits/constants.md` (CONST-001..).
 * Šajā solī tikai `it.todo` - īstā konsolidācija nākamajos PR.
 */
export const CONSTANTS_KNOWN_DEBT_COUNT = 30;

describe("constants audit debt", () => {
  it.todo("CONST-001: PROVIN AUDITS 9999 centi - order-upsell, checkout, tp5, client-link, messages");
  it.todo("CONST-002: PROVIN MINI 3999 - order-upsell, tp5, admin-customer-identity, dealer-product-scope, PDF filename");
  it.todo("CONST-003: dīlera katalogs 2499 - order-upsell, tp5, promo, messages hero/legal");
  it.todo("CONST-004: PROVIN BUSINESS 6999 - b2b-wallet, partner-copy, business-link, B2B_AUDIT_TARGET");
  it.todo("CONST-005: B2B dīlera 1999 / min / 10-pak. 1799 pret B2C 2499");
  it.todo("CONST-006: akcijas 1749 un dealer1999 1999 - black-friday modulis");
  it.todo("CONST-007: BF piepirkums 7999 un admin etiķete >= 7999");
  it.todo("CONST-008: Koreja/ASV 1999 tikai tp5-inline-checkout");
  it.todo("CONST-009: dīlera josla 1100-3000 un admin DEALER_ORDER_AMOUNT_MAX");
  it.todo("CONST-010: Telegram grupa 999 centi (900-1000 josla)");
  it.todo("CONST-011: EUR format/parse dublēti order-upsell, client-link, b2b-wallet");
  it.todo("CONST-012: LV_VAT_RATE 0.21 iriss-listings-cost un b2b-demo-order-pricing");
  it.todo("CONST-013: Apify/mēneša un per-run USD - cost-caps, env.example, UI fallback 4.5");
  it.todo("CONST-014: Apify start un per-result USD heuristika");
  it.todo("CONST-015: Google Maps 10 000 mēneša vienības admin-costs");
  it.todo("CONST-016: pavadzīme WAYBILL_VALID_MAX_HOURS 48 un atkārtoti 48 * ms");
  it.todo("CONST-017: sagatavošanas SLA 48h / dīlera 24h admin-audit-deadline un FAQ");
  it.todo("CONST-018: klienta saite CLIENT_LINK_DEFAULT_VALIDITY_HOURS 48");
  it.todo("CONST-019: klienta atskaites saite CLIENT_REPORT_LINK_TTL_DAYS 30");
  it.todo("CONST-020: piepirkuma UPSELL_LINK_TTL_MS 30 dienas");
  it.todo("CONST-021: checkout rate limit 40 vs operator-order 20 vienā 10 min logā");
  it.todo("CONST-022: admin pasūtījumi ORDERS_PAGE_SIZE 50 un mobile 5");
  it.todo("CONST-023: admin RAW/PDF/foto augšupielādes byte limiti");
  it.todo("CONST-024: dīlera job retry intervāli un 250_000 ms budžets");
  it.todo("CONST-025: VIN SCAN un bg job timeout/budžeti ms dažādos moduļos");
  it.todo("CONST-026: izmaksu brīdinājums 80/100 % admin vs IRISS limits 80/95");
  it.todo("CONST-027: Meta Pixel EUR float no checkout centiem");
  it.todo("CONST-028: e-pasta veidņu paraugi ar 99,99 € literāļiem");
  it.todo("CONST-029: roundUpsellChargeTo99 biznesa noteikums");
  it.todo("CONST-030: MINI_DEALER_ADDON_CENTS 1999 pret citiem 1999 produktiem");
});